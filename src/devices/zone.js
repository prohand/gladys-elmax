// -----------------------------------------------------------------------------
// Device type: ZONE (an Elmax `zona`: a door or window contact, a detector).
//
// One read-only opening sensor. Gladys reads an opening sensor as 1 = closed,
// 0 = open; the panel says `aperta` (open, or the detector is active).
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { ELEMENT_KINDS } from '../elmax/status.js';

export const ZONE_FEATURES = { OPENING: 'opening' };

// Gladys' opening-sensor values (OPENING_SENSOR_STATE in the Gladys core).
const OPENING_SENSOR_STATE = { OPEN: 0, CLOSED: 1 };

export const zone = {
  kind: ELEMENT_KINDS.ZONE,

  buildDevice(gladys, element) {
    const ids = gladys.externalIds(ELEMENT_KINDS.ZONE, element.index);
    return {
      name: element.name,
      external_id: ids.device,
      features: [
        {
          name: 'Opening',
          external_id: ids.feature(ZONE_FEATURES.OPENING),
          category: DEVICE_FEATURE_CATEGORIES.OPENING_SENSOR,
          type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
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
    const ids = gladys.externalIds(ELEMENT_KINDS.ZONE, element.index);
    return [
      {
        device_feature_external_id: ids.feature(ZONE_FEATURES.OPENING),
        state: element.open ? OPENING_SENSOR_STATE.OPEN : OPENING_SENSOR_STATE.CLOSED,
      },
    ];
  },
};
