import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeStatus, findElement } from '../src/elmax/status.js';
import { CLOUD_HASH, createFakeElmax, LOCAL_ID } from './helpers/fakeElmax.js';

test('normalizeStatus keys the elements on their kind and index, not on the panel id', () => {
  const elmax = createFakeElmax();
  const cloud = normalizeStatus(elmax.rawStatus(CLOUD_HASH, { cloud: true }));
  const local = normalizeStatus(elmax.rawStatus(LOCAL_ID, { cloud: false }));
  const keys = (status) =>
    [
      ...status.areas,
      ...status.zones,
      ...status.outputs,
      ...status.covers,
      ...status.scenarios,
    ].map((element) => element.key);
  assert.deepEqual(keys(cloud), keys(local));
  assert.equal(findElement(cloud, 'area-0').endpointId, `${CLOUD_HASH}-area-0`);
  assert.equal(findElement(local, 'area-0').endpointId, `${LOCAL_ID}-area-0`);
});

test('normalizeStatus hides the elements the installer hid', () => {
  const elmax = createFakeElmax();
  const status = normalizeStatus(elmax.rawStatus(CLOUD_HASH, { cloud: true }));
  assert.deepEqual(
    status.zones.map((zone) => zone.name),
    ['Front door', 'Kitchen window'],
  );
});

test('normalizeStatus reads the areas, zones, outputs, covers and scenarios', () => {
  const elmax = createFakeElmax();
  elmax.panel.areas[0].stato = 4;
  elmax.panel.areas[0].statoSessione = 3;
  const status = normalizeStatus(elmax.rawStatus(CLOUD_HASH, { cloud: true }));
  assert.deepEqual(
    { ...status.areas[0], endpointId: undefined },
    {
      kind: 'area',
      key: 'area-0',
      index: 0,
      endpointId: undefined,
      name: 'Home',
      armStatus: 4,
      alarmStatus: 3,
      availableArmStatuses: [0, 1, 2, 3, 4],
    },
  );
  assert.equal(status.zones[1].open, true);
  assert.equal(status.outputs[0].on, false);
  assert.equal(status.covers[0].position, 100);
  assert.equal(status.covers[0].motion, 'stop');
  assert.equal(status.scenarios.length, 2);
  assert.equal(status.release, '11.7');
});

test('normalizeStatus drops the covers and scenarios of a panel without those features', () => {
  const elmax = createFakeElmax();
  const raw = {
    ...elmax.rawStatus(CLOUD_HASH, { cloud: true }),
    tappFeature: false,
    sceneFeature: false,
  };
  const status = normalizeStatus(raw);
  assert.deepEqual(status.covers, []);
  assert.deepEqual(status.scenarios, []);
});

test('normalizeStatus survives an empty or partial answer', () => {
  const status = normalizeStatus({ aree: [{ indice: 2, endpointId: 'x-area-2' }] });
  assert.equal(status.areas[0].name, 'area 3');
  assert.equal(status.areas[0].armStatus, 0);
  assert.deepEqual(normalizeStatus(null).zones, []);
});
