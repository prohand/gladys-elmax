// -----------------------------------------------------------------------------
// Device registry.
//
// One blueprint per kind of panel element, each in its own file, with the same
// shape:
//   - kind                                : element kind (src/elmax/status.js)
//   - buildDevice(gladys, element)        : the discovery payload. Every
//     feature carries `name`, `min`, `max`, `read_only` and `has_feedback`
//   - states(gladys, element)             : the current states, in the
//     `publishStates` format
//   - onSetValue(controller, {...})       (optional): run a user command
//
// External ids: `gladys.externalIds(kind, index)`. The index is the panel's
// own number of the element (zone 3, area 0...): stable, and the same through
// the cloud and the local API, unlike the endpointId prefix.
//
// Scenarios are not devices: they are run from scenes and from the widget.
// -----------------------------------------------------------------------------

import { area } from './area.js';
import { zone } from './zone.js';
import { output } from './output.js';
import { cover } from './cover.js';

export const DEVICE_BLUEPRINTS = [area, zone, output, cover];

const STATUS_LISTS = { area: 'areas', zone: 'zones', output: 'outputs', cover: 'covers' };

/** Every [blueprint, element] pair of a normalized status. */
function* deviceElements(status) {
  for (const blueprint of DEVICE_BLUEPRINTS) {
    for (const element of status?.[STATUS_LISTS[blueprint.kind]] ?? []) {
      yield [blueprint, element];
    }
  }
}

/** The discovery payload: one device per visible element of the panel. */
export function buildDiscoveredDevices(gladys, status) {
  return [...deviceElements(status)].map(([blueprint, element]) =>
    blueprint.buildDevice(gladys, element),
  );
}

/** The states of every device, in the `publishStates` format. */
export function buildStates(gladys, status) {
  return [...deviceElements(status)].flatMap(([blueprint, element]) =>
    blueprint.states(gladys, element),
  );
}

/** External ids of every device, for the transport badges. */
export function deviceExternalIds(gladys, status) {
  return [...deviceElements(status)].map(
    ([blueprint, element]) => gladys.externalIds(blueprint.kind, element.index).device,
  );
}

/**
 * Find the blueprint and the element behind a device external_id (onSetValue,
 * scene actions on a chosen device). Resolves `undefined` when the device is
 * not, or no longer, on the panel.
 */
export function findDeviceElement(gladys, status, deviceExternalId) {
  for (const [blueprint, element] of deviceElements(status)) {
    if (gladys.externalIds(blueprint.kind, element.index).device === deviceExternalId) {
      return { blueprint, element };
    }
  }
  return undefined;
}

/** The feature key of a feature external_id (`<device external_id>:<key>`). */
export function featureKeyOf(deviceExternalId, featureExternalId) {
  return featureExternalId.startsWith(`${deviceExternalId}:`)
    ? featureExternalId.slice(deviceExternalId.length + 1)
    : featureExternalId;
}
