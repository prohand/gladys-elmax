// -----------------------------------------------------------------------------
// SDK wiring: registers every handler on the Gladys client, BEFORE connect().
//
// Kept apart from index.js so the tests run the whole integration against the
// SDK's fake Gladys (createFakeGladys) with a fake Elmax API.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { ElmaxController } from './controller.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS } from './widgets.js';
import { createCertificateStore } from './certificateStore.js';
import { ElmaxPanel } from './panel.js';
import { errorMessage, MESSAGES } from './messages.js';

const logger = createLogger({ name: 'app' });

// Manifest `actions` (buttons of the Configuration screen).
export const MANIFEST_ACTIONS = {
  /** Read the panel with the SAVED configuration and say what was found. */
  async test_connection(controller) {
    const panel = new ElmaxPanel({
      config: controller.config,
      deps: controller.deps,
      certificateStore: controller.certificateStore,
    });
    let panels = [];
    try {
      panels = await panel.listCloudPanels();
    } catch (err) {
      if (!panel.local) {
        return errorMessage(err);
      }
    }
    try {
      const status = await panel.refresh();
      const details = MESSAGES.elementsFound(
        status.areas.length,
        status.zones.length,
        status.outputs.length,
        status.covers.length,
        status.scenarios.length,
      );
      const message = MESSAGES.connectionOk(panel.panelName || 'Elmax', panel.transport, details);
      if (panels.length > 1) {
        const list = panels.map((entry) => `${entry.name} (${entry.id})`).join(', ');
        const more = MESSAGES.cloudPanels(list);
        for (const language of Object.keys(message)) {
          message[language] = `${message[language]} ${more[language]}`;
        }
      }
      // A working configuration: refresh what Gladys shows right away.
      controller.refresh();
      return message;
    } catch (err) {
      return errorMessage(err);
    }
  },

  /** Forget the pinned certificate of the local panel (panel replaced). */
  async forget_local_certificate(controller) {
    await controller.certificateStore?.clear();
    await controller.configure(controller.config);
    return MESSAGES.certificateForgotten;
  },
};

/**
 * Register the handlers of the integration on `gladys`.
 *
 * @param {object} gladys GladysIntegration (or createFakeGladys() in tests)
 * @param {object} [options] `{ deps, certificateStore, timers }`, see
 *   ElmaxController
 * @returns {ElmaxController}
 */
export function registerHandlers(gladys, options = {}) {
  const controller = new ElmaxController(gladys, {
    certificateStore: createCertificateStore(),
    ...options,
  });

  // Discovery: Gladys asks for the devices -> read the panel now. Re-publish
  // even an unchanged list: the Discovery screen waits for it.
  gladys.onScanRequest(async () => {
    controller.resetPublications();
    await controller.refresh();
  });

  gladys.onSetValue(async (device, feature, value) => {
    logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
    await controller.onSetValue(device, feature, value);
  });

  for (const [key, handler] of Object.entries(MANIFEST_ACTIONS)) {
    gladys.onAction(key, (fields) => handler(controller, fields));
  }

  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(controller, fields));
  }

  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, () => widget.get(controller));
    gladys.onWidgetAction(key, (actionKey, params, { settings, values } = {}) =>
      widget.action(controller, { actionKey, params, settings, values }),
    );
  }

  // A device created by the user: its states may have been dropped before it
  // existed (the SDK forgets them), publish them again now.
  gladys.onDeviceCreated(async () => {
    await controller.refresh();
  });

  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('Configuration updated');
    await controller.configure(newConfig);
  });

  gladys.on('connected', async () => {
    try {
      // Everything Gladys knew may be stale after a reconnection.
      controller.resetPublications();
      await controller.configure(await gladys.getConfig());
      await controller.start();
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
    }
  });

  gladys.on('disconnected', () => {
    controller.stop();
  });

  return controller;
}
