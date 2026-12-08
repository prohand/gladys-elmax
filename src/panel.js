// -----------------------------------------------------------------------------
// One Elmax panel, read through the cloud or the local API.
//
// The integration drives ONE panel (like a Home Assistant config entry): the
// one named by `panel_id`, or the first online panel of the cloud account,
// or the panel at `local_host`. When both channels are configured, the
// "Prefer the local connection" toggle (GLADYS_PREFER_LOCAL) orders them; a
// failing channel falls back to the other one, flagged as degraded so the
// user sees it on the transport badge.
//
// Pure Elmax logic, no Gladys here: src/app.js publishes what this reads.
// -----------------------------------------------------------------------------

import { DEVICE_TRANSPORTS } from '@gladysassistant/integration-sdk';
import { ElmaxCloudClient, ElmaxError, ElmaxLocalClient, ERROR_CODES } from './elmax/client.js';
import { normalizeStatus } from './elmax/status.js';
import { hasCloudAccess, hasLocalAccess } from './config.js';

export class NotConfiguredError extends Error {
  constructor() {
    super('Neither the Elmax cloud account nor the panel address is configured');
    this.name = 'NotConfiguredError';
    this.code = 'not_configured';
  }
}

export class ElmaxPanel {
  /**
   * @param {object} options
   * @param {object} options.config normalized config
   * @param {object} [options.deps] dependencies passed to the clients
   *   (`request`, `sleep`, `now`, `fetchCertificate`)
   * @param {object} [options.certificateStore] pinned local certificates
   */
  constructor({ config, deps = {}, certificateStore }) {
    this.config = config;
    this.cloud = hasCloudAccess(config)
      ? new ElmaxCloudClient({ username: config.username, password: config.password, ...deps })
      : null;
    this.local = hasLocalAccess(config)
      ? new ElmaxLocalClient({
          host: config.local_host,
          port: config.local_port,
          https: config.local_https,
          pin: config.panel_pin,
          certificateStore,
          ...deps,
        })
      : null;
    // Outcome of the last read.
    this.status = null;
    this.transport = null;
    this.degraded = false;
    this.fallbackReason = null;
    this.panelName = null;
    this.panelId = null;
  }

  get configured() {
    return Boolean(this.cloud || this.local);
  }

  /** The channels to try, in the user's order of preference. */
  orderedClients() {
    const clients = this.config.GLADYS_PREFER_LOCAL
      ? [this.local, this.cloud]
      : [this.cloud, this.local];
    return clients.filter(Boolean);
  }

  /**
   * Read the panel through the preferred channel, falling back to the other
   * one. Resolves the normalized status; throws the error of the last channel
   * tried when none answered.
   */
  async refresh() {
    const clients = this.orderedClients();
    if (clients.length === 0) {
      throw new NotConfiguredError();
    }
    let firstError = null;
    let lastError = null;
    for (const client of clients) {
      try {
        const { raw, panelId, panelName } = await this.read(client);
        this.status = normalizeStatus(raw);
        this.transport = client.transport;
        this.degraded = firstError !== null;
        this.fallbackReason = firstError;
        this.panelId = panelId;
        this.panelName = panelName;
        return this.status;
      } catch (err) {
        firstError ??= err;
        lastError = err;
      }
    }
    this.transport = DEVICE_TRANSPORTS.UNREACHABLE;
    this.degraded = false;
    this.fallbackReason = null;
    throw lastError;
  }

  async read(client) {
    if (client.transport === DEVICE_TRANSPORTS.LOCAL) {
      const raw = await client.getPanelStatus();
      return { raw, panelId: raw?.centrale ?? null, panelName: this.panelName };
    }
    const panel = await this.pickCloudPanel();
    const raw = await client.getPanelStatus(panel.id, this.config.panel_pin);
    return { raw, panelId: panel.id, panelName: panel.name };
  }

  /** The cloud panel to read: the configured one, or the first online one. */
  async pickCloudPanel() {
    const panels = await this.cloud.listPanels();
    const wanted = this.config.panel_id;
    const panel = wanted
      ? panels.find((candidate) => candidate.id.toLowerCase() === wanted.toLowerCase())
      : (panels.find((candidate) => candidate.online) ?? panels[0]);
    if (!panel) {
      throw new ElmaxError(
        ERROR_CODES.PANEL_NOT_FOUND,
        wanted ? `Panel ${wanted} not found in the Elmax account` : 'No panel in the Elmax account',
      );
    }
    if (!panel.online) {
      throw new ElmaxError(ERROR_CODES.PANEL_OFFLINE, `Panel ${panel.name} is offline`);
    }
    return panel;
  }

  /** Panels of the cloud account (for the connection test). */
  async listCloudPanels() {
    if (!this.cloud) {
      return [];
    }
    return this.cloud.listPanels();
  }

  /**
   * Send a command to an element, through the channel that last read the
   * panel (its endpoint ids are the ones that channel knows).
   */
  async command(element, command, code) {
    const client = this.clientInUse();
    await client.sendCommand(element.endpointId, command, code);
  }

  clientInUse() {
    if (this.transport === DEVICE_TRANSPORTS.LOCAL && this.local) {
      return this.local;
    }
    if (this.transport === DEVICE_TRANSPORTS.CLOUD && this.cloud) {
      return this.cloud;
    }
    throw new ElmaxError(ERROR_CODES.PANEL_OFFLINE, 'The Elmax panel is not reachable right now');
  }
}
