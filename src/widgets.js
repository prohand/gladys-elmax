// -----------------------------------------------------------------------------
// Dashboard widget (SDK v0.14+, Gladys 5.1+): `alarm_panel`.
//
// The essentials of the panel on one card: armed areas and open zones tiles,
// the state of every area and of the connection, and shortcuts: arm every
// area, disarm (the user code is typed behind the tap, never stored in the
// dashboard), and the first scenarios of the panel.
//
// A dashboard can hang on a public wall and the acting user is anonymous:
// arming asks for a confirmation, disarming asks for the code.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { WIDGET_KEY } from './controller.js';
import { areaMode } from './devices/area.js';
import { AREA_MODES, ARM_STATUS } from './elmax/constants.js';
import { isNotArmable, isTriggered } from './elmax/status.js';
import { errorMessage, MESSAGES, MODE_NAMES, UserError } from './messages.js';

const logger = createLogger({ name: 'widgets' });

export const ALARM_PANEL_WIDGET = WIDGET_KEY;

export const WIDGET_ACTIONS = {
  ARM_ALL: 'arm_all',
  DISARM_ALL: 'disarm_all',
  RUN_SCENARIO: 'run_scenario',
};

// Content budget: 8 components (heading, 2 tiles, the status list, 4 buttons),
// 1 status list of 10 rows (one is the connection), 4 buttons (two are arm /
// disarm). A triggered alarm shows in red in the area rows.
const MAX_AREA_ROWS = 9;
const MAX_SCENARIO_BUTTONS = 2;

const TEXTS = {
  title: { en: 'Elmax alarm', fr: 'Alarme Elmax', de: 'Elmax-Alarm', es: 'Alarma Elmax' },
  armedAreas: {
    en: 'Armed areas',
    fr: 'Zones armées',
    de: 'Scharfe Bereiche',
    es: 'Áreas armadas',
  },
  openZones: { en: 'Open zones', fr: 'Zones ouvertes', de: 'Offene Zonen', es: 'Zonas abiertas' },
  triggered: {
    en: 'Alarm triggered!',
    fr: 'Alarme déclenchée !',
    de: 'Alarm ausgelöst!',
    es: '¡Alarma disparada!',
  },
  notArmable: {
    en: 'Disarmed, zone open',
    fr: 'Désarmée, zone ouverte',
    de: 'Unscharf, Zone offen',
    es: 'Desarmada, zona abierta',
  },
  connection: { en: 'Connection', fr: 'Connexion', de: 'Verbindung', es: 'Conexión' },
  local: { en: 'Local', fr: 'Locale', de: 'Lokal', es: 'Local' },
  cloud: { en: 'Cloud', fr: 'Cloud', de: 'Cloud', es: 'Nube' },
  degraded: { en: '(fallback)', fr: '(secours)', de: '(Ausweich)', es: '(respaldo)' },
  unreachable: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
  armAll: { en: 'Arm all', fr: 'Tout armer', de: 'Alles scharf', es: 'Armar todo' },
  disarm: { en: 'Disarm', fr: 'Désarmer', de: 'Unscharf', es: 'Desarmar' },
  userCode: {
    en: 'User code',
    fr: 'Code utilisateur',
    de: 'Benutzercode',
    es: 'Código de usuario',
  },
  noCode: {
    en: 'Type the user code to disarm.',
    fr: 'Tapez le code utilisateur pour désarmer.',
    de: 'Geben Sie den Benutzercode zum Unscharfschalten ein.',
    es: 'Escriba el código de usuario para desarmar.',
  },
  nothingToArm: {
    en: 'Every area is already armed.',
    fr: 'Toutes les zones sont déjà armées.',
    de: 'Alle Bereiche sind bereits scharf.',
    es: 'Todas las áreas ya están armadas.',
  },
  nothingToDisarm: {
    en: 'No area is armed.',
    fr: "Aucune zone n'est armée.",
    de: 'Kein Bereich ist scharf.',
    es: 'Ningún área está armada.',
  },
};

function joinLanguages(...parts) {
  const result = {};
  for (const language of ['en', 'fr', 'de', 'es']) {
    result[language] = parts.map((part) => part[language]).join(' ');
  }
  return result;
}

function areaRow(area) {
  if (isTriggered(area)) {
    return { label: area.name, icon: 'bell', value: TEXTS.triggered, color: WIDGET_COLORS.DANGER };
  }
  const mode = areaMode(area);
  if (mode !== AREA_MODES[ARM_STATUS.NOT_ARMED]) {
    return {
      label: area.name,
      icon: 'shield',
      value: MODE_NAMES[mode],
      color: WIDGET_COLORS.SUCCESS,
    };
  }
  if (isNotArmable(area)) {
    return {
      label: area.name,
      icon: 'shield-off',
      value: TEXTS.notArmable,
      color: WIDGET_COLORS.WARNING,
    };
  }
  return {
    label: area.name,
    icon: 'shield-off',
    value: MODE_NAMES[mode],
    color: WIDGET_COLORS.NEUTRAL,
  };
}

function connectionRow(controller) {
  const { transport, degraded } = controller.panel;
  if (!controller.lastError && (transport === 'local' || transport === 'cloud')) {
    return {
      label: TEXTS.connection,
      icon: 'wifi',
      value: degraded ? joinLanguages(TEXTS[transport], TEXTS.degraded) : TEXTS[transport],
      color: degraded ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS,
    };
  }
  return {
    label: TEXTS.connection,
    icon: 'wifi-off',
    value: TEXTS.unreachable,
    color: WIDGET_COLORS.DANGER,
  };
}

/** Build the widget content from what the controller last read. */
export function buildAlarmPanelContent(controller) {
  const status = controller.status;
  const components = [
    { type: 'text', variant: 'heading', text: controller.panel.panelName || TEXTS.title },
  ];
  if (controller.lastError || !status) {
    components.push({
      type: 'text',
      variant: 'body',
      text: errorMessage(controller.lastError),
    });
    components.push({ type: 'status', items: [connectionRow(controller)] });
    return components;
  }

  const summary = controller.summary(status);
  components.push(
    {
      type: 'value',
      label: TEXTS.armedAreas,
      icon: 'shield',
      value: `${summary.armedAreas}/${summary.areas}`,
      color: summary.armedAreas > 0 ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
    },
    {
      type: 'value',
      label: TEXTS.openZones,
      icon: 'unlock',
      value: summary.openZones,
      color: summary.openZones > 0 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL,
    },
    {
      type: 'status',
      items: [...status.areas.slice(0, MAX_AREA_ROWS).map(areaRow), connectionRow(controller)],
    },
  );
  if (status.areas.length > 0) {
    components.push(
      {
        type: 'button',
        label: TEXTS.armAll,
        icon: 'shield',
        style: 'primary',
        action: { key: WIDGET_ACTIONS.ARM_ALL, confirm: true },
      },
      {
        type: 'button',
        label: TEXTS.disarm,
        icon: 'shield-off',
        style: 'danger',
        action: {
          key: WIDGET_ACTIONS.DISARM_ALL,
          fields: [{ key: 'code', type: 'string', required: true, label: TEXTS.userCode }],
        },
      },
    );
  }
  for (const scenario of status.scenarios.slice(0, MAX_SCENARIO_BUTTONS)) {
    components.push({
      type: 'button',
      label: scenario.name.slice(0, 24),
      icon: 'play',
      style: 'secondary',
      // Action keys are unique per content: one per scenario.
      action: {
        key: `${WIDGET_ACTIONS.RUN_SCENARIO}_${scenario.index}`,
        params: { scenario: scenario.key },
      },
    });
  }
  return components;
}

export const WIDGETS = {
  [ALARM_PANEL_WIDGET]: {
    async get(controller) {
      logger.debug(`onWidgetGet <- ${ALARM_PANEL_WIDGET}`);
      if (!controller.status && !controller.lastError) {
        await controller.refresh();
      }
      return {
        // The controller nudges the widget whenever a read changes it: the TTL
        // is only a safety net.
        ttl_seconds: Math.min(3600, Math.max(60, controller.config.refresh_interval * 4)),
        components: buildAlarmPanelContent(controller),
      };
    },

    async action(controller, { actionKey, params, values }) {
      logger.info(`onWidgetAction <- ${ALARM_PANEL_WIDGET}.${actionKey}`);
      if (actionKey === WIDGET_ACTIONS.ARM_ALL) {
        const areas = (await controller.targetAreas()).filter(
          (area) => area.armStatus === ARM_STATUS.NOT_ARMED,
        );
        if (areas.length === 0) {
          return TEXTS.nothingToArm;
        }
        for (const area of areas) {
          await controller.armArea(area);
        }
        return MESSAGES.armed;
      }
      if (actionKey === WIDGET_ACTIONS.DISARM_ALL) {
        // An older core drops the form: never disarm without the typed code.
        const code = typeof values?.code === 'string' ? values.code.trim() : '';
        if (!code) {
          throw new UserError(TEXTS.noCode);
        }
        const areas = (await controller.targetAreas()).filter(
          (area) => area.armStatus !== ARM_STATUS.NOT_ARMED || isTriggered(area),
        );
        if (areas.length === 0) {
          return TEXTS.nothingToDisarm;
        }
        for (const area of areas) {
          await controller.disarmArea(area, code);
        }
        return MESSAGES.disarmed;
      }
      if (actionKey.startsWith(`${WIDGET_ACTIONS.RUN_SCENARIO}_`)) {
        const scenario = await controller.runScenario(params?.scenario);
        return MESSAGES.scenarioRun(scenario.name);
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};
