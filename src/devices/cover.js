// -----------------------------------------------------------------------------
// Device type: COVER (an Elmax `tapparella`: a roller shutter).
//
//   - `state`    open / close / stop (Gladys COVER_STATE: 1 / -1 / 0);
//   - `position` read-only, 0 (closed) to 100 % (open).
// The panel has no stop command: like Home Assistant, the integration stops a
// moving cover by sending its current motion again.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { COVER_COMMAND, COVER_MOTION } from '../elmax/constants.js';
import { ELEMENT_KINDS } from '../elmax/status.js';

export const COVER_FEATURES = { STATE: 'state', POSITION: 'position' };

// Gladys' shutter command values (COVER_STATE in the Gladys core).
export const COVER_STATE = { STOP: 0, OPEN: 1, CLOSE: -1 };

const MOTION_TO_STATE = {
  [COVER_MOTION.UP]: COVER_STATE.OPEN,
  [COVER_MOTION.DOWN]: COVER_STATE.CLOSE,
  [COVER_MOTION.STOP]: COVER_STATE.STOP,
};

export const cover = {
  kind: ELEMENT_KINDS.COVER,

  buildDevice(gladys, element) {
    const ids = gladys.externalIds(ELEMENT_KINDS.COVER, element.index);
    return {
      name: element.name,
      external_id: ids.device,
      features: [
        {
          name: 'Open/Close',
          external_id: ids.feature(COVER_FEATURES.STATE),
          category: DEVICE_FEATURE_CATEGORIES.SHUTTER,
          type: DEVICE_FEATURE_TYPES.SHUTTER.STATE,
          min: -1,
          max: 1,
          read_only: false,
          has_feedback: true,
          keep_history: false,
        },
        {
          name: 'Position',
          external_id: ids.feature(COVER_FEATURES.POSITION),
          category: DEVICE_FEATURE_CATEGORIES.SHUTTER,
          type: DEVICE_FEATURE_TYPES.SHUTTER.POSITION,
          unit: DEVICE_FEATURE_UNITS.PERCENT,
          min: 0,
          max: 100,
          read_only: true,
          has_feedback: true,
          keep_history: true,
        },
      ],
    };
  },

  states(gladys, element) {
    const ids = gladys.externalIds(ELEMENT_KINDS.COVER, element.index);
    return [
      {
        device_feature_external_id: ids.feature(COVER_FEATURES.STATE),
        state: MOTION_TO_STATE[element.motion],
      },
      { device_feature_external_id: ids.feature(COVER_FEATURES.POSITION), state: element.position },
    ];
  },

  async onSetValue(controller, { element, featureKey, value }) {
    if (featureKey !== COVER_FEATURES.STATE) {
      throw new Error(`The ${featureKey} feature of a cover is read-only`);
    }
    const state = Number(value);
    if (state === COVER_STATE.OPEN) {
      await controller.sendCommand(element, COVER_COMMAND.UP);
    } else if (state === COVER_STATE.CLOSE) {
      await controller.sendCommand(element, COVER_COMMAND.DOWN);
    } else if (state === COVER_STATE.STOP) {
      // Read the current motion first: the one known may be a refresh old.
      const current = (await controller.refreshElement(element)) ?? element;
      if (current.motion === COVER_MOTION.UP) {
        await controller.sendCommand(current, COVER_COMMAND.UP);
      } else if (current.motion === COVER_MOTION.DOWN) {
        await controller.sendCommand(current, COVER_COMMAND.DOWN);
      }
    } else {
      throw new Error(`Unknown cover command: ${value}`);
    }
  },
};
