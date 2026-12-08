// -----------------------------------------------------------------------------
// Scene actions (SDK v0.14+, Gladys 5.1+).
//
// Operations a scene author places in a scene, declared in the manifest
// `scene_actions` field and registered by src/app.js with
// `gladys.onSceneAction(key, ...)`:
//   - arm_area      : arm one area (or every area) in a mode;
//   - disarm_area   : disarm one area (or every area), with the user code;
//   - run_scenario  : run a scenario of the panel, by name or number;
//   - refresh_panel : read the panel now and return a summary.
//
// `fields` arrive RESOLVED (scene variables substituted, defaults applied); a
// `"source": "devices"` field is the chosen device external_id. Throwing fails
// THIS action only. No scene event is fired here: a scene bound to it would
// loop (the mode change is seen by the next read, like any other).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { AREA_MODES, ARM_STATUS } from './elmax/constants.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  async arm_area(controller, fields) {
    logger.info(`Scene action arm_area <- ${fields.area ?? 'all areas'}`);
    const mode = fields.mode || AREA_MODES[ARM_STATUS.ARMED_TOTALLY];
    const areas = await controller.targetAreas(fields.area);
    for (const area of areas) {
      await controller.armArea(area, mode);
    }
    return { areas: areas.length, mode };
  },

  async disarm_area(controller, fields) {
    logger.info(`Scene action disarm_area <- ${fields.area ?? 'all areas'}`);
    const areas = await controller.targetAreas(fields.area);
    for (const area of areas) {
      await controller.disarmArea(area);
    }
    return { areas: areas.length };
  },

  async run_scenario(controller, fields) {
    logger.info(`Scene action run_scenario <- ${fields.scenario}`);
    const scenario = await controller.runScenario(fields.scenario);
    return { scenario: scenario.name };
  },

  async refresh_panel(controller) {
    logger.info('Scene action refresh_panel');
    const status = await controller.refresh();
    if (!status) {
      return { online: false, triggered: false, armed_areas: 0, open_zones: 0 };
    }
    const summary = controller.summary(status);
    return {
      online: true,
      triggered: summary.triggered,
      armed_areas: summary.armedAreas,
      open_zones: summary.openZones,
    };
  },
};
