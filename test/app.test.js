import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createFakeElmax,
  cloudConfig,
  localConfig,
  CLOUD_HASH,
  LOCAL_ID,
  USER_CODE,
} from './helpers/fakeElmax.js';
import { deviceOf, featureOf, startIntegration } from './helpers/setup.js';
import { COMMAND_REFRESH_DELAYS_MS } from '../src/controller.js';

const AREA_0 = 'ext:test-integration:area:0';

test('on connection the panel is read through the cloud and mirrored in Gladys', async () => {
  const { gladys } = await startIntegration({ config: cloudConfig() });
  assert.equal(gladys.fake.discoveredDevices.length, 6);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.equal(gladys.fake.lastState(`${AREA_0}:armed`), 0);
  assert.equal(gladys.fake.lastState('ext:test-integration:zone:1:opening'), 0);
  assert.ok(gladys.fake.transports.length === 6);
  assert.ok(
    gladys.fake.transports.every((entry) => entry.transport === 'cloud' && !entry.degraded),
  );
  assert.deepEqual(gladys.fake.sceneEvents, [], 'the first read fires nothing');
  assert.ok(gladys.fake.widgetRefreshes.includes('alarm_panel'));
});

test('an unconfigured integration says what to fill in', async () => {
  const { gladys } = await startIntegration();
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /cloud account/);
  assert.equal(gladys.fake.discoveredDevices.length, 0);
});

test('wrong cloud credentials are reported in the connection status', async () => {
  const { gladys } = await startIntegration({ config: cloudConfig({ password: 'wrong' }) });
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.fr, /mot de passe/);
});

test('an offline panel is reported, and a configured panel id must exist', async () => {
  const elmax = createFakeElmax();
  elmax.online = false;
  const offline = await startIntegration({ config: cloudConfig(), elmax });
  assert.match(offline.gladys.fake.connectionStatus.message.en, /offline/);

  const missing = await startIntegration({ config: cloudConfig({ panel_id: 'nope' }) });
  assert.match(missing.gladys.fake.connectionStatus.message.en, /panel ID/);
});

test('the refresh loop runs at the configured interval and publishes only changes', async () => {
  const { gladys, elmax, timers } = await startIntegration({
    config: cloudConfig({ refresh_interval: 45 }),
  });
  assert.deepEqual(
    [...timers.pending.values()].map((timer) => timer.delay),
    [45_000],
  );
  const published = gladys.fake.states.length;
  await timers.runAll();
  assert.equal(gladys.fake.states.length, published, 'nothing changed, nothing published');
  elmax.panel.zones[0].aperta = true;
  await timers.runAll();
  assert.equal(gladys.fake.states.length, published + 1);
  assert.equal(gladys.fake.lastState('ext:test-integration:zone:0:opening'), 0);
});

test('the scene events follow the transitions of the areas and of the connection', async () => {
  const { gladys, elmax, timers } = await startIntegration({ config: cloudConfig() });
  elmax.panel.areas[0].stato = 4;
  await timers.runAll();
  elmax.panel.areas[0].statoSessione = 3;
  await timers.runAll();
  await timers.runAll(); // still triggered: no second event
  elmax.cloudDown = true;
  await timers.runAll();
  elmax.cloudDown = false;
  await timers.runAll();
  assert.deepEqual(gladys.fake.sceneEvents, [
    {
      key: 'area_mode_changed',
      data: { area: AREA_0, mode: 'armed_total', previous_mode: 'disarmed', area_name: 'Home' },
    },
    { key: 'alarm_triggered', data: { area: AREA_0, area_name: 'Home', panel_name: 'My home' } },
    { key: 'panel_connection_changed', data: { status: 'offline', transport: null } },
    { key: 'panel_connection_changed', data: { status: 'online', transport: 'cloud' } },
  ]);
  assert.ok(gladys.fake.transports.some((entry) => entry.transport === 'unreachable'));
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
});

test('the armed switch arms totally and disarms with the user code', async () => {
  const { gladys, elmax, timers } = await startIntegration({ config: cloudConfig() });
  const area = deviceOf(gladys, AREA_0);
  assert.equal((await gladys.fake.setValue(area, featureOf(area, 'armed'), 1)).success, true);
  assert.deepEqual(elmax.commands.at(-1), {
    endpointId: `${CLOUD_HASH}-area-0`,
    command: '4',
    body: { code: USER_CODE },
  });
  // Quick re-reads follow the command.
  assert.deepEqual(
    [...timers.pending.values()].map((timer) => timer.delay).filter((d) => d !== 30_000),
    COMMAND_REFRESH_DELAYS_MS,
  );
  await timers.runAll();
  assert.equal(gladys.fake.lastState(`${AREA_0}:armed`), 1);
  assert.equal(gladys.fake.lastState(`${AREA_0}:mode`), 'armed_total');

  assert.equal((await gladys.fake.setValue(area, featureOf(area, 'armed'), 0)).success, true);
  assert.deepEqual(elmax.commands.at(-1).command, '0');
});

test('the mode select arms in a partial mode, and refuses a mode the area lacks', async () => {
  const { gladys, elmax } = await startIntegration({ config: cloudConfig() });
  const home = deviceOf(gladys, AREA_0);
  assert.equal(
    (await gladys.fake.setValue(home, featureOf(home, 'mode'), 'armed_p1')).success,
    true,
  );
  assert.equal(elmax.commands.at(-1).command, '1');

  const garage = deviceOf(gladys, 'ext:test-integration:area:1');
  const ack = await gladys.fake.setValue(garage, featureOf(garage, 'mode'), 'armed_p2');
  assert.equal(ack.success, false);
  assert.match(ack.error, /does not accept/);
});

test('an area with an open zone is not armed, and disarming needs a user code', async () => {
  const elmax = createFakeElmax();
  elmax.panel.areas[0].statoSessione = 1; // not armable
  const { gladys } = await startIntegration({ config: cloudConfig({ user_code: '' }), elmax });
  const area = deviceOf(gladys, AREA_0);
  const arm = await gladys.fake.setValue(area, featureOf(area, 'armed'), 1);
  assert.equal(arm.success, false);
  assert.match(arm.error, /zone is open/);
  const disarm = await gladys.fake.setValue(area, featureOf(area, 'armed'), 0);
  assert.equal(disarm.success, false);
  assert.match(disarm.error, /user code/);
  assert.equal(elmax.commands.length, 0);
});

test('a wrong user code is refused by the panel', async () => {
  const { gladys } = await startIntegration({ config: cloudConfig({ user_code: '0000' }) });
  const area = deviceOf(gladys, AREA_0);
  const ack = await gladys.fake.setValue(area, featureOf(area, 'armed'), 0);
  assert.equal(ack.success, false);
});

test('outputs switch on and off, covers open, close and stop', async () => {
  const { gladys, elmax } = await startIntegration({ config: cloudConfig() });
  const light = deviceOf(gladys, 'ext:test-integration:output:0');
  await gladys.fake.setValue(light, featureOf(light, 'switch'), 1);
  assert.equal(elmax.commands.at(-1).command, 'on');
  await gladys.fake.setValue(light, featureOf(light, 'switch'), 0);
  assert.equal(elmax.commands.at(-1).command, 'off');

  const shutter = deviceOf(gladys, 'ext:test-integration:cover:0');
  await gladys.fake.setValue(shutter, featureOf(shutter, 'state'), -1);
  assert.equal(elmax.commands.at(-1).command, '2');
  // Stop: the panel has no stop command, the current motion is sent again.
  await gladys.fake.setValue(shutter, featureOf(shutter, 'state'), 0);
  assert.equal(elmax.commands.at(-1).command, '2');
  assert.equal(elmax.commands.length, 4);
  await gladys.fake.setValue(shutter, featureOf(shutter, 'state'), 1);
  assert.equal(elmax.commands.at(-1).command, '1');

  const position = await gladys.fake.setValue(shutter, featureOf(shutter, 'position'), 50);
  assert.equal(position.success, false, 'the position is read-only');
});

test('the local API is preferred when configured, with the same devices', async () => {
  const { gladys, elmax } = await startIntegration({
    config: { ...cloudConfig(), ...localConfig() },
  });
  assert.equal(gladys.fake.discoveredDevices.length, 6);
  assert.ok(gladys.fake.transports.every((entry) => entry.transport === 'local'));
  assert.equal(elmax.logins.cloud, 0);
  const light = deviceOf(gladys, 'ext:test-integration:output:0');
  await gladys.fake.setValue(light, featureOf(light, 'switch'), 1);
  assert.equal(elmax.commands.at(-1).endpointId, `${LOCAL_ID}-uscita-0`);
});

test('a failing local API falls back to the cloud, flagged as degraded', async () => {
  const elmax = createFakeElmax();
  elmax.localDown = true;
  const { gladys } = await startIntegration({
    config: { ...cloudConfig(), ...localConfig() },
    elmax,
  });
  const entry = gladys.fake.transports.at(-1);
  assert.equal(entry.transport, 'cloud');
  assert.equal(entry.degraded, true);
  assert.match(entry.message.en, /Local connection failed/);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
});

test('without the local preference the cloud is tried first', async () => {
  const { gladys, elmax } = await startIntegration({
    config: { ...cloudConfig(), ...localConfig(), GLADYS_PREFER_LOCAL: false },
  });
  assert.equal(gladys.fake.transports.at(-1).transport, 'cloud');
  assert.equal(elmax.logins.local, 0);
});

test('a configuration update switches the channel live', async () => {
  const { gladys } = await startIntegration({ config: { ...cloudConfig(), ...localConfig() } });
  assert.equal(gladys.fake.transports.at(-1).transport, 'local');
  await gladys.fake.configUpdated({
    ...cloudConfig(),
    ...localConfig(),
    GLADYS_PREFER_LOCAL: false,
  });
  assert.equal(gladys.fake.transports.at(-1).transport, 'cloud');
});

test('a scan request re-publishes the devices', async () => {
  const { gladys } = await startIntegration({ config: cloudConfig() });
  const before = gladys.fake.bodies('POST', '/discovered_device').length;
  await gladys.fake.scanRequest();
  assert.equal(gladys.fake.bodies('POST', '/discovered_device').length, before + 1);
});

test('the test_connection action says what it found', async () => {
  const { gladys } = await startIntegration({ config: cloudConfig() });
  const ack = await gladys.fake.action('test_connection');
  assert.equal(ack.success, true);
  assert.match(ack.data.message.en, /Connected to My home \(cloud\)\. 2 areas, 2 zones/);
  assert.match(ack.data.message.de, /Verbunden/);

  const wrong = await startIntegration({ config: cloudConfig({ password: 'x' }) });
  const failed = await wrong.gladys.fake.action('test_connection');
  assert.match(failed.data.message.en, /refused the e-mail/);
});

test('forget_local_certificate clears the pinned certificate', async () => {
  const { gladys, certificateStore } = await startIntegration({ config: localConfig() });
  assert.ok(await certificateStore.get('192.168.1.50:443'));
  const ack = await gladys.fake.action('forget_local_certificate');
  assert.match(ack.data.message.en, /Certificate forgotten/);
});

test('a disconnection stops the refresh loop', async () => {
  const { gladys, timers } = await startIntegration({ config: cloudConfig() });
  assert.equal(timers.pending.size, 1);
  await gladys.disconnect();
  assert.equal(timers.pending.size, 0);
});

test('the degraded badge message fits the 200 characters of the tooltip', async () => {
  const elmax = createFakeElmax();
  const request = elmax.request;
  elmax.request = async (req) => {
    if (req.url.includes('192.168.1.50')) {
      const err = new Error('self-signed certificate');
      err.code = 'DEPTH_ZERO_SELF_SIGNED_CERT';
      throw err;
    }
    return request(req);
  };
  const { gladys } = await startIntegration({
    config: { ...cloudConfig(), ...localConfig() },
    elmax,
  });
  const entry = gladys.fake.transports.at(-1);
  assert.equal(entry.degraded, true);
  for (const text of Object.values(entry.message)) {
    assert.ok(text.length <= 200, text);
  }
});

test('the armed switch of an area without total arming uses its widest mode', async () => {
  const elmax = createFakeElmax();
  elmax.panel.areas[1].statiDisponibili = [0, 1, 2];
  const { gladys } = await startIntegration({ config: cloudConfig(), elmax });
  const garage = deviceOf(gladys, 'ext:test-integration:area:1');
  assert.equal((await gladys.fake.setValue(garage, featureOf(garage, 'armed'), 1)).success, true);
  assert.equal(elmax.commands.at(-1).command, '2');
});
