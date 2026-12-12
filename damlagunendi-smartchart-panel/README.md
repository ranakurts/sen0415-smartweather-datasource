# Smart Chart panel (damlagunendi-smartchart-panel)

Grafana **panel plugin** of the SEN0415 group project *SmartWeather AI*.
Developed by **Damla Günendi (2200004319)**; it visualizes the data of Rana Neslihan Kurt's
`ranakurt-smartweather-datasource` (Open-Meteo) but works with any time-series data source.

## Features

- Line, bar and area charts; one series or several (several series with different units are normalized to 0–100).
- Statistics per series: latest value, average, minimum, maximum, measurement and missing counts.
- Tooltip with units, click to pin, drag to zoom, reset zoom.
- Moving average, threshold line and highlighting of values above it.
- **AI (client-side, on the data Grafana passes to the panel):**
  - anomaly detection with a rolling z-score (configurable sensitivity),
  - forecasting with Linear Regression and Exponential Smoothing (automatic or manual model selection, error band),
  - **baseline comparison**: rolling-origin backtest against naive and seasonal-naive forecasts (see below),
  - environmental risk analysis from the latest and the predicted values.
- CSV export of measurements, forecasts and anomalies.
- Responsive layout: toolbar labels, legend, axes and statistics adapt to the panel size (see *Layout*).

## AI evaluation

Short-term weather is hard to beat with simple statistics, so the panel does not only report the error of its
own models but compares them with standard baselines:

| Model | What it predicts |
|---|---|
| Naive (persistence) | the next hours equal the last observed value |
| Seasonal naive (24 h) | the value at the same hour on the previous day |
| Linear Regression | trend line fitted on the history |
| Exponential Smoothing | smoothed level (α = 0.3) |

**Rolling-origin backtest** (`src/ai/backtest.ts`): forecast origins are placed every *h* hours in the past.
At each origin every model is trained only on data before it and forecasts the next *h* hours; all models are
scored on exactly the same targets with MAE and RMSE. **Skill** = 1 − MAE(model) / MAE(naive): positive means the
model beats persistence.

- **In the panel:** *Forecast insights → Baseline comparison* shows this table live for the selected data.
- **Experiment on real data:** `npm run experiment` downloads 30 days of hourly Open-Meteo history for
  Istanbul, Ankara and London, runs the backtest for 1, 3, 6 and 12 hour horizons and all four variables, and
  writes the tables to `docs/ai-experiment-results.md`. Results and findings: [`docs/ai-experiment.md`](docs/ai-experiment.md).

## Layout

| Panel width | Toolbar | Legend | Axes |
|---|---|---|---|
| ≥ 850 px | full labels and status text | one entry per series, SMA and forecast | full margins, 6 time ticks |
| 520–849 px | short labels (`Risk`, `Insights`, `Reset`, `CSV`) | full | smaller margins, 4 ticks |
| < 520 px | compact (`AI`, `⟲`, `⚠ n`), status text hidden | SMA / forecast merged into one entry | 2–4 ticks, smaller font |

Full names stay available as tooltip and accessible name. On short panels the statistics collapse to one line per
series so the chart keeps its space.

## Code structure

```
src/
  module.ts                     panel options
  components/
    SimplePanel.tsx             statistics + chart + author footer
    WeatherChart.tsx            composes the chart from the parts below
    chart/
      useChartAnalytics.ts      moving average, anomalies, forecasts, risk (memoized)
      useChartInteraction.ts    hover, pin, zoom state and pointer handlers
      ChartToolbar.tsx          responsive toolbar
      ChartAxes.tsx             axes and grid
      SeriesLayers.tsx          line / area / bar / moving average / threshold / points
      ChartMarkers.tsx          anomaly markers, crosshair, zoom selection
      ChartLegend.tsx           responsive legend
      SubView.tsx               risk / forecast full-panel views
    ForecastInsights.tsx, BaselineComparison.tsx, RiskAnalysis.tsx, ForecastOverlay.tsx, ChartTooltip.tsx
  ai/                           anomalyDetection, forecasting, backtest, movingAverage, riskAnalysis
  utils/                        dataProcessor, chartGeometry, chartLayout, chartZoom, chartInteraction, csvExport
```

## Run

```bash
npm install
npm run build          # or npm run dev
npm run test:ci        # unit and component tests (Jest)
npm run e2e            # end-to-end tests (Playwright, Grafana must be running)
npm run experiment     # AI experiment on real Open-Meteo data (needs internet)
```

To run it together with the data source, see the README at the repository root.

Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).
