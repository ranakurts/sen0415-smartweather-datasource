
import { PanelPlugin } from '@grafana/data';
import { SimpleOptions } from './types';
import { SimplePanel } from './components/SimplePanel';

export const plugin = new PanelPlugin<SimpleOptions>(
  SimplePanel
).setPanelOptions((builder) => {
  return builder

    // VISUALIZATION SETTINGS
    .addRadio({
      path: 'mode',
      name: 'Chart type',
      category: ['Visualization'],
      defaultValue: 'line',
      settings: {
        options: [
          { value: 'line', label: 'Line' },
          { value: 'bar', label: 'Bar' },
          { value: 'area', label: 'Area' },
        ],
      },
    })

    .addColorPicker({
      path: 'lineColor',
      name: 'Primary color',
      category: ['Visualization'],
      defaultValue: '#5794F2',
    })

    .addNumberInput({
      path: 'lineWidth',
      name: 'Line width',
      category: ['Visualization'],
      defaultValue: 2,
      settings: {
        min: 1,
        max: 6,
        step: 0.5,
      },
    })

    .addBooleanSwitch({
      path: 'showGrid',
      name: 'Show grid',
      category: ['Visualization'],
      defaultValue: true,
    })

    .addBooleanSwitch({
      path: 'showLegend',
      name: 'Show legend',
      category: ['Visualization'],
      defaultValue: true,
    })

    .addBooleanSwitch({
      path: 'showPoints',
      name: 'Show data points',
      category: ['Visualization'],
      defaultValue: false,
    })

    // THRESHOLD SETTINGS
    .addBooleanSwitch({
      path: 'showThreshold',
      name: 'Enable threshold',
      category: ['Threshold'],
      defaultValue: false,
    })

    .addNumberInput({
      path: 'threshold',
      name: 'Threshold value',
      category: ['Threshold'],
      defaultValue: 25,
      showIf: (options) => options.showThreshold,
    })

    // INTERACTION SETTINGS
    .addBooleanSwitch({
      path: 'showTooltip',
      name: 'Show tooltip',
      category: ['Interaction'],
      defaultValue: true,
    })

    .addBooleanSwitch({
      path: 'enableZoom',
      name: 'Enable zoom',
      category: ['Interaction'],
      defaultValue: true,
    })

    // STATISTICS SETTINGS
    .addBooleanSwitch({
      path: 'showStatistics',
      name: 'Show statistics',
      category: ['Statistics'],
      defaultValue: true,
    })

    .addBooleanSwitch({
      path: 'showMovingAverage',
      name: 'Show moving average',
      category: ['Statistics'],
      defaultValue: false,
    })

    .addNumberInput({
      path: 'movingAverageWindow',
      name: 'Moving average window',
      description: 'Number of measurements used in the calculation.',
      category: ['Statistics'],
      defaultValue: 5,
      settings: {
        min: 2,
        max: 48,
        step: 1,
      },
      showIf: (options) => options.showMovingAverage,
    })

    // AI INSIGHTS SETTINGS
    .addBooleanSwitch({
      path: 'showAi',
      name: 'Enable AI Insights',
      category: ['AI Insights'],
      defaultValue: true,
    })

    .addBooleanSwitch({
      path: 'showAnomalies',
      name: 'Detect anomalies',
      category: ['AI Insights'],
      defaultValue: true,
      showIf: (options) => options.showAi,
    })

    .addNumberInput({
      path: 'anomalySensitivity',
      name: 'Anomaly sensitivity',
      description: 'Z-score threshold for detecting unusual measurements.',
      category: ['AI Insights'],
      defaultValue: 2.5,
      settings: {
        min: 1,
        max: 5,
        step: 0.1,
      },
      showIf: (options) =>
        options.showAi && options.showAnomalies,
    })

    .addBooleanSwitch({
      path: 'showForecast',
      name: 'Show forecast',
      category: ['AI Insights'],
      defaultValue: true,
      showIf: (options) => options.showAi,
    })

    .addRadio({
      path: 'forecastHours',
      name: 'Forecast duration',
      category: ['AI Insights'],
      defaultValue: 6,
      settings: {
        options: [
          { value: 6, label: '6h' },
          { value: 12, label: '12h' },
          { value: 24, label: '24h' },
        ],
      },
      showIf: (options) =>
        options.showAi && options.showForecast,
    })

    .addSelect({
      path: 'forecastModel',
      name: 'Forecast model',
      category: ['AI Insights'],
      defaultValue: 'auto',
      settings: {
        options: [
          {
            value: 'auto',
            label: 'Automatic model selection',
          },
          {
            value: 'linear',
            label: 'Linear Regression',
          },
          {
            value: 'exponential',
            label: 'Exponential Smoothing',
          },
        ],
      },
      showIf: (options) =>
        options.showAi && options.showForecast,
    })

    // ENVIRONMENTAL RISK SETTINGS
    .addBooleanSwitch({
      path: 'showRiskAnalysis',
      name: 'Show environmental risk analysis',
      category: ['Risk Analysis'],
      defaultValue: true,
    })

    .addSelect({
      path: 'measurementUnit',
      name: 'Measurement unit',
      description:
        'Fallback unit for a single series when the data source does not provide one.',
      category: ['Risk Analysis'],
      defaultValue: 'auto',
      settings: {
        options: [
          {
            value: 'auto',
            label: 'Automatic (from data source)',
          },
          {
            value: 'celsius',
            label: 'Temperature - Celsius (°C)',
          },
          {
            value: 'fahrenheit',
            label: 'Temperature - Fahrenheit (°F)',
          },
          {
            value: 'kelvin',
            label: 'Temperature - Kelvin (K)',
          },
          {
            value: 'percent',
            label: 'Humidity (%)',
          },
          {
            value: 'percentunit',
            label: 'Humidity (0-1)',
          },
          {
            value: 'velocitykmh',
            label: 'Wind speed (km/h)',
          },
          {
            value: 'velocityms',
            label: 'Wind speed (m/s)',
          },
          {
            value: 'mph',
            label: 'Wind speed (mph)',
          },
          {
            value: 'mm/h',
            label: 'Precipitation (mm/h)',
          },
        ],
      },
      showIf: (options) => options.showRiskAnalysis,
    })

    .addTextInput({
      path: 'seriesUnitMapping',
      name: 'Series unit mapping',
      description:
        'Explicit fallback units by series or field name. Example: Temperature=celsius; Humidity=percent',
      category: ['Measurement Units'],
      defaultValue: '',
    })

    // EXPORT SETTINGS
    .addBooleanSwitch({
      path: 'enableCsvExport',
      name: 'Enable CSV export',
      category: ['Export'],
      defaultValue: true,
    });
});
