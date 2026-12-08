// -----------------------------------------------------------------------------
// Panel status, normalized.
//
// The panel answers `discovery` with Italian arrays (zone, uscite, aree,
// tapparelle, scenari) whose elements carry an `endpointId` such as
// "<panel id>-zona-3". The panel id prefix is NOT the same through the cloud
// and through the local API (cloud hash vs local id), so the integration keys
// every element on its kind and index ("zone-3"): the external ids stay the
// same whichever transport reads the panel. The endpointId of the transport
// in use is kept next to it, for the commands.
//
// Elements the installer hid (`visibile: false`) are hidden here too, like in
// the Elmax app: a panel declares up to 64 zones, most of them unused.
// -----------------------------------------------------------------------------

import { ALARM_STATUS, ARM_STATUS, COVER_MOTION } from './constants.js';

export const ELEMENT_KINDS = {
  AREA: 'area',
  ZONE: 'zone',
  OUTPUT: 'output',
  COVER: 'cover',
  SCENARIO: 'scenario',
};

function baseElement(kind, raw) {
  const index = Number(raw.indice);
  return {
    kind,
    key: `${kind}-${index}`,
    index,
    endpointId: String(raw.endpointId),
    name:
      typeof raw.nome === 'string' && raw.nome.trim() !== ''
        ? raw.nome.trim()
        : `${kind} ${index + 1}`,
  };
}

function listOf(raw, field) {
  const list = raw?.[field];
  return Array.isArray(list)
    ? list.filter(
        (item) =>
          item &&
          item.visibile !== false &&
          Number.isInteger(Number(item.indice)) &&
          item.endpointId !== undefined,
      )
    : [];
}

const toInt = (value, fallback) => {
  const number = Number(value);
  return Number.isInteger(number) ? number : fallback;
};

/**
 * Normalize a raw `discovery` answer.
 */
export function normalizeStatus(raw) {
  const areas = listOf(raw, 'aree').map((item) => ({
    ...baseElement(ELEMENT_KINDS.AREA, item),
    armStatus: toInt(item.stato, ARM_STATUS.NOT_ARMED),
    alarmStatus: toInt(item.statoSessione, ALARM_STATUS.NOT_ARMED_NOT_TRIGGERED),
    availableArmStatuses: Array.isArray(item.statiDisponibili)
      ? item.statiDisponibili.map(Number).filter((status) => Number.isInteger(status))
      : Object.values(ARM_STATUS),
  }));
  const zones = listOf(raw, 'zone').map((item) => ({
    ...baseElement(ELEMENT_KINDS.ZONE, item),
    open: item.aperta === true,
    excluded: item.esclusa === true,
  }));
  const outputs = listOf(raw, 'uscite').map((item) => ({
    ...baseElement(ELEMENT_KINDS.OUTPUT, item),
    on: item.aperta === true,
  }));
  // Covers exist only on panels with the cover (tapparelle) feature.
  const covers =
    raw?.tappFeature === false
      ? []
      : listOf(raw, 'tapparelle').map((item) => ({
          ...baseElement(ELEMENT_KINDS.COVER, item),
          motion: Object.values(COVER_MOTION).includes(item.stato) ? item.stato : COVER_MOTION.STOP,
          position: Math.min(100, Math.max(0, toInt(item.posizione, 0))),
        }));
  const scenarios =
    raw?.sceneFeature === false
      ? []
      : listOf(raw, 'scenari').map((item) => baseElement(ELEMENT_KINDS.SCENARIO, item));

  return {
    release: raw?.release === undefined ? undefined : String(raw.release),
    areas,
    zones,
    outputs,
    covers,
    scenarios,
  };
}

/** Every element of a normalized status, scenarios included. */
export function allElements(status) {
  return [
    ...status.areas,
    ...status.zones,
    ...status.outputs,
    ...status.covers,
    ...status.scenarios,
  ];
}

/** Find an element by its stable key ("area-0"). */
export function findElement(status, key) {
  return allElements(status).find((element) => element.key === key);
}

/** An area whose alarm went off. */
export const isTriggered = (area) => area.alarmStatus === ALARM_STATUS.TRIGGERED;

/** An area that cannot be armed right now (a zone is open). */
export const isNotArmable = (area) => area.alarmStatus === ALARM_STATUS.NOT_ARMED_NOT_ARMABLE;
