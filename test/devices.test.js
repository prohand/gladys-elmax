import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices, buildStates, findDeviceElement } from '../src/devices/index.js';
import { availableModes } from '../src/devices/area.js';
import { normalizeStatus } from '../src/elmax/status.js';
import { CLOUD_HASH, createFakeElmax, LOCAL_ID } from './helpers/fakeElmax.js';

const KNOWN_CATEGORIES = new Set(Object.values(DEVICE_FEATURE_CATEGORIES));
const KNOWN_UNITS = new Set(Object.values(DEVICE_FEATURE_UNITS));

function cloudStatus(elmax = createFakeElmax()) {
  return normalizeStatus(elmax.rawStatus(CLOUD_HASH, { cloud: true }));
}

test('one device per visible area, zone, output and cover', () => {
  const gladys = createFakeGladys();
  const devices = buildDiscoveredDevices(gladys, cloudStatus());
  assert.deepEqual(
    devices.map((device) => device.external_id),
    [
      'ext:test-integration:area:0',
      'ext:test-integration:area:1',
      'ext:test-integration:zone:0',
      'ext:test-integration:zone:1',
      'ext:test-integration:output:0',
      'ext:test-integration:cover:0',
    ],
  );
});

test('the external ids are the same through the cloud and through the local API', () => {
  const gladys = createFakeGladys();
  const elmax = createFakeElmax();
  const local = normalizeStatus(elmax.rawStatus(LOCAL_ID, { cloud: false }));
  assert.deepEqual(
    buildDiscoveredDevices(gladys, cloudStatus(elmax)),
    buildDiscoveredDevices(gladys, local),
  );
});

test('every feature carries name, min, max, read_only and has_feedback, with known constants', () => {
  const gladys = createFakeGladys();
  for (const device of buildDiscoveredDevices(gladys, cloudStatus())) {
    assert.ok(device.name, `${device.external_id} needs a name`);
    for (const feature of device.features) {
      const where = feature.external_id;
      assert.ok(feature.external_id.startsWith(`${device.external_id}:`), where);
      assert.equal(typeof feature.name, 'string', `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min`);
      assert.ok(Number.isFinite(feature.max), `${where}: max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
      assert.ok(KNOWN_CATEGORIES.has(feature.category), `${where}: category ${feature.category}`);
      const typeGroup = Object.entries(DEVICE_FEATURE_CATEGORIES).find(
        ([, value]) => value === feature.category,
      )[0];
      const knownTypes = new Set([
        ...Object.values(DEVICE_FEATURE_TYPES[typeGroup] ?? {}),
        ...Object.values(DEVICE_FEATURE_TYPES.SENSOR),
      ]);
      assert.ok(knownTypes.has(feature.type), `${where}: type ${feature.type}`);
      if (feature.unit !== undefined) {
        assert.ok(KNOWN_UNITS.has(feature.unit), `${where}: unit ${feature.unit}`);
      }
    }
  }
});

test('the fake Gladys accepts the publication of every device', async () => {
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, cloudStatus()));
  assert.equal(gladys.fake.discoveredDevices.length, 6);
});

test('an area offers only the arm modes it accepts', () => {
  const status = cloudStatus();
  assert.deepEqual(availableModes(status.areas[0]), [
    'disarmed',
    'armed_p1',
    'armed_p2',
    'armed_p1_p2',
    'armed_total',
  ]);
  assert.deepEqual(availableModes(status.areas[1]), ['disarmed', 'armed_total']);
  const gladys = createFakeGladys();
  const garage = buildDiscoveredDevices(gladys, status)[1];
  const mode = garage.features.find((feature) => feature.external_id.endsWith(':mode'));
  assert.deepEqual(
    mode.supported_options.map((option) => option.value),
    ['disarmed', 'armed_total'],
  );
});

test('states: armed / mode / triggered, opening 1 = closed, switch, cover', async () => {
  const elmax = createFakeElmax();
  elmax.panel.areas[0].stato = 2;
  elmax.panel.areas[1].statoSessione = 3;
  elmax.panel.covers[0].stato = 'down';
  elmax.panel.covers[0].posizione = 40;
  const gladys = createFakeGladys();
  const states = buildStates(gladys, cloudStatus(elmax));
  await gladys.publishStates(states);
  const last = (id) => gladys.fake.lastState(`ext:test-integration:${id}`);
  assert.equal(last('area:0:armed'), 1);
  assert.equal(last('area:0:mode'), 'armed_p2');
  assert.equal(last('area:0:triggered'), 0);
  assert.equal(last('area:1:armed'), 0);
  assert.equal(last('area:1:triggered'), 1);
  assert.equal(last('zone:0:opening'), 1, 'a closed door is 1 in Gladys');
  assert.equal(last('zone:1:opening'), 0, 'an open window is 0 in Gladys');
  assert.equal(last('output:0:switch'), 0);
  assert.equal(last('cover:0:state'), -1);
  assert.equal(last('cover:0:position'), 40);
});

test('findDeviceElement resolves a device external id, and nothing for a stranger', () => {
  const gladys = createFakeGladys();
  const status = cloudStatus();
  assert.equal(
    findDeviceElement(gladys, status, 'ext:test-integration:zone:1').element.name,
    'Kitchen window',
  );
  assert.equal(findDeviceElement(gladys, status, 'ext:test-integration:zone:9'), undefined);
});
