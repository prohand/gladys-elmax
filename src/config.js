// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it for you
// (`gladys.getConfig()`) and notifies you of every change through
// `gladys.onConfigUpdated()`.
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  // Elmax cloud account (cloud.elmaxsrl.it).
  username: '',
  password: '',
  // Hash of the panel to use: empty = the first online panel of the account.
  panel_id: '',
  // PIN that reads the panel (cloud) and logs into its local API. Empty = the
  // panel's factory PIN (000000).
  panel_pin: '',
  // User code sent to arm and disarm the areas.
  user_code: '',
  // Local API v2 of the panel, on the home network.
  local_host: '',
  local_port: 443,
  local_https: true,
  // Seconds between two reads of the panel (Home Assistant reads every 30 s).
  refresh_interval: 30,
  // Reserved key (NOT in config_schema): because the manifest declares both
  // 'local' and 'cloud' in its `transports` field, Gladys shows a standard
  // "Prefer the local connection" toggle and sends the user's choice here.
  // Read-only for the integration; defaults to true.
  GLADYS_PREFER_LOCAL: true,
};

export const MIN_REFRESH_INTERVAL = 10;
export const MAX_REFRESH_INTERVAL = 600;

const text = (value) => (value === undefined || value === null ? '' : String(value).trim());

function numberIn(value, fallback, min, max) {
  const number = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(number)));
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    username: text(raw.username),
    // Passwords and codes are kept as typed (a space can be part of one).
    password: raw.password === undefined || raw.password === null ? '' : String(raw.password),
    panel_id: text(raw.panel_id),
    panel_pin: text(raw.panel_pin),
    user_code: text(raw.user_code),
    local_host: text(raw.local_host)
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, ''),
    local_port: numberIn(raw.local_port, DEFAULT_CONFIG.local_port, 1, 65535),
    // Booleans may arrive as strings from a form.
    local_https: raw.local_https !== false && raw.local_https !== 'false',
    refresh_interval: numberIn(
      raw.refresh_interval,
      DEFAULT_CONFIG.refresh_interval,
      MIN_REFRESH_INTERVAL,
      MAX_REFRESH_INTERVAL,
    ),
    // The preference is a boolean; anything but an explicit false means true.
    GLADYS_PREFER_LOCAL: raw.GLADYS_PREFER_LOCAL !== false,
  };
}

/** The cloud account is filled in. */
export const hasCloudAccess = (config) => config.username !== '' && config.password !== '';

/** The panel address on the home network is filled in. */
export const hasLocalAccess = (config) => config.local_host !== '';
