import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeElmax, cloudConfig, CLOUD_HASH } from './helpers/fakeElmax.js';
import { startIntegration } from './helpers/setup.js';
import { SCENE_TRIGGER_KEYS } from '../src/sceneTriggers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declarationOf = (list, key) => manifest[list].find((entry) => entry.key === key);

test('every fired event only carries keys declared as filters or variables', async () => {
  const { gladys, elmax, timers } = await startIntegration({ config: cloudConfig() });
  elmax.panel.areas[1].stato = 4;
  elmax.panel.areas[1].statoSessione = 3;
  await timers.runAll();
  elmax.cloudDown = true;
  await timers.runAll();
  const fired = new Set(gladys.fake.sceneEvents.map((event) => event.key));
  assert.deepEqual([...fired].sort(), [...SCENE_TRIGGER_KEYS].sort());
  for (const { key, data } of gladys.fake.sceneEvents) {
    const declaration = declarationOf('scene_triggers', key);
    const declared = new Set([
      ...(declaration.fields ?? []).map((field) => field.key),
      ...(declaration.variables ?? []).map((variable) => variable.key),
    ]);
    for (const dataKey of Object.keys(data)) {
      assert.ok(declared.has(dataKey), `${key}: "${dataKey}" is not declared`);
    }
  }
});

test('the area filter of the triggers receives the area device external id', async () => {
  const { gladys, elmax, timers } = await startIntegration({ config: cloudConfig() });
  elmax.panel.areas[1].stato = 4;
  await timers.runAll();
  assert.equal(gladys.fake.sceneEvents[0].data.area, 'ext:test-integration:area:1');
  const modes = declarationOf('scene_triggers', 'area_mode_changed')
    .fields.find((field) => field.key === 'mode')
    .options.map((option) => option.value);
  assert.ok(modes.includes(gladys.fake.sceneEvents[0].data.mode));
});

test('arm_area arms one area in the chosen mode', async () => {
  const { gladys, elmax } = await startIntegration({ config: cloudConfig() });
  const ack = await gladys.fake.sceneAction('arm_area', {
    area: 'ext:test-integration:area:0',
    mode: 'armed_p1_p2',
  });
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, { areas: 1, mode: 'armed_p1_p2' });
  assert.equal(elmax.commands.at(-1).endpointId, `${CLOUD_HASH}-area-0`);
  assert.equal(elmax.commands.at(-1).command, '3');
});

test('arm_area without an area arms every area, totally by default', async () => {
  const { gladys, elmax } = await startIntegration({ config: cloudConfig() });
  const ack = await gladys.fake.sceneAction('arm_area', {});
  assert.deepEqual(ack.data.outputs, { areas: 2, mode: 'armed_total' });
  assert.deepEqual(
    elmax.commands.map((command) => command.command),
    ['4', '4'],
  );
});

test('arm_area on a device that is not an area fails this action only', async () => {
  const { gladys } = await startIntegration({ config: cloudConfig() });
  const ack = await gladys.fake.sceneAction('arm_area', { area: 'ext:test-integration:zone:0' });
  assert.equal(ack.success, false);
});

test('disarm_area disarms with the configured user code', async () => {
  const elmax = createFakeElmax();
  elmax.panel.areas[0].stato = 4;
  const { gladys } = await startIntegration({ config: cloudConfig(), elmax });
  const ack = await gladys.fake.sceneAction('disarm_area', { area: 'ext:test-integration:area:0' });
  assert.deepEqual(ack.data.outputs, { areas: 1 });
  assert.equal(elmax.panel.areas[0].stato, 0);
});

test('run_scenario finds a scenario by name or number', async () => {
  const { gladys, elmax } = await startIntegration({ config: cloudConfig() });
  const byName = await gladys.fake.sceneAction('run_scenario', { scenario: 'night' });
  assert.deepEqual(byName.data.outputs, { scenario: 'Night' });
  assert.deepEqual(elmax.commands.at(-1), {
    endpointId: `${CLOUD_HASH}-scenario-0`,
    command: 'on',
    body: undefined,
  });
  const byNumber = await gladys.fake.sceneAction('run_scenario', { scenario: '2' });
  assert.deepEqual(byNumber.data.outputs, { scenario: 'Away' });
  const unknown = await gladys.fake.sceneAction('run_scenario', { scenario: 'Party' });
  assert.equal(unknown.success, false);
});

test('refresh_panel reads the panel and returns a summary', async () => {
  const elmax = createFakeElmax();
  const { gladys } = await startIntegration({ config: cloudConfig(), elmax });
  elmax.panel.areas[0].stato = 4;
  elmax.panel.areas[0].statoSessione = 3;
  const ack = await gladys.fake.sceneAction('refresh_panel');
  assert.deepEqual(ack.data.outputs, {
    online: true,
    triggered: true,
    armed_areas: 1,
    open_zones: 1,
  });
  elmax.cloudDown = true;
  const offline = await gladys.fake.sceneAction('refresh_panel');
  assert.equal(offline.data.outputs.online, false);
});

test('scene actions never fire a scene event themselves', async () => {
  const { gladys } = await startIntegration({ config: cloudConfig() });
  await gladys.fake.sceneAction('arm_area', { area: 'ext:test-integration:area:0' });
  assert.deepEqual(gladys.fake.sceneEvents, []);
});
