// -----------------------------------------------------------------------------
// A fake Elmax API, cloud and local, for the tests: it answers the requests
// the clients send through their injected `request` function, like the real
// API does (shapes taken from the Home Assistant test fixtures). No network.
// -----------------------------------------------------------------------------

export const CLOUD_HASH = '2db3dae30b9102de4d078706f94d0708';
export const LOCAL_ID = '13762559c53cd093171';
export const EMAIL = 'me@example.com';
export const PASSWORD = 'secret';
export const PIN = '000000';
export const USER_CODE = '1234';
export const LOCAL_HOST = '192.168.1.50';
export const CERTIFICATE = '-----BEGIN CERTIFICATE-----\nFAKE\n-----END CERTIFICATE-----\n';

const CLOUD_URL = 'https://cloud.elmaxsrl.it/api/ext';
const LOCAL_URL = `https://${LOCAL_HOST}:443/api/v2`;

function makeJwt(claims) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}.signature`;
}

function defaultPanel() {
  return {
    areas: [
      { indice: 0, nome: 'Home', stato: 0, statoSessione: 0, statiDisponibili: [0, 1, 2, 3, 4] },
      { indice: 1, nome: 'Garage', stato: 0, statoSessione: 0, statiDisponibili: [0, 4] },
    ],
    zones: [
      { indice: 0, nome: 'Front door', aperta: false, esclusa: false },
      { indice: 1, nome: 'Kitchen window', aperta: true, esclusa: false },
      { indice: 2, nome: 'Unused zone', aperta: false, esclusa: false, visibile: false },
    ],
    outputs: [{ indice: 0, nome: 'Garden light', aperta: false }],
    covers: [{ indice: 0, nome: 'Living room shutter', stato: 'stop', posizione: 100 }],
    scenarios: [
      { indice: 0, nome: 'Night' },
      { indice: 1, nome: 'Away' },
    ],
  };
}

/**
 * @param {object} [options]
 * @param {number} [options.now] the clock the tokens are minted with (ms)
 */
export function createFakeElmax({ now = Date.now() } = {}) {
  const fake = {
    panel: defaultPanel(),
    online: true,
    cloudDown: false,
    localDown: false,
    busy: 0,
    commands: [],
    requests: [],
    logins: { cloud: 0, local: 0 },
    tokenLifetimeSeconds: 36000,
    now,
  };

  const element = (prefix, kind, raw) => ({
    endpointId: `${prefix}-${kind}-${raw.indice}`,
    visibile: raw.visibile ?? true,
    ...raw,
  });

  fake.rawStatus = (prefix, { cloud }) => ({
    release: cloud ? 11.7 : 'PHANTOM64PRO_GSM 11.9.844',
    tappFeature: true,
    sceneFeature: true,
    ...(cloud ? { centrale: CLOUD_HASH, utente: EMAIL } : {}),
    zone: fake.panel.zones.map((zone) => element(prefix, 'zona', zone)),
    uscite: fake.panel.outputs.map((output) => element(prefix, 'uscita', output)),
    aree: fake.panel.areas.map((area) => element(prefix, 'area', area)),
    tapparelle: fake.panel.covers.map((cover) => element(prefix, 'tapparella', cover)),
    gruppi: [],
    scenari: fake.panel.scenarios.map((scenario) => element(prefix, 'scenario', scenario)),
  });

  const token = (claims) =>
    `JWT ${makeJwt({
      ...claims,
      iat: Math.floor(fake.now / 1000),
      exp: Math.floor(fake.now / 1000) + fake.tokenLifetimeSeconds,
    })}`;

  const ok = (body) => ({ status: 200, body });

  function runCommand(prefix, endpointId, command, body) {
    const [, kind, index] = endpointId.slice(prefix.length).split('-');
    fake.commands.push({ endpointId, command, body });
    const lists = {
      zona: 'zones',
      uscita: 'outputs',
      area: 'areas',
      tapparella: 'covers',
      scenario: 'scenarios',
    };
    const target = fake.panel[lists[kind]]?.find((item) => item.indice === Number(index));
    if (!target) {
      return { status: 404, body: null };
    }
    if (kind === 'area') {
      if (body?.code !== USER_CODE && !(Number(command) !== 0 && body?.code === null)) {
        return { status: 403, body: null };
      }
      target.stato = Number(command);
      if (Number(command) === 0) {
        target.statoSessione = 0;
      }
    } else if (kind === 'uscita') {
      target.aperta = command === 'on';
    } else if (kind === 'tapparella') {
      target.stato = command === '1' ? 'up' : 'down';
    }
    return ok({});
  }

  function authorized(headers) {
    return (
      typeof headers?.Authorization === 'string' &&
      /^JWT \S+\.\S+\.\S+$/.test(headers.Authorization)
    );
  }

  fake.request = async ({ method, url, headers, body, certificate }) => {
    fake.requests.push({ method, url, headers, body, certificate });
    if (url.startsWith(CLOUD_URL)) {
      if (fake.cloudDown) {
        throw new Error('getaddrinfo ENOTFOUND cloud.elmaxsrl.it');
      }
      const path = url.slice(CLOUD_URL.length);
      if (path === '/login') {
        fake.logins.cloud += 1;
        if (body?.username !== EMAIL || body?.password !== PASSWORD) {
          return { status: 401, body: { message: 'Missing credentials' } };
        }
        return ok({
          token: token({ _id: 'u1', email: EMAIL, role: 'user' }),
          user: { email: EMAIL },
        });
      }
      if (!authorized(headers)) {
        return ok({ message: 'no valid auth token' });
      }
      if (fake.busy > 0) {
        fake.busy -= 1;
        return { status: 422, body: null };
      }
      if (path === '/devices') {
        return ok([
          {
            centrale_online: fake.online,
            hash: CLOUD_HASH,
            username: [{ name: EMAIL, label: 'My home' }],
          },
        ]);
      }
      const discovery = path.match(/^\/discovery\/([^/]+)\/([^/]+)$/);
      if (discovery) {
        if (discovery[1] !== CLOUD_HASH) {
          return { status: 404, body: null };
        }
        if (discovery[2] !== PIN) {
          return { status: 403, body: null };
        }
        return ok(fake.rawStatus(CLOUD_HASH, { cloud: true }));
      }
      const command = path.match(/^\/([^/]+)\/([^/]+)$/);
      if (method === 'POST' && command) {
        return runCommand(CLOUD_HASH, decodeURIComponent(command[1]), command[2], body);
      }
      return { status: 404, body: null };
    }

    if (url.startsWith(LOCAL_URL)) {
      if (fake.localDown) {
        throw new Error(`connect ECONNREFUSED ${LOCAL_HOST}:443`);
      }
      const path = url.slice(LOCAL_URL.length);
      if (path === '/login') {
        fake.logins.local += 1;
        if (body?.pin !== PIN) {
          return { status: 401, body: null };
        }
        return ok({ token: token({ role: 'user' }) });
      }
      if (!authorized(headers)) {
        return { status: 401, body: null };
      }
      if (path === '/discovery') {
        return ok(fake.rawStatus(LOCAL_ID, { cloud: false }));
      }
      const command = path.match(/^\/cmd\/([^/]+)\/([^/]+)$/);
      if (method === 'POST' && command) {
        return runCommand(LOCAL_ID, decodeURIComponent(command[1]), command[2], body);
      }
      return { status: 404, body: null };
    }
    throw new Error(`Unexpected request to ${url}`);
  };

  fake.fetchCertificate = async () => CERTIFICATE;

  return fake;
}

/** Timers that only fire when the test says so. */
export function createManualTimers() {
  let nextId = 1;
  const pending = new Map();
  return {
    pending,
    setTimeout(callback, delay) {
      const id = nextId++;
      pending.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
    /** Run (once) every pending timer, and resolve when they settled. */
    async runAll() {
      const due = [...pending.entries()];
      pending.clear();
      await Promise.all(due.map(([, { callback }]) => callback()));
    },
  };
}

export const cloudConfig = (extra = {}) => ({
  username: EMAIL,
  password: PASSWORD,
  panel_pin: PIN,
  user_code: USER_CODE,
  ...extra,
});

export const localConfig = (extra = {}) => ({
  local_host: LOCAL_HOST,
  panel_pin: PIN,
  user_code: USER_CODE,
  ...extra,
});
