// -----------------------------------------------------------------------------
// Elmax API vocabulary, as spoken by the cloud (cloud.elmaxsrl.it) and by the
// local API v2 of the panels. Mirrors the `elmax-api` Python library used by
// the Home Assistant integration: the panel answers in Italian (zone, uscite,
// aree, tapparelle, scenari), the numeric codes below are the panel's own.
// -----------------------------------------------------------------------------

export const CLOUD_BASE_URL = 'https://cloud.elmaxsrl.it/api/ext';
export const LOCAL_API_PATH = '/api/v2';

// The PIN the cloud uses to read a panel when the user did not set one.
export const DEFAULT_PANEL_PIN = '000000';

// Arm status of an area (`stato`), also the code of the arm command.
export const ARM_STATUS = {
  NOT_ARMED: 0,
  ARMED_P1: 1,
  ARMED_P2: 2,
  ARMED_P1_P2: 3,
  ARMED_TOTALLY: 4,
};

// Alarm (session) status of an area (`statoSessione`).
export const ALARM_STATUS = {
  NOT_ARMED_NOT_TRIGGERED: 0,
  NOT_ARMED_NOT_ARMABLE: 1,
  ARMED_STANDBY: 2,
  TRIGGERED: 3,
};

// Stable names of the arm modes: stored by scenes (trigger filters, action
// fields) and used as the options of the area `mode` select. Never rename one.
export const AREA_MODES = {
  [ARM_STATUS.NOT_ARMED]: 'disarmed',
  [ARM_STATUS.ARMED_P1]: 'armed_p1',
  [ARM_STATUS.ARMED_P2]: 'armed_p2',
  [ARM_STATUS.ARMED_P1_P2]: 'armed_p1_p2',
  [ARM_STATUS.ARMED_TOTALLY]: 'armed_total',
};

export const MODE_TO_ARM_STATUS = Object.fromEntries(
  Object.entries(AREA_MODES).map(([status, mode]) => [mode, Number(status)]),
);

// Commands, sent as the last path segment of POST <base>/<endpointId>/<cmd>.
export const SWITCH_COMMAND = { ON: 'on', OFF: 'off' };
export const COVER_COMMAND = { UP: '1', DOWN: '2' };
export const SCENE_COMMAND = { TRIGGER: 'on' };

// Motion of a cover (`stato` of a tapparella).
export const COVER_MOTION = { UP: 'up', DOWN: 'down', STOP: 'stop' };

// HTTP 422: the panel is busy serving another request, retry shortly.
export const HTTP_PANEL_BUSY = 422;
export const BUSY_RETRIES = 3;
export const BUSY_WAIT_MS = 2000;

// Renew a token that expires within this delay.
export const TOKEN_RENEW_MARGIN_MS = 60_000;
