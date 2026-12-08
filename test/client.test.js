import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ElmaxCloudClient,
  ElmaxLocalClient,
  ERROR_CODES,
  parseToken,
} from '../src/elmax/client.js';
import { createMemoryCertificateStore } from '../src/certificateStore.js';
import {
  CERTIFICATE,
  CLOUD_HASH,
  createFakeElmax,
  EMAIL,
  LOCAL_HOST,
  PASSWORD,
  PIN,
  USER_CODE,
} from './helpers/fakeElmax.js';

const noSleep = async () => {};

function cloudClient(elmax, extra = {}) {
  return new ElmaxCloudClient({
    username: EMAIL,
    password: PASSWORD,
    request: elmax.request,
    sleep: noSleep,
    ...extra,
  });
}

test('parseToken strips the "JWT " prefix and reads the expiry and the e-mail', () => {
  const payload = Buffer.from(JSON.stringify({ email: 'a@b.c', exp: 1000 })).toString('base64url');
  const token = parseToken(`JWT x.${payload}.y`);
  assert.equal(token.jwt, `x.${payload}.y`);
  assert.equal(token.email, 'a@b.c');
  assert.equal(token.expiresAt, 1_000_000);
  assert.equal(parseToken(''), null);
  assert.equal(parseToken(undefined), null);
});

test('the cloud client logs in once and sends the token as "JWT <jwt>"', async () => {
  const elmax = createFakeElmax();
  const client = cloudClient(elmax);
  const panels = await client.listPanels();
  await client.getPanelStatus(CLOUD_HASH, PIN);
  assert.deepEqual(panels, [{ id: CLOUD_HASH, name: 'My home', online: true }]);
  assert.equal(elmax.logins.cloud, 1);
  const authorized = elmax.requests.filter((request) => request.headers.Authorization);
  assert.ok(authorized.every((request) => /^JWT [^ ]+$/.test(request.headers.Authorization)));
});

test('the cloud client refuses wrong credentials', async () => {
  const elmax = createFakeElmax();
  const client = cloudClient(elmax, { password: 'wrong' });
  await assert.rejects(client.listPanels(), { code: ERROR_CODES.INVALID_CREDENTIALS });
});

test('a wrong panel PIN is reported as such', async () => {
  const elmax = createFakeElmax();
  await assert.rejects(cloudClient(elmax).getPanelStatus(CLOUD_HASH, '999999'), {
    code: ERROR_CODES.INVALID_PIN,
  });
});

test('a busy panel (HTTP 422) is retried, then reported', async () => {
  const elmax = createFakeElmax();
  const client = cloudClient(elmax);
  elmax.busy = 2;
  assert.equal((await client.listPanels()).length, 1);
  elmax.busy = 10;
  await assert.rejects(client.listPanels(), { code: ERROR_CODES.PANEL_BUSY });
});

test('a token close to its expiry is renewed by logging in again', async () => {
  const elmax = createFakeElmax();
  let now = Date.now();
  const client = cloudClient(elmax, { now: () => now });
  await client.listPanels();
  now += 36000 * 1000; // ten hours later
  await client.listPanels();
  assert.equal(elmax.logins.cloud, 2);
});

test('a token the cloud no longer knows is renewed once', async () => {
  const elmax = createFakeElmax();
  const client = cloudClient(elmax);
  await client.listPanels();
  client.token.jwt = 'forged'; // the cloud answers 200 + "no valid auth token"
  assert.equal((await client.listPanels()).length, 1);
  assert.equal(elmax.logins.cloud, 2);
});

test('a command sends the user code in the body, a wrong code is reported', async () => {
  const elmax = createFakeElmax();
  const client = cloudClient(elmax);
  await client.sendCommand(`${CLOUD_HASH}-area-0`, '4', USER_CODE);
  assert.deepEqual(elmax.commands.at(-1), {
    endpointId: `${CLOUD_HASH}-area-0`,
    command: '4',
    body: { code: USER_CODE },
  });
  assert.ok(elmax.requests.at(-1).url.endsWith(`/api/ext/${CLOUD_HASH}-area-0/4`));
  await assert.rejects(client.sendCommand(`${CLOUD_HASH}-area-0`, '0', '0000'), {
    code: ERROR_CODES.INVALID_CODE,
  });
});

test('the local client pins the panel certificate on first use', async () => {
  const elmax = createFakeElmax();
  const store = createMemoryCertificateStore();
  let fetched = 0;
  const client = new ElmaxLocalClient({
    host: LOCAL_HOST,
    port: 443,
    pin: PIN,
    certificateStore: store,
    fetchCertificate: async () => {
      fetched += 1;
      return CERTIFICATE;
    },
    request: elmax.request,
    sleep: noSleep,
  });
  const status = await client.getPanelStatus();
  assert.ok(Array.isArray(status.aree));
  assert.equal(fetched, 1);
  assert.equal(await store.get(`${LOCAL_HOST}:443`), CERTIFICATE);
  assert.ok(elmax.requests.every((request) => request.certificate === CERTIFICATE));
  assert.deepEqual(elmax.requests[0].body, { pin: PIN });
  assert.ok(elmax.requests.at(-1).url.endsWith('/api/v2/discovery'));

  // A new client (restart) reuses the pinned certificate.
  const again = new ElmaxLocalClient({
    host: LOCAL_HOST,
    port: 443,
    pin: PIN,
    certificateStore: store,
    fetchCertificate: async () => assert.fail('the certificate is pinned'),
    request: elmax.request,
  });
  await again.getPanelStatus();
});

test('the local client posts commands under /cmd and refuses a wrong PIN', async () => {
  const elmax = createFakeElmax();
  const client = new ElmaxLocalClient({
    host: LOCAL_HOST,
    port: 443,
    pin: PIN,
    fetchCertificate: elmax.fetchCertificate,
    request: elmax.request,
  });
  await client.sendCommand('13762559c53cd093171-uscita-0', 'on');
  assert.ok(elmax.requests.at(-1).url.endsWith('/api/v2/cmd/13762559c53cd093171-uscita-0/on'));
  assert.equal(elmax.panel.outputs[0].aperta, true);

  const wrong = new ElmaxLocalClient({
    host: LOCAL_HOST,
    port: 443,
    pin: '111111',
    fetchCertificate: elmax.fetchCertificate,
    request: elmax.request,
  });
  await assert.rejects(wrong.getPanelStatus(), { code: ERROR_CODES.INVALID_PIN });
});

test('a plain HTTP local client fetches no certificate', async () => {
  const requests = [];
  const client = new ElmaxLocalClient({
    host: 'fe80::1',
    port: 80,
    https: false,
    pin: PIN,
    fetchCertificate: async () => assert.fail('no certificate over HTTP'),
    request: async (request) => {
      requests.push(request);
      return { status: 401, body: null };
    },
  });
  await assert.rejects(client.getPanelStatus(), { code: ERROR_CODES.INVALID_PIN });
  assert.equal(requests[0].url, 'http://[fe80::1]:80/api/v2/login');
});

test('a certificate other than the pinned one is reported as changed', async () => {
  const client = new ElmaxLocalClient({
    host: LOCAL_HOST,
    port: 443,
    pin: PIN,
    certificateStore: createMemoryCertificateStore({ [`${LOCAL_HOST}:443`]: CERTIFICATE }),
    request: async () => {
      const err = new Error('self-signed certificate');
      err.code = 'DEPTH_ZERO_SELF_SIGNED_CERT';
      throw err;
    },
  });
  await assert.rejects(client.getPanelStatus(), { code: ERROR_CODES.CERTIFICATE_CHANGED });
});
