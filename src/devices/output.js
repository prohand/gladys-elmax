// -----------------------------------------------------------------------------
// Device type: OUTPUT (an Elmax `uscita`: a relay driving a light, a gate...).
//
// One on/off switch, like the Home Assistant switch entity.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { SWITCH_COMMAND } from '../elmax/constants.js';
import { ELEMENT_KINDS } from '../elmax/status.js';

export const OUTPUT_FEATURES = { SWITCH: 'switch' };

export const output = {
  kind: ELEMENT_KINDS.OUTPUT,

  buildDevice(gladys, element) {
    const ids = gladys.externalIds(ELEMENT_KINDS.OUTPUT, element.index);
    return {
      name: element.name,
      external_id: ids.device,
      features: [
        {
          name: 'On/Off',
          external_id: ids.feature(OUTPUT_FEATURES.SWITCH),
          category: DEVICE_FEATURE_CATEGORIES.SWITCH,
          type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
          min: 0,
          max: 1,
          read_only: false,
          has_feedback: true,
          keep_history: true,
        },
      ],
    };
  },

  states(gladys, element) {
    const ids = gladys.externalIds(ELEMENT_KINDS.OUTPUT, element.index);
    return [
      {
        device_feature_external_id: ids.feature(OUTPUT_FEATURES.SWITCH),
        state: element.on ? 1 : 0,
      },
    ];
  },

  async onSetValue(controller, { element, featureKey, value }) {
    if (featureKey !== OUTPUT_FEATURES.SWITCH) {
      throw new Error(`Unknown output feature: ${featureKey}`);
    }
    await controller.sendCommand(
      element,
      Number(value) === 1 ? SWITCH_COMMAND.ON : SWITCH_COMMAND.OFF,
    );
  },
};
