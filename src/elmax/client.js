// -----------------------------------------------------------------------------
// Elmax API clients: the cloud (cloud.elmaxsrl.it, e-mail + password) and the
// local API v2 of a panel on the home network (panel PIN).
//
// Both speak the same language once logged in: a panel status (`discovery`)
// and commands posted to an element (`<endpointId>/<command>`). Protocol
// details follow the `elmax-api` library used by Home Assistant:
//   - the token comes as "JWT <jwt>" and goes back as `Authorization: JWT <jwt>`;
//     it lasts a few hours and is renewed by logging in again;
//   - HTTP 422 means "panel busy": retried a few times, 2 s apart;
//   - HTTP 403 on a command means a wrong user code, on a status a wrong PIN.
// -----------------------------------------------------------------------------

import {
  BUSY_RETRIES,
  BUSY_WAIT_MS,
  CLOUD_BASE_URL,
  DEFAULT_PANEL_PIN,
  HTTP_PANEL_BUSY,
  LOCAL_API_PATH,
  TOKEN_RENEW_MARGIN_MS,
} from './constants.js';
import { fetchServerCertificate, httpRequest } from './http.js';

export const ERROR_CODES = {
  INVALID_CREDENTIALS: 'invalid_credentials',
  INVALID_PIN: 'invalid_pin',
  INVALID_CODE: 'invalid_code',
  PANEL_BUSY: 'panel_busy',
  PANEL_NOT_FOUND: 'panel_not_found',
  PANEL_OFFLINE: 'panel_offline',
  CERTIFICATE_CHANGED: 'certificate_changed',
  HTTP: 'http',
};

export class ElmaxError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'ElmaxError';
    this.code = code;
    this.status = status;
  }
}

const COMMON_HEADERS = {
  Accept: 'application/json',
  'Content-Type': 'application/json',
  'User-Agent': 'gladys-elmax',
};

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Split the "JWT <jwt>" token the API returns and read its expiry (the
 * signature is the API's business, not ours).
 */
export function parseToken(rawToken) {
  if (typeof rawToken !== 'string' || rawToken.trim() === '') {
    return null;
  }
  const jwt = rawToken.replace(/^JWT\s+/i, '').trim();
  let claims;
  try {
    claims = JSON.parse(Buffer.from(jwt.split('.')[1] ?? '', 'base64url').toString('utf8')) ?? {};
  } catch {
    claims = {};
  }
  return {
    jwt,
    email: typeof claims.email === 'string' ? claims.email : undefined,
    expiresAt: Number.isFinite(claims.exp) ? claims.exp * 1000 : undefined,
  };
}

const segment = (value) => encodeURIComponent(String(value));

class ElmaxClient {
  constructor({ request = httpRequest, sleep = defaultSleep, now = Date.now } = {}) {
    this.request = request;
    this.sleep = sleep;
    this.now = now;
    this.token = null;
  }

  hasValidToken() {
    if (!this.token) {
      return false;
    }
    // A token without expiry is renewed every time, like the reference library.
    return (
      this.token.expiresAt !== undefined &&
      this.token.expiresAt - this.now() > TOKEN_RENEW_MARGIN_MS
    );
  }

  async ensureToken() {
    if (!this.hasValidToken()) {
      await this.login();
    }
  }

  async send(method, path, body, headers = {}) {
    return this.request({
      method,
      url: `${this.baseUrl}${path}`,
      headers: { ...COMMON_HEADERS, ...headers },
      body,
      certificate: this.certificate,
    });
  }

  /**
   * Authorized request with the protocol's retries: the panel-busy answer is
   * retried, an expired token renewed once. Resolves the JSON body.
   */
  async authorizedRequest(method, path, body, { forbiddenCode = ERROR_CODES.HTTP } = {}) {
    let renewed = false;
    for (let attempt = 0; ; attempt += 1) {
      await this.ensureToken();
      const res = await this.send(method, path, body, { Authorization: `JWT ${this.token.jwt}` });
      // The cloud answers an unknown token with a 200 and a message.
      const tokenRefused =
        res.status === 401 || (res.status === 200 && res.body?.message === 'no valid auth token');
      if (tokenRefused && !renewed) {
        renewed = true;
        this.token = null;
        continue;
      }
      if (tokenRefused) {
        throw new ElmaxError(ERROR_CODES.INVALID_CREDENTIALS, 'Elmax refused the token', 401);
      }
      if (res.status === HTTP_PANEL_BUSY) {
        if (attempt < BUSY_RETRIES) {
          await this.sleep(BUSY_WAIT_MS);
          continue;
        }
        throw new ElmaxError(ERROR_CODES.PANEL_BUSY, 'The Elmax panel is busy', res.status);
      }
      if (res.status === 403) {
        throw new ElmaxError(forbiddenCode, 'Elmax refused the request (403)', res.status);
      }
      if (res.status !== 200) {
        throw new ElmaxError(ERROR_CODES.HTTP, `Elmax answered HTTP ${res.status}`, res.status);
      }
      return res.body;
    }
  }

  /**
   * Send a command to an element of the panel. `code` is the user code an
   * area needs to arm or disarm (sent in the body, never in the URL).
   */
  async sendCommand(endpointId, command, code) {
    const body = code === undefined ? undefined : { code: code === '' ? null : code };
    await this.authorizedRequest('POST', this.commandPath(endpointId, command), body, {
      forbiddenCode: ERROR_CODES.INVALID_CODE,
    });
  }
}

/** The Elmax cloud: e-mail + password, then any panel of the account. */
export class ElmaxCloudClient extends ElmaxClient {
  constructor({ username, password, ...deps }) {
    super(deps);
    this.username = username;
    this.password = password;
    this.baseUrl = CLOUD_BASE_URL;
    this.transport = 'cloud';
  }

  async login() {
    const res = await this.send('POST', '/login', {
      username: this.username,
      password: this.password,
    });
    // The cloud answers a wrong password with a 401, or with an empty 200.
    const token = res.status === 200 ? parseToken(res.body?.token) : null;
    if (!token) {
      throw new ElmaxError(
        ERROR_CODES.INVALID_CREDENTIALS,
        'Elmax cloud login refused',
        res.status === 200 ? 401 : res.status,
      );
    }
    this.token = token;
  }

  /**
   * Panels of the account: `[{ id, name, online }]`. The name is the label
   * the logged-in user gave the panel.
   */
  async listPanels() {
    const panels = await this.authorizedRequest('GET', '/devices');
    if (!Array.isArray(panels)) {
      return [];
    }
    const email = this.token?.email ?? this.username;
    return panels.map((panel) => {
      const labels = Array.isArray(panel.username) ? panel.username : [];
      const own = labels.find((entry) => entry?.name === email) ?? labels[0];
      return {
        id: String(panel.hash),
        name: own?.label || String(panel.hash),
        online: panel.centrale_online === true,
      };
    });
  }

  async getPanelStatus(panelId, pin = DEFAULT_PANEL_PIN) {
    return this.authorizedRequest(
      'GET',
      `/discovery/${segment(panelId)}/${segment(pin || DEFAULT_PANEL_PIN)}`,
      undefined,
      { forbiddenCode: ERROR_CODES.INVALID_PIN },
    );
  }

  commandPath(endpointId, command) {
    return `/${segment(endpointId)}/${segment(command)}`;
  }
}

/**
 * The local API v2 of one panel, on the home network: logged in with the
 * panel PIN. Over HTTPS, the panel's self-signed certificate is fetched once
 * and then pinned (`certificateStore`).
 */
export class ElmaxLocalClient extends ElmaxClient {
  constructor({ host, port, https = true, pin, certificateStore, fetchCertificate, ...deps }) {
    super(deps);
    this.host = host;
    this.port = port;
    this.https = https;
    this.pin = pin || DEFAULT_PANEL_PIN;
    this.certificateStore = certificateStore;
    this.fetchCertificate = fetchCertificate ?? fetchServerCertificate;
    this.baseUrl = `${https ? 'https' : 'http'}://${formatHost(host)}:${port}${LOCAL_API_PATH}`;
    this.transport = 'local';
  }

  async ensureCertificate() {
    if (!this.https || this.certificate) {
      return;
    }
    const key = `${this.host}:${this.port}`;
    let certificate = await this.certificateStore?.get(key);
    if (!certificate) {
      certificate = await this.fetchCertificate(this.host, this.port);
      await this.certificateStore?.set(key, certificate);
    }
    this.certificate = certificate;
  }

  async login() {
    await this.ensureCertificate();
    const res = await this.send('POST', '/login', { pin: this.pin });
    if (res.status === 401 || res.status === 403) {
      throw new ElmaxError(ERROR_CODES.INVALID_PIN, 'The panel refused the PIN', res.status);
    }
    const token = res.status === 200 ? parseToken(res.body?.token) : null;
    if (!token) {
      throw new ElmaxError(ERROR_CODES.HTTP, `Panel login failed (HTTP ${res.status})`, res.status);
    }
    this.token = token;
  }

  // A certificate other than the pinned one: the panel was replaced, renewed
  // its certificate, or someone stands in between. Say so, the user decides.
  async send(...args) {
    try {
      return await super.send(...args);
    } catch (err) {
      if (this.https && /CERT|SELF_SIGNED|SSL|TLS/i.test(String(err?.code ?? ''))) {
        throw new ElmaxError(
          ERROR_CODES.CERTIFICATE_CHANGED,
          `The panel certificate no longer matches the pinned one (${err.code})`,
        );
      }
      throw err;
    }
  }

  async getPanelStatus() {
    return this.authorizedRequest('GET', '/discovery');
  }

  commandPath(endpointId, command) {
    return `/cmd/${segment(endpointId)}/${segment(command)}`;
  }
}

// An IPv6 literal needs brackets in a URL.
function formatHost(host) {
  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
}
