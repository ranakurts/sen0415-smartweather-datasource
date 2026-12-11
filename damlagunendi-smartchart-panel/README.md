# Grafana panel plugin template

This template is a starting point for building a panel plugin for Grafana.

## What are Grafana panel plugins?

Panel plugins allow you to add new types of visualizations to your dashboard, such as maps, clocks, pie charts, lists, and more.

Use panel plugins when you want to do things like visualize data returned by data source queries, navigate between dashboards, or control external systems (such as smart home devices).

## Getting started

### Frontend

1. Install dependencies

   ```bash
   npm install
   ```

2. Build plugin in development mode and run in watch mode

   ```bash
   npm run dev
   ```

3. Build plugin in production mode

   ```bash
   npm run build
   ```

4. Run the tests (using Jest)

   ```bash
   # Runs the tests and watches for changes, requires git init first
   npm run test

   # Exits after running all the tests
   npm run test:ci
   ```

5. Spin up a Grafana instance and run the plugin inside it (using Docker)

   ```bash
   npm run server
   ```

6. Run the E2E tests (using Playwright)

   ```bash
   # Spins up a Grafana instance first that we tests against
   npm run server

   # If you wish to start a certain Grafana version. If not specified will use latest by default
   GRAFANA_VERSION=11.3.0 npm run server

   # Starts the tests
   npm run e2e
   ```

7. Run the linter

   ```bash
   npm run lint

   # or

   npm run lint:fix
   ```

# Distributing your plugin

When distributing a Grafana plugin either within the community or privately the plugin must be signed so the Grafana application can verify its authenticity. This can be done with the `@grafana/sign-plugin` package.

_Note: It's not necessary to sign a plugin during development. The docker development environment that is scaffolded with `@grafana/create-plugin` caters for running the plugin without a signature._

## Initial steps

Before signing a plugin please read the Grafana [plugin publishing and signing criteria](https://grafana.com/legal/plugins/#plugin-publishing-and-signing-criteria) documentation carefully.

`@grafana/create-plugin` has added the necessary commands and workflows to make signing and distributing a plugin via the grafana plugins catalog as straightforward as possible.

Before signing a plugin for the first time please consult the Grafana [plugin signature levels](https://grafana.com/legal/plugins/#what-are-the-different-classifications-of-plugins) documentation to understand the differences between the types of signature level.

1. Create a [Grafana Cloud account](https://grafana.com/signup).
2. Make sure that the first part of the plugin ID matches the slug of your Grafana Cloud account.
   - _You can find the plugin ID in the `plugin.json` file inside your plugin directory. For example, if your account slug is `acmecorp`, you need to prefix the plugin ID with `acmecorp-`._
3. Create a Grafana Cloud API key with the `PluginPublisher` role.
4. Keep a record of this API key as it will be required for signing a plugin

## Signing a plugin

### Using Github actions release workflow

If the plugin is using the github actions supplied with `@grafana/create-plugin` signing a plugin is included out of the box. The [release workflow](./.github/workflows/release.yml) can prepare everything to make submitting your plugin to Grafana as easy as possible. Before being able to sign the plugin however a secret needs adding to the Github repository.

1. Please navigate to "settings > secrets > actions" within your repo to create secrets.
2. Click "New repository secret"
3. Name the secret "GRAFANA_API_KEY"
4. Paste your Grafana Cloud API key in the Secret field
5. Click "Add secret"

#### Push a version tag

To trigger the workflow we need to push a version tag to github. This can be achieved with the following steps:

1. Run `npm version <major|minor|patch>`
2. Run `git push origin main --follow-tags`

## Learn more

Below you can find source code for existing app plugins and other related documentation.

- [Basic panel plugin example](https://github.com/grafana/grafana-plugin-examples/tree/master/examples/panel-basic#readme)
- [`plugin.json` documentation](https://grafana.com/developers/plugin-tools/reference/plugin-json)
- [How to sign a plugin?](https://grafana.com/developers/plugin-tools/publish-a-plugin/sign-a-plugin)


## Run the integrated SmartWeather dashboard

The **SmartWeather – İstanbul Canlı** dashboard connects Rana’s Open-Meteo data source to Damla’s Smart Chart panel in one Grafana 13.2.4 instance. The query returns completed hourly data for temperature, relative humidity, wind speed and precipitation in İstanbul. The dashboard opens on the last seven days with automatic refresh off. Use **Refresh** to rerun the query. The panel computes its own six-hour forecasts from the returned history.

### Tested revisions and directory layout

Start with the supplied panel project on branch `damla/panel`. Its integration commit is `a7f82df`. The parent Git checkout is `sen0415-grafana-final`. Inside it, Compose expects these two directories next to each other:

| Directory under the parent checkout | Plugin ID |
| --- | --- |
| `damlagunendi-smartchart-panel/` | `damlagunendi-smartchart-panel` |
| `sen0415-smartweather-datasource/` | `ranakurt-smartweather-datasource` |

The data source is a separate Git repository. For a fresh setup, run this block from the **parent checkout** to get the tested revision. If the data source is already present, compare `git -C sen0415-smartweather-datasource rev-parse HEAD` with the hash below.

```bash
git clone --branch rana/datasource https://github.com/ranakurts/sen0415-smartweather-datasource.git &&
git -C sen0415-smartweather-datasource switch --detach 7fa06e6a3a150374cbf563920ac70c507c74f8ca
```

### Build and start Grafana

Use Bash in Ubuntu/WSL, Node.js 24.5 or later, npm and a running Docker engine with Compose. The local Grafana instance uses port 3000 and needs access to Open-Meteo for live queries.

From the **parent checkout**, build both plugins. Compose mounts their `dist/` directories into Grafana.

```bash
(cd sen0415-smartweather-datasource && npm ci && npm run build) &&
(cd damlagunendi-smartchart-panel && npm ci && npm run build)
```

After both builds succeed, start Grafana from the **panel directory**. The named volume stores Grafana’s database. The Compose file declares it as external, so create it before the first start. Running the volume command again reuses the existing volume and its data.

```bash
cd damlagunendi-smartchart-panel &&
docker volume create smartweather-grafana-data &&
GRAFANA_VERSION=13.2.4 docker compose up -d --build
```

### Verify the dashboard

Open [SmartWeather – İstanbul Canlı](http://localhost:3000/d/adxhfxh/smartweather-e28093-istanbul-canli). The combined panel should show four series. Hover over the chart to see their values in °C, %, km/h and mm/h. Wind-speed and precipitation forecast bands have a lower limit of zero.

| Setting | Project value |
| --- | --- |
| Live data source | `SmartWeather`, UID `smartweather` |
| Data source provisioning | `provisioning/datasources/smartweather.yml` |
| Dashboard provisioning | `provisioning/dashboards/smartweather-istanbul-canli.json`, UID `adxhfxh` |
| Default data source for the existing test dashboards | `TestData DB` |

To confirm file provisioning, open the [dashboard metadata](http://localhost:3000/api/dashboards/uid/adxhfxh) in the same signed-in browser. Look for `meta.provisioned` set to `true` and `meta.provisionedExternalId` ending in `smartweather-istanbul-canli.json`.

### Run the panel tests

From the **panel directory**, run `npm run test:ci`. For the browser tests, keep Grafana running. On a fresh Ubuntu installation, install Chromium and its runtime dependencies with `npx playwright install --with-deps chromium`. Then run:

```bash
(
  export GRAFANA_ADMIN_USER=admin
  IFS= read -rs -p "Grafana admin password: " GRAFANA_ADMIN_PASSWORD || exit 1
  printf '\n'
  export GRAFANA_ADMIN_PASSWORD
  npx playwright test --project=chromium --workers=1 --reporter=list
)
```

At integration commit `a7f82df`, the panel had 349 passing Jest tests and 35 passing Playwright checks (one authentication setup and 34 panel tests).
