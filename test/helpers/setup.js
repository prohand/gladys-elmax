// Starts the whole integration against the SDK's fake Gladys and a fake Elmax.

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { createMemoryCertificateStore } from '../../src/certificateStore.js';
import { createFakeElmax, createManualTimers } from './fakeElmax.js';

export async function startIntegration({
  config = {},
  elmax = createFakeElmax(),
  connect = true,
} = {}) {
  const gladys = createFakeGladys({ config });
  const timers = createManualTimers();
  const certificateStore = createMemoryCertificateStore();
  const controller = registerHandlers(gladys, {
    deps: {
      request: elmax.request,
      sleep: async () => {},
      fetchCertificate: elmax.fetchCertificate,
    },
    certificateStore,
    timers,
  });
  if (connect) {
    await gladys.connect();
  }
  return { gladys, elmax, controller, timers, certificateStore };
}

/** The Gladys device of a published device external_id (as the user created it). */
export function deviceOf(gladys, externalId) {
  const device = gladys.fake.discoveredDevices.find(
    (candidate) => candidate.external_id === externalId,
  );
  if (!device) {
    throw new Error(`Device ${externalId} not published`);
  }
  return device;
}

export function featureOf(device, key) {
  const feature = device.features.find(
    (candidate) => candidate.external_id === `${device.external_id}:${key}`,
  );
  if (!feature) {
    throw new Error(`Feature ${key} not found on ${device.external_id}`);
  }
  return feature;
}
