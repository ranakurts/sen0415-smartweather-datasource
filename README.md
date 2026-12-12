# SmartWeather AI – SEN0415 Final Project (Rana Neslihan Kurt & Damla Günendi)

This repository contains **both plugins** of the group project:

| Folder | Plugin | Author |
|---|---|---|
| repo root (`src/`, `tests/`) | `ranakurt-smartweather-datasource` – data source (Open-Meteo) | Rana Neslihan Kurt (2300006496) |
| `damlagunendi-smartchart-panel/` | `damlagunendi-smartchart-panel` – panel (charts, statistics, AI forecast, anomaly detection, risk analysis, CSV export) | Damla Günendi (2200004319) |

**Demo video:** https://youtu.be/e6ACX2ylUZ0

### Run both plugins together

```bash
npm install && npm run build                       # data source (repo root)
cd damlagunendi-smartchart-panel
npm install && npm run build                       # panel
ln -sfn . ../sen0415-smartweather-datasource       # panel's compose expects the data source at ../sen0415-smartweather-datasource
docker volume create smartweather-grafana-data
docker compose up --build
```

Open http://localhost:3000 → Dashboards → **SmartWeather – İstanbul Canlı** (Grafana 13.2.4).

![Damla's panel fed by Rana's data source](docs/final/damla-panel.jpg)

![Rana's data source – Save & test](docs/final/rana-savetest.jpg)

![Rana's query editor inside Damla's panel](docs/final/rana-query.jpg)

### AI evaluation (result)

The panel's forecasting models were compared with naive and seasonal-naive baselines in a rolling-origin
backtest on 30 days of real Open-Meteo data (Istanbul, Ankara, London; 4 variables; 1–12 h horizons;
29,424 scored forecasts). Persistence is the strongest model for 1–6 h, Exponential Smoothing is the best of the
panel's models and beats persistence for precipitation at 6–12 h, and Linear Regression over the whole history
is the weakest. Full tables and findings: [`damlagunendi-smartchart-panel/docs/ai-experiment.md`](damlagunendi-smartchart-panel/docs/ai-experiment.md).

### Bonus claims (group)

| Bonus | Points | Evidence |
|---|---|---|
| Datasource add | 5 | `ranakurt-smartweather-datasource` |
| Datasource ops | 5 | Query parameters, JSON → DataFrame, validation, past-only filter, cache, error handling |
| Datasource usage | 1 | Panel uses the data source (İstanbul Canlı dashboard) |
| Panel ops | 15 | Charts, options, tooltips, zoom, statistics cards, CSV export, responsive layout (toolbar, legend, axes and statistics adapt to the panel size) |
| AI | 10 | Client-side anomaly detection, forecasting (linear regression + exponential smoothing), risk analysis; **evaluated against naive and seasonal-naive baselines with a rolling-origin backtest** (shown live in the panel) and an experiment on 30 days of real Open-Meteo data for 3 cities ([`damlagunendi-smartchart-panel/docs/ai-experiment.md`](damlagunendi-smartchart-panel/docs/ai-experiment.md)) |
| Test | 1 | Data source: 45 unit + 16 E2E; panel: 380 unit/component + 35 E2E |
| GitHub | 1 | This public repository (CI green) |
| Documentation | 1 | This README |
| YouTube | 1 | Demo video above |
| Good code | 1–3 | TypeScript, typed DataFrame contract; chart split into small components and hooks (`damlagunendi-smartchart-panel/src/components/chart/`), pure logic in tested utils; CI on GitHub Actions |

Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).

---

# Data source plugin: SmartWeather (ranakurt-smartweather-datasource)

Grafana **data source plugin** that brings hourly weather data from the free [Open-Meteo API](https://open-meteo.com/) into Grafana.
It is one half of the group project **SmartWeather AI – Grafana Weather Analytics** (SEN0415 Advanced Web Programming, İstanbul Kültür University, Fall 2026).

| Group member | Student no | Part |
|---|---|---|
| Rana Neslihan Kurt | 2300006496 | Data source plugin (this repository / folder) |
| Damla Günendi | 2200004319 | Panel plugin: charts, statistics, AI forecast, anomaly detection, risk analysis, CSV export |

The plugin UI shows **"Developed by Rana Neslihan Kurt — SEN0415, Fall 2026"** on the configuration page and under every query.

## Technologies

TypeScript, React, Grafana plugin SDK (`@grafana/data`, `@grafana/ui`, `@grafana/runtime`), Node.js 22, Docker, Open-Meteo API, Jest, Playwright + `@grafana/plugin-e2e`, Git/GitHub.

## Install and run

Requirements: Docker, Node.js 22 (on Windows inside WSL2).

```bash
npm install
npm run build          # or: npm run dev (watch mode)
npm run server         # starts Grafana 13.2.4 with the plugin at http://localhost:3000
```

The Grafana version is set in `.env` (`GRAFANA_VERSION=13.2.4`). The data source **SmartWeather** and the dashboard **SmartWeather – Datasource Demo** are provisioned automatically.

## How it works

```
Query editor ──► DataSource.query() ──► Grafana data proxy (/api/datasources/proxy/uid/<uid>/openmeteo/...)
                       │                         └──► https://api.open-meteo.com/v1/forecast
                       ▼                         └──► https://archive-api.open-meteo.com/v1/archive (ranges older than 92 days)
         parse + validate + filter ──► DataFrame ──► any panel (e.g. Damla's SmartWeather panel)
```

* Requests go through **Grafana's data proxy** (routes in `src/plugin.json`), so there are no browser CORS problems.
* The dashboard time range decides `start_date` / `end_date`. **Only completed past hours are returned**; Open-Meteo's future forecast values are cut off so they never mix with the panel's AI training data.
* Responses are cached for 60 s and requests time out after 15 s.

### Configuration editor

| Field | Default |
|---|---|
| API Base URL | `https://api.open-meteo.com/v1` |
| Default city | Istanbul |
| Default latitude / longitude | 41.0082 / 28.9784 |
| Default history (days) | 7 |

**Save & test** calls the real API and shows *"Successfully connected to Open-Meteo API."* or a readable error.

### Query editor

* **City**: Istanbul, Ankara, Izmir, London, Paris, Berlin, New York, Custom Location (custom shows latitude/longitude inputs, validated to −90…90 / −180…180).
* **Metrics**: any combination of Temperature, Humidity, Wind speed, Precipitation.
* Changing a field re-runs the query; refresh, auto-refresh, time range changes and several queries (A, B, …) are supported.

## DataFrame contract

One frame per query, named `"<City> Weather"`, `refId` preserved:

| Field | Type | `config.unit` | Open-Meteo variable |
|---|---|---|---|
| Time | time (epoch ms, UTC, ascending) | – | `time` |
| Temperature | number | `celsius` | `temperature_2m` (°C) |
| Humidity | number | `percent` | `relative_humidity_2m` (%) |
| Wind speed | number | `velocitykmh` | `wind_speed_10m` (km/h) |
| Precipitation | number | `mm/h` | `precipitation` (mm in the preceding hour = mm/h) |

Rules: all fields have the same length, missing/NaN/Infinity values become `null`, zeros are kept, invalid timestamps are dropped, duplicate timestamps are merged, values are sorted by time. If Open-Meteo reports an unexpected unit, the frame carries a warning notice.

## Error handling

Network loss, timeout, HTTP 400 / 429 / 5xx, invalid JSON, empty responses, missing fields, invalid coordinates, future or unsupported time ranges (before 1940) all produce a readable message on the affected query; other queries still render.

## Tests

```bash
npm run test:ci     # Jest unit tests (src/__tests__)
npm run server      # in one terminal
npm run e2e         # Playwright E2E tests (tests/)
```

Unit tests cover URL building, query parameters, response parsing, JSON → DataFrame, timestamp conversion, units, missing/invalid data, empty responses, time range and future filtering, coordinate validation, multi-series, multi-query, caching and error handling.
E2E tests cover the config page, Save & test (success and failure), the query editor, city selection, custom coordinates, each metric alone, multi-metric, time range changes and API errors.

## Screenshots

![Save & test](docs/screenshots/save-test.png)

![Dashboard](docs/screenshots/dashboard.png)

![Query editor](docs/screenshots/query-editor.png)

## Known limitations

* Open-Meteo values are model/reanalysis data, not station measurements.
* The archive endpoint lags about 5 days behind today, so very old ranges that end near today may contain `null`s at the end.
* Free Open-Meteo usage is rate-limited (HTTP 429 is shown as a message).

## Bonus claims (data source side)

| Bonus | Evidence |
|---|---|
| Datasource add (5) | This plugin |
| Datasource ops (5) | Query parameters, JSON → time series conversion, validation, filtering, caching, error handling |
| Test (1) | Jest unit tests + Playwright E2E tests |
| GitHub (1) | Public repository |
| Documentation (1) | This README |

## Attribution

Weather data by [Open-Meteo.com](https://open-meteo.com/), licensed under CC BY 4.0.
