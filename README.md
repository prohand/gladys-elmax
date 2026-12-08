# Elmax

Control your Elmax alarm panels from [Gladys Assistant](https://gladysassistant.com): arm and disarm the areas, watch the zones, drive the outputs and covers, run the panel scenarios. Through the Elmax cloud, or locally with the panels that have the local API v2.

_Pilotez vos centrales d'alarme Elmax depuis Gladys Assistant._

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-elmax/issues).

## Install

From Gladys: **Integrations** → external integrations store → **Elmax** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-elmax · Open in a codespace: https://codespaces.new/prohand/gladys-elmax

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-elmax:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
