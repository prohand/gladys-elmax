// -----------------------------------------------------------------------------
// The integration controller: reads the panel at the configured interval and
// mirrors it in Gladys.
//
// On every read:
//   1. the devices are re-published when the panel's structure changed (an
//      area renamed, a zone made visible...);
//   2. the states are published with `publishChangedStates` (only the changed
//      values: a panel has up to 64 zones);
//   3. the transport badges and the connection status follow the channel in
//      use (local / cloud / unreachable, degraded on a fallback);
//   4. the scene events of the transitions are fired;
//   5. the dashboard widget is nudged when its content changed.
// Commands (switches, arming, covers, scenarios) go through the same channel,
// followed by quick re-reads: the panel takes a moment to report a change.
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_TRANSPORTS } from '@gladysassistant/integration-sdk';
import { ElmaxPanel, NotConfiguredError } from './panel.js';
import {
  buildDiscoveredDevices,
  buildStates,
  deviceExternalIds,
  featureKeyOf,
  findDeviceElement,
} from './devices/index.js';
import { availableModes, areaMode } from './devices/area.js';
import { AREA_MODES, ARM_STATUS, MODE_TO_ARM_STATUS, SCENE_COMMAND } from './elmax/constants.js';
import { findElement, isNotArmable, isTriggered } from './elmax/status.js';
import { areaEvents, connectionEvent } from './sceneTriggers.js';
import { errorMessage, MESSAGES, MODE_NAMES, UserError } from './messages.js';
import { normalizeConfig } from './config.js';

const logger = createLogger({ name: 'elmax' });

// Re-reads after a command (Home Assistant waits 2 s, then 5 s more).
export const COMMAND_REFRESH_DELAYS_MS = [2000, 7000];

export const WIDGET_KEY = 'alarm_panel';

// The badge tooltip of a degraded transport holds 200 characters per language.
const BADGE_MESSAGE_MAX_LENGTH = 200;

function truncateTexts(message, maxLength) {
  return Object.fromEntries(
    Object.entries(message).map(([language, text]) => [
      language,
      text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text,
    ]),
  );
}

export class ElmaxController {
  /**
   * @param {object} gladys the SDK client (or the fake one in the tests)
   * @param {object} [options]
   * @param {object} [options.deps] dependencies of the Elmax clients
   * @param {object} [options.certificateStore] pinned local certificates
   * @param {object} [options.timers] `{ setTimeout, clearTimeout }`
   */
  constructor(gladys, { deps = {}, certificateStore, timers = globalThis } = {}) {
    this.gladys = gladys;
    this.deps = deps;
    this.certificateStore = certificateStore;
    this.timers = timers;
    this.config = normalizeConfig();
    this.panel = new ElmaxPanel({ config: this.config, deps, certificateStore });
    this.status = null;
    this.online = null;
    this.lastError = null;
    this.publishedDevices = null;
    this.publishedTransports = null;
    this.publishedConnection = null;
    this.widgetSignature = null;
    this.loopTimer = null;
    this.commandTimers = new Set();
    this.inFlight = null;
    this.running = false;
  }

  /** Apply a new configuration: new clients, fresh read, new loop. */
  async configure(rawConfig) {
    this.config = normalizeConfig(rawConfig);
    this.panel = new ElmaxPanel({
      config: this.config,
      deps: this.deps,
      certificateStore: this.certificateStore,
    });
    // Another panel or channel: the published structure is to be re-checked,
    // and the next read is a first read (no transition against another panel).
    this.status = null;
    this.lastError = null;
    this.publishedDevices = null;
    this.publishedTransports = null;
    this.publishedConnection = null;
    if (this.running) {
      await this.restartLoop();
    }
  }

  async start() {
    this.running = true;
    await this.restartLoop();
  }

  stop() {
    this.running = false;
    this.timers.clearTimeout(this.loopTimer);
    this.loopTimer = null;
    for (const timer of this.commandTimers) {
      this.timers.clearTimeout(timer);
    }
    this.commandTimers.clear();
  }

  async restartLoop() {
    this.timers.clearTimeout(this.loopTimer);
    this.loopTimer = null;
    await this.refresh();
    this.scheduleLoop();
  }

  scheduleLoop() {
    if (!this.running) {
      return;
    }
    this.loopTimer = this.timers.setTimeout(async () => {
      await this.refresh();
      this.scheduleLoop();
    }, this.config.refresh_interval * 1000);
  }

  /** One-shot re-reads after a command. */
  scheduleCommandRefreshes() {
    for (const delay of COMMAND_REFRESH_DELAYS_MS) {
      const timer = this.timers.setTimeout(() => {
        this.commandTimers.delete(timer);
        this.refresh();
      }, delay);
      this.commandTimers.add(timer);
    }
  }

  /**
   * Read the panel and mirror it in Gladys. Never throws (a failed read is
   * reported as a connection status); concurrent calls share one read.
   * Resolves the normalized status, or `null` when the panel is unreachable.
   */
  refresh() {
    if (!this.inFlight) {
      this.inFlight = this.doRefresh().finally(() => {
        this.inFlight = null;
      });
    }
    return this.inFlight;
  }

  async doRefresh() {
    const panel = this.panel;
    const previous = this.status;
    let status;
    try {
      status = await panel.refresh();
    } catch (err) {
      if (panel !== this.panel) {
        return null; // the config changed meanwhile: that read is stale
      }
      await this.reportUnreachable(err);
      return null;
    }
    if (panel !== this.panel) {
      return null;
    }
    this.status = status;
    this.lastError = null;
    try {
      await this.publishDevices(status);
      await this.gladys.publishChangedStates(buildStates(this.gladys, status));
      await this.publishTransportBadges(status);
      await this.publishConnection(true);
      const events = [
        ...connectionEvent(this.online, true, panel.transport),
        ...areaEvents(this.gladys, previous, status, panel.panelName),
      ];
      this.online = true;
      await this.fireSceneEvents(events);
      this.nudgeWidget();
    } catch (err) {
      logger.error('Publishing the panel state to Gladys failed', err);
    }
    return status;
  }

  async reportUnreachable(err) {
    if (err instanceof NotConfiguredError) {
      logger.warn('Elmax not configured yet: fill in the cloud account or the panel address');
    } else {
      logger.warn(`Elmax panel unreachable: ${err.message}`);
    }
    this.lastError = err;
    try {
      await this.publishConnection(false, errorMessage(err));
      if (this.status) {
        await this.publishTransportBadges(this.status);
      }
      const events =
        err instanceof NotConfiguredError ? [] : connectionEvent(this.online, false, null);
      if (!(err instanceof NotConfiguredError)) {
        this.online = false;
      }
      await this.fireSceneEvents(events);
      this.nudgeWidget();
    } catch (publishErr) {
      logger.error('Reporting the connection status to Gladys failed', publishErr);
    }
  }

  async publishDevices(status) {
    const devices = buildDiscoveredDevices(this.gladys, status);
    const signature = JSON.stringify(devices);
    if (signature !== this.publishedDevices) {
      logger.info(`Publishing ${devices.length} Elmax devices`);
      await this.gladys.publishDiscoveredDevices(devices);
      this.publishedDevices = signature;
    }
  }

  /** The transport entry of every device, for `publishTransports`. */
  transportEntry() {
    const transport = this.panel.transport ?? DEVICE_TRANSPORTS.UNREACHABLE;
    if (transport !== DEVICE_TRANSPORTS.UNREACHABLE && this.panel.degraded) {
      const reason = errorMessage(this.panel.fallbackReason);
      return {
        transport,
        degraded: true,
        message: truncateTexts(
          transport === DEVICE_TRANSPORTS.CLOUD
            ? MESSAGES.degraded(reason)
            : MESSAGES.degradedToLocal(reason),
          BADGE_MESSAGE_MAX_LENGTH,
        ),
      };
    }
    return { transport };
  }

  async publishTransportBadges(status) {
    const entry = this.transportEntry();
    const entries = deviceExternalIds(this.gladys, status).map((externalId) => ({
      external_id: externalId,
      ...entry,
    }));
    const signature = JSON.stringify(entries);
    if (entries.length > 0 && signature !== this.publishedTransports) {
      // At most 100 entries per request.
      for (let i = 0; i < entries.length; i += 100) {
        await this.gladys.publishTransports(entries.slice(i, i + 100));
      }
      this.publishedTransports = signature;
    }
  }

  async publishConnection(connected, message) {
    const signature = JSON.stringify([connected, message ?? null]);
    if (signature !== this.publishedConnection) {
      await this.gladys.setConnectionStatus(connected, message);
      this.publishedConnection = signature;
    }
  }

  async fireSceneEvents(events) {
    for (const { key, data } of events) {
      try {
        await this.gladys.publishSceneEvent(key, data);
      } catch (err) {
        logger.error(`Scene event ${key} refused`, err);
      }
    }
  }

  /** Ask open dashboards to re-pull the widget, when its content changed. */
  nudgeWidget() {
    const signature = JSON.stringify([
      this.status,
      this.panel.transport,
      this.panel.degraded,
      this.lastError?.code ?? this.lastError?.message ?? null,
    ]);
    if (signature !== this.widgetSignature) {
      this.widgetSignature = signature;
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    }
  }

  /** Forget what was published, so the next read re-publishes everything. */
  resetPublications() {
    this.publishedDevices = null;
    this.publishedTransports = null;
    this.publishedConnection = null;
    this.widgetSignature = null;
  }

  /** The current status, read now when none is known yet. */
  async currentStatus() {
    if (!this.status) {
      await this.refresh();
    }
    if (!this.status) {
      throw new UserError(errorMessage(this.lastError));
    }
    return this.status;
  }

  // --- Commands -------------------------------------------------------------

  async onSetValue(device, feature, value) {
    const status = await this.currentStatus();
    const found = findDeviceElement(this.gladys, status, device.external_id);
    if (!found || typeof found.blueprint.onSetValue !== 'function') {
      throw new Error(`No command for ${device.external_id}`);
    }
    await found.blueprint.onSetValue(this, {
      element: found.element,
      featureKey: featureKeyOf(device.external_id, feature.external_id),
      value,
    });
  }

  async sendCommand(element, command, code) {
    await this.panel.command(element, command, code);
    this.scheduleCommandRefreshes();
  }

  /** Re-read the panel and resolve the fresh copy of an element. */
  async refreshElement(element) {
    const status = await this.refresh();
    return status ? findElement(status, element.key) : undefined;
  }

  /** The areas a scene or a widget targets: one device, or all of them. */
  async targetAreas(deviceExternalId) {
    const status = await this.currentStatus();
    if (!deviceExternalId) {
      return status.areas;
    }
    const found = findDeviceElement(this.gladys, status, deviceExternalId);
    if (!found || found.element.kind !== 'area') {
      throw new UserError(MESSAGES.unknownArea);
    }
    return [found.element];
  }

  /** Arm an area in a mode ("armed_total", "armed_p1"...). */
  async armArea(area, mode = AREA_MODES[ARM_STATUS.ARMED_TOTALLY], code = this.config.user_code) {
    const armStatus = MODE_TO_ARM_STATUS[mode];
    if (armStatus === undefined || armStatus === ARM_STATUS.NOT_ARMED) {
      throw new Error(`Not an arm mode: ${mode}`);
    }
    if (!availableModes(area).includes(mode)) {
      throw new UserError(MESSAGES.modeUnavailable(area.name, MODE_NAMES[mode].en));
    }
    if (isNotArmable(area)) {
      throw new UserError(MESSAGES.notArmable(area.name));
    }
    logger.info(`Arming ${area.name} (${mode})`);
    await this.sendCommand(area, String(armStatus), code);
  }

  /** Disarm an area: the panel always wants the user code. */
  async disarmArea(area, code = this.config.user_code) {
    if (!code) {
      throw new UserError(MESSAGES.noUserCode);
    }
    logger.info(`Disarming ${area.name}`);
    await this.sendCommand(area, String(ARM_STATUS.NOT_ARMED), code);
  }

  /** Run a scenario, found by its stable key, its name or its number. */
  async runScenario(nameOrKey) {
    const status = await this.currentStatus();
    const wanted = String(nameOrKey ?? '').trim();
    const lowered = wanted.toLowerCase();
    const scenario = status.scenarios.find(
      (candidate) =>
        candidate.key === wanted ||
        candidate.name.toLowerCase() === lowered ||
        String(candidate.index + 1) === wanted,
    );
    if (!scenario) {
      throw new UserError(MESSAGES.unknownScenario(wanted));
    }
    logger.info(`Running scenario ${scenario.name}`);
    await this.sendCommand(scenario, SCENE_COMMAND.TRIGGER);
    return scenario;
  }

  /** Summary of the panel, for the scene outputs and the widget. */
  summary(status = this.status) {
    const areas = status?.areas ?? [];
    return {
      armedAreas: areas.filter((area) => areaMode(area) !== AREA_MODES[ARM_STATUS.NOT_ARMED])
        .length,
      areas: areas.length,
      openZones: (status?.zones ?? []).filter((zone) => zone.open).length,
      triggered: areas.some(isTriggered),
    };
  }
}
