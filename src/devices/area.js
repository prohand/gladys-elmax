// -----------------------------------------------------------------------------
// Device type: ALARM AREA (an Elmax `area`).
//
// The heart of the integration: arm, disarm and watch each area of the panel.
//   - `armed`     on/off switch: on arms the area totally, off disarms it;
//   - `mode`      select of the arm modes the area accepts (disarmed, P1, P2,
//                 P1+P2, total), for the partial modes;
//   - `triggered` read-only siren: the alarm of the area went off.
// Arming and disarming need the user code of the configuration.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { AREA_MODES, ARM_STATUS, MODE_TO_ARM_STATUS } from '../elmax/constants.js';
import { ELEMENT_KINDS, isTriggered } from '../elmax/status.js';

export const AREA_FEATURES = { ARMED: 'armed', MODE: 'mode', TRIGGERED: 'triggered' };

// Labels of the `mode` options (a Gladys option label is a plain string).
export const MODE_LABELS = {
  disarmed: 'Disarmed',
  armed_p1: 'Armed P1',
  armed_p2: 'Armed P2',
  armed_p1_p2: 'Armed P1+P2',
  armed_total: 'Armed (total)',
};

/** The stable mode name of an area ("disarmed", "armed_total"...). */
export const areaMode = (area) => AREA_MODES[area.armStatus] ?? AREA_MODES[ARM_STATUS.NOT_ARMED];

/** Modes the area accepts, disarmed always first. */
export function availableModes(area) {
  const statuses = new Set([ARM_STATUS.NOT_ARMED, ...area.availableArmStatuses]);
  return Object.values(ARM_STATUS)
    .filter((status) => statuses.has(status))
    .map((status) => AREA_MODES[status]);
}

export const area = {
  kind: ELEMENT_KINDS.AREA,

  buildDevice(gladys, element) {
    const ids = gladys.externalIds(ELEMENT_KINDS.AREA, element.index);
    return {
      name: element.name,
      external_id: ids.device,
      features: [
        {
          name: 'Armed',
          external_id: ids.feature(AREA_FEATURES.ARMED),
          category: DEVICE_FEATURE_CATEGORIES.SWITCH,
          type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
          min: 0,
          max: 1,
          read_only: false,
          has_feedback: true,
          keep_history: true,
        },
        {
          name: 'Arm mode',
          external_id: ids.feature(AREA_FEATURES.MODE),
          category: DEVICE_FEATURE_CATEGORIES.TEXT,
          type: DEVICE_FEATURE_TYPES.TEXT.SELECT,
          min: 0,
          max: 0,
          read_only: false,
          has_feedback: true,
          keep_history: true,
          supported_options: availableModes(element).map((mode, index) => ({
            value: mode,
            label: MODE_LABELS[mode],
            sort_order: index,
          })),
        },
        {
          name: 'Alarm triggered',
          external_id: ids.feature(AREA_FEATURES.TRIGGERED),
          category: DEVICE_FEATURE_CATEGORIES.SIREN,
          type: DEVICE_FEATURE_TYPES.SIREN.BINARY,
          min: 0,
          max: 1,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
      ],
    };
  },

  states(gladys, element) {
    const ids = gladys.externalIds(ELEMENT_KINDS.AREA, element.index);
    return [
      {
        device_feature_external_id: ids.feature(AREA_FEATURES.ARMED),
        state: element.armStatus === ARM_STATUS.NOT_ARMED ? 0 : 1,
      },
      { device_feature_external_id: ids.feature(AREA_FEATURES.MODE), text: areaMode(element) },
      {
        device_feature_external_id: ids.feature(AREA_FEATURES.TRIGGERED),
        state: isTriggered(element) ? 1 : 0,
      },
    ];
  },

  async onSetValue(controller, { element, featureKey, value }) {
    if (featureKey === AREA_FEATURES.ARMED) {
      if (Number(value) === 1) {
        // Total arming, or the widest mode an area without it accepts.
        await controller.armArea(element, availableModes(element).at(-1));
      } else {
        await controller.disarmArea(element);
      }
      return;
    }
    if (featureKey === AREA_FEATURES.MODE) {
      const mode = String(value);
      if (!(mode in MODE_TO_ARM_STATUS)) {
        throw new Error(`Unknown arm mode: ${mode}`);
      }
      if (mode === AREA_MODES[ARM_STATUS.NOT_ARMED]) {
        await controller.disarmArea(element);
      } else {
        await controller.armArea(element, mode);
      }
      return;
    }
    throw new Error(`The ${featureKey} feature of an area is read-only`);
  },
};
