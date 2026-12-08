# Elmax

Control your **Elmax** alarm panels from Gladys: arm and disarm the areas, watch the zones (doors, windows, detectors), drive the outputs and the covers, and run the scenarios programmed in the panel.

The integration goes through the **Elmax cloud** (the same account as the Elmax app) and, for recent panels, can also read the panel **locally** on the home network, without depending on the Internet.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Elmax** and click **Install**.
3. Wait for the container to start: the integration appears in the list.

## Configuration

Open the **Configuration** tab of the integration.

### Elmax cloud account

- **E-mail** and **password**: those of the Elmax app.
- **Panel ID** (optional): leave it empty to use the first online panel of the account. If your account has several panels, the **Test the connection** button lists them with their ID.
- **Panel PIN**: it reads the panel (factory value `000000`, used when the field is empty).
- **User code**: the code typed on the keypad. It is sent to arm and disarm; it is **required to disarm** from Gladys.

### Local connection (optional)

Recent Elmax panels (local API v2, e.g. Phantom64 PRO) answer directly on the local network. Fill in their **address** (IP), the **port** (443 by default) and keep **HTTPS** enabled. The local connection uses the same PIN.

The panel presents a self-signed certificate: it is accepted on the first connection, then **pinned** (saved in `/data`). If the panel is replaced or updated and its certificate changes, the integration says so: click **Forget the panel certificate**.

With both the cloud **and** the local connection configured, the **Prefer the local connection** option chooses the channel tried first. If that channel fails, the integration falls back to the other one: the transport badge of the devices turns degraded (orange dot) with the reason.

### Refresh interval

The panel is read every 30 seconds by default (10 to 600 s). After each command, it is read again after 2 then 7 seconds to show the new state.

Save, then click **Test the connection**: the message names the panel found and counts its elements.

## Devices

The devices appear in the discovery screen of the integration. Only the elements visible in the Elmax app are offered.

| Elmax element            | Gladys device                                                                                                                                                              |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Area                     | **Armed** switch (on = total arming, off = disarming), **Arm mode** list (disarmed, partial P1, P2, P1+P2, total, as the area allows), read-only **Alarm triggered** siren |
| Zone (contact, detector) | Opening sensor (open / closed)                                                                                                                                             |
| Output                   | On / off switch                                                                                                                                                            |
| Cover                    | Open / close / stop, and read-only position                                                                                                                                |

An area that cannot be armed (a zone is open) refuses to arm with an explicit message.

## Scenes and dashboards

### Triggers

- **Elmax alarm triggered**: the alarm of an area went off. Filter: the area. Variables: area name, panel name.
- **Elmax area armed or disarmed**: an area changed mode. Filters: the area, the new mode. Variables: new mode, previous mode, area name.
- **Elmax panel online or offline**: the panel stopped answering, or answers again. Filter: the status. Variables: status, connection (local or cloud).

The states (armed, alarm, zone open) are device features too: the standard "device state" triggers work as well.

### Actions

- **Arm an Elmax area**: one area, or every area when the field is empty, in the chosen mode (total by default). Outputs: number of areas, mode.
- **Disarm an Elmax area**: one area or all of them, with the configured user code. Output: number of areas.
- **Run an Elmax scenario**: by name or number. Output: scenario name.
- **Read the Elmax panel**: reads the panel now. Outputs: panel reachable, alarm triggered, number of armed areas, number of open zones.

### "Elmax alarm" widget

The dashboard widget shows the number of armed areas and open zones, the state of every area (alarm in red, open zone in orange) and the connection. Its buttons: **Arm all** (with a confirmation), **Disarm** (the user code is asked every time, never stored in the dashboard) and the first two scenarios of the panel.

## Security

The password, the PIN and the user code are never written to the logs. The user code is only sent to the panel (or to the Elmax cloud), in the request body.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-elmax/issues).
