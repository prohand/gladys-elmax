import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  hasCloudAccess,
  hasLocalAccess,
  MAX_REFRESH_INTERVAL,
  MIN_REFRESH_INTERVAL,
  normalizeConfig,
} from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig trims the texts but keeps the password as typed', () => {
  const config = normalizeConfig({
    username: ' me@example.com ',
    password: ' p ',
    panel_id: ' abc ',
  });
  assert.equal(config.username, 'me@example.com');
  assert.equal(config.password, ' p ');
  assert.equal(config.panel_id, 'abc');
});

test('normalizeConfig coerces the numbers coming from a form and bounds them', () => {
  assert.equal(normalizeConfig({ refresh_interval: '45' }).refresh_interval, 45);
  assert.equal(normalizeConfig({ refresh_interval: 1 }).refresh_interval, MIN_REFRESH_INTERVAL);
  assert.equal(normalizeConfig({ refresh_interval: 99999 }).refresh_interval, MAX_REFRESH_INTERVAL);
  assert.equal(normalizeConfig({ refresh_interval: '' }).refresh_interval, 30);
  assert.equal(normalizeConfig({ local_port: '8443' }).local_port, 8443);
});

test('normalizeConfig strips a scheme or a path typed in the panel address', () => {
  assert.equal(
    normalizeConfig({ local_host: 'https://192.168.1.50/api/v2' }).local_host,
    '192.168.1.50',
  );
});

test('local_https defaults to true, only an explicit false disables it', () => {
  assert.equal(normalizeConfig().local_https, true);
  assert.equal(normalizeConfig({ local_https: false }).local_https, false);
  assert.equal(normalizeConfig({ local_https: 'false' }).local_https, false);
});

test('GLADYS_PREFER_LOCAL defaults to true and only an explicit false disables it', () => {
  assert.equal(normalizeConfig().GLADYS_PREFER_LOCAL, true);
  assert.equal(normalizeConfig({ GLADYS_PREFER_LOCAL: true }).GLADYS_PREFER_LOCAL, true);
  assert.equal(normalizeConfig({ GLADYS_PREFER_LOCAL: false }).GLADYS_PREFER_LOCAL, false);
});

test('the cloud needs both the e-mail and the password, the local API an address', () => {
  assert.equal(hasCloudAccess(normalizeConfig({ username: 'me@example.com' })), false);
  assert.equal(hasCloudAccess(normalizeConfig({ username: 'me', password: 'p' })), true);
  assert.equal(hasLocalAccess(normalizeConfig()), false);
  assert.equal(hasLocalAccess(normalizeConfig({ local_host: '10.0.0.2' })), true);
});
