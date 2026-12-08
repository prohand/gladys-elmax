// -----------------------------------------------------------------------------
// Scene triggers (SDK v0.14+, Gladys 5.1+).
//
// What HAPPENS on the panel, fired with `gladys.publishSceneEvent` and declared
// in the manifest `scene_triggers` field (keys are forever: scenes store them):
//   - alarm_triggered          : the alarm of an area went off;
//   - area_mode_changed        : an area was armed (in some mode) or disarmed;
//   - panel_connection_changed : the panel became reachable or unreachable.
//
// The states themselves (armed, triggered, zone open) are device features
// published with `publishState`, so the standard "device state" triggers work
// too. An event is fired once per TRANSITION, computed by comparing two reads
// of the panel: the first read after a start fires nothing (no "before").
// -----------------------------------------------------------------------------

import { areaMode } from './devices/area.js';
import { ELEMENT_KINDS, isTriggered } from './elmax/status.js';

export const SCENE_TRIGGERS = {
  ALARM_TRIGGERED: 'alarm_triggered',
  AREA_MODE_CHANGED: 'area_mode_changed',
  PANEL_CONNECTION_CHANGED: 'panel_connection_changed',
};

export const SCENE_TRIGGER_KEYS = Object.values(SCENE_TRIGGERS);

export const PANEL_CONNECTION = { ONLINE: 'online', OFFLINE: 'offline' };

/**
 * The scene events between two reads of the panel: `[{ key, data }]`.
 * `data` is flat; `area` is the area device external_id, the value a
 * `"source": "devices"` filter stores.
 */
export function areaEvents(gladys, previous, next, panelName) {
  if (!previous || !next) {
    return [];
  }
  const before = new Map(previous.areas.map((area) => [area.index, area]));
  const events = [];
  for (const area of next.areas) {
    const old = before.get(area.index);
    if (!old) {
      continue;
    }
    const device = gladys.externalIds(ELEMENT_KINDS.AREA, area.index).device;
    if (isTriggered(area) && !isTriggered(old)) {
      events.push({
        key: SCENE_TRIGGERS.ALARM_TRIGGERED,
        data: { area: device, area_name: area.name, panel_name: panelName ?? null },
      });
    }
    if (area.armStatus !== old.armStatus) {
      events.push({
        key: SCENE_TRIGGERS.AREA_MODE_CHANGED,
        data: {
          area: device,
          mode: areaMode(area),
          previous_mode: areaMode(old),
          area_name: area.name,
        },
      });
    }
  }
  return events;
}

/** The connection event, on a transition only (`null` = unknown so far). */
export function connectionEvent(wasOnline, isOnline, transport) {
  if (wasOnline === null || wasOnline === isOnline) {
    return [];
  }
  return [
    {
      key: SCENE_TRIGGERS.PANEL_CONNECTION_CHANGED,
      data: {
        status: isOnline ? PANEL_CONNECTION.ONLINE : PANEL_CONNECTION.OFFLINE,
        transport,
      },
    },
  ];
}
