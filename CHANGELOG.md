# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-12-08

### Added

- First version of the Elmax integration, created from the Gladys JavaScript template.
- Elmax cloud connection (e-mail, password, panel PIN) and local API v2 connection to recent panels, with the panel certificate pinned on first use and a fallback between the two channels following "Prefer the local connection".
- Devices: areas (arm / disarm switch, arm mode select with the partial modes, alarm triggered), zones (opening sensors), outputs (switches) and covers (open / close / stop, position).
- Scene triggers: alarm triggered, area armed or disarmed, panel online or offline.
- Scene actions: arm an area, disarm an area, run a scenario, read the panel.
- "Elmax alarm" dashboard widget: areas state, open zones, connection, arm / disarm (code typed on the spot) and scenario shortcuts.
- "Test the connection" and "Forget the panel certificate" buttons in the configuration.
- Documentation in English, French, German and Spanish, and a cover image.

### Changed

- SDK `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The template's demonstration devices, weather driver, scene and widget examples.

[Unreleased]: https://github.com/prohand/gladys-elmax/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-elmax/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-elmax/releases/tag/v1.1.0
