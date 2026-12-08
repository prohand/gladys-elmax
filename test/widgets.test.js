import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeElmax, cloudConfig, USER_CODE } from './helpers/fakeElmax.js';
import { startIntegration } from './helpers/setup.js';

const WIDGET = 'alarm_panel';

async function contentOf(gladys) {
  const ack = await gladys.fake.widgetGet(WIDGET);
  assert.equal(ack.success, true);
  return ack.data.content;
}

test('the widget shows the areas, the open zones and the shortcuts, within the budget', async () => {
  const elmax = createFakeElmax();
  elmax.panel.areas[0].stato = 4;
  const { gladys } = await startIntegration({ config: cloudConfig(), elmax });
  const content = await contentOf(gladys);
  assert.deepEqual(validateWidgetContent(content), []);
  const status = content.components.find((component) => component.type === 'status');
  assert.deepEqual(
    status.items.map((item) => [item.label.en ?? item.label, item.value.en ?? item.value]),
    [
      ['Home', 'Armed (total)'],
      ['Garage', 'Disarmed'],
      ['Connection', 'Cloud'],
    ],
  );
  const tiles = content.components.filter((component) => component.type === 'value');
  assert.deepEqual(
    tiles.map((tile) => tile.value.en ?? tile.value),
    ['1/2', 1],
  );
  const buttons = content.components.filter((component) => component.type === 'button');
  assert.deepEqual(
    buttons.map((button) => button.action.key),
    ['arm_all', 'disarm_all', 'run_scenario_0', 'run_scenario_1'],
  );
});

test('the widget flags a triggered alarm and an area that cannot be armed', async () => {
  const elmax = createFakeElmax();
  elmax.panel.areas[0].stato = 4;
  elmax.panel.areas[0].statoSessione = 3;
  elmax.panel.areas[1].statoSessione = 1;
  const { gladys } = await startIntegration({ config: cloudConfig(), elmax });
  const content = await contentOf(gladys);
  const status = content.components.find((component) => component.type === 'status');
  assert.equal(status.items[0].color, 'danger');
  assert.equal(status.items[1].color, 'warning');
});

test('the widget explains an unreachable panel', async () => {
  const elmax = createFakeElmax();
  elmax.cloudDown = true;
  const { gladys } = await startIntegration({ config: cloudConfig(), elmax });
  const content = await contentOf(gladys);
  assert.deepEqual(validateWidgetContent(content), []);
  assert.ok(
    content.components.some(
      (component) => component.type === 'text' && component.variant === 'body',
    ),
  );
  assert.ok(!content.components.some((component) => component.type === 'button'));
});

test('arm_all arms the disarmed areas only', async () => {
  const elmax = createFakeElmax();
  elmax.panel.areas[0].stato = 4;
  const { gladys } = await startIntegration({ config: cloudConfig(), elmax });
  const ack = await gladys.fake.widgetAction(WIDGET, 'arm_all');
  assert.equal(ack.success, true);
  assert.deepEqual(
    elmax.commands.map((command) => [
      command.endpointId.split('-').slice(1).join('-'),
      command.command,
    ]),
    [['area-1', '4']],
  );
});

test('disarm_all needs the code typed in the widget form', async () => {
  const elmax = createFakeElmax();
  elmax.panel.areas[0].stato = 4;
  elmax.panel.areas[1].stato = 4;
  const { gladys } = await startIntegration({ config: cloudConfig({ user_code: '' }), elmax });
  const withoutCode = await gladys.fake.widgetAction(WIDGET, 'disarm_all');
  assert.equal(withoutCode.success, false);
  assert.equal(elmax.commands.length, 0);

  const ack = await gladys.fake.widgetAction(
    WIDGET,
    'disarm_all',
    {},
    { values: { code: USER_CODE } },
  );
  assert.equal(ack.success, true);
  assert.equal(ack.data.message.en, 'Disarming requested.');
  assert.deepEqual(
    elmax.commands.map((command) => command.body),
    [{ code: USER_CODE }, { code: USER_CODE }],
  );
});

test('a scenario button runs its scenario', async () => {
  const { gladys, elmax } = await startIntegration({ config: cloudConfig() });
  const content = await contentOf(gladys);
  const away = content.components.find((component) => component.label === 'Away');
  const ack = await gladys.fake.widgetAction(WIDGET, away.action.key, away.action.params);
  assert.equal(ack.data.message.fr, 'Scénario Away lancé.');
  assert.equal(elmax.commands.at(-1).command, 'on');
});

test('an unknown widget action fails, so the user sees the error', async () => {
  const { gladys } = await startIntegration({ config: cloudConfig() });
  const ack = await gladys.fake.widgetAction(WIDGET, 'self_destruct');
  assert.equal(ack.success, false);
});

test('the widget is nudged when a read changes it, not on every read', async () => {
  const { gladys, elmax, timers } = await startIntegration({ config: cloudConfig() });
  const nudges = gladys.fake.widgetRefreshes.length;
  await timers.runAll();
  assert.equal(gladys.fake.widgetRefreshes.length, nudges);
  elmax.panel.zones[0].aperta = true;
  await timers.runAll();
  assert.equal(gladys.fake.widgetRefreshes.length, nudges + 1);
});
