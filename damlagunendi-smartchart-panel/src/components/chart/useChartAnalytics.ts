import { useMemo } from 'react';

import { ChartSeries } from '../../utils/dataProcessor';
import { SimpleOptions } from '../../types';
import { calculateMovingAverage } from '../../ai/movingAverage';
import { Anomaly, detectAnomalies } from '../../ai/anomalyDetection';
import { generateForecast } from '../../ai/forecasting';
import { analyzeEnvironmentalRisk, EnvironmentalMeasurement, RiskReport } from '../../ai/riskAnalysis';
import { ForecastSeries } from '../ForecastOverlay';

export interface SeriesAnomalies {
  id: string;
  name: string;
  seriesIndex: number;
  anomalies: Anomaly[];
}

export interface ChartAnalytics {
  movingAverageWindow: number;
  movingAverageSeries: ChartSeries[];
  anomalyEnabled: boolean;
  anomalySensitivity: number;
  anomalyResults: SeriesAnomalies[];
  totalAnomalies: number;
  forecastEnabled: boolean;
  forecasts: ForecastSeries[];
  riskEnabled: boolean;
  riskReport: RiskReport;
}

/** Unit used for a series in exports and risk analysis. */
export function getSeriesUnit(item: ChartSeries, series: ChartSeries[], options: SimpleOptions): string {
  if (item.unit && item.unit !== 'none') {
    return item.unit;
  }

  return series.length === 1 && options.measurementUnit && options.measurementUnit !== 'auto'
    ? options.measurementUnit
    : '';
}

/**
 * All AI / statistics computations of the chart, memoized on their inputs.
 * The chart component only renders the results.
 */
export function useChartAnalytics(series: ChartSeries[], options: SimpleOptions): ChartAnalytics {
  // MOVING AVERAGE

  const movingAverageWindow = Number.isFinite(options.movingAverageWindow)
    ? Math.max(2, Math.min(48, Math.floor(options.movingAverageWindow)))
    : 5;

  const movingAverageSeries = useMemo(
    () =>
      options.showMovingAverage
        ? series.map((item) => ({
            ...item,
            id: `${item.id}-ma`,
            name: `${item.name} — SMA`,
            points: calculateMovingAverage(item.points, movingAverageWindow),
          }))
        : [],
    [series, options.showMovingAverage, movingAverageWindow]
  );

  // AI ANOMALY DETECTION

  const anomalyEnabled = options.showAi && options.showAnomalies;

  const anomalySensitivity = Number.isFinite(options.anomalySensitivity)
    ? Math.max(1, Math.min(5, options.anomalySensitivity))
    : 2.5;

  const anomalyResults = useMemo(
    () =>
      anomalyEnabled
        ? series.map((item, index) => ({
            id: item.id,
            name: item.name,
            seriesIndex: index,
            anomalies: detectAnomalies(item.points, anomalySensitivity, 24),
          }))
        : [],
    [series, anomalyEnabled, anomalySensitivity]
  );

  const totalAnomalies = anomalyResults.reduce((sum, item) => sum + item.anomalies.length, 0);

  // AI FORECASTING

  const forecastEnabled = options.showAi && options.showForecast;

  const forecasts = useMemo(() => {
    if (!forecastEnabled) {
      return [];
    }

    const results: ForecastSeries[] = [];

    series.forEach((item, index) => {
      const result = generateForecast(
        item.points,
        options.forecastHours ?? 6,
        options.forecastModel ?? 'auto',
        item.unit
      );

      if (result) {
        results.push({ id: item.id, name: item.name, seriesIndex: index, result });
      }
    });

    return results;
  }, [series, forecastEnabled, options.forecastHours, options.forecastModel]);

  // ENVIRONMENTAL RISK ANALYSIS

  const riskEnabled = options.showRiskAnalysis;

  const riskReport = useMemo(() => {
    const measurements: EnvironmentalMeasurement[] = [];

    if (riskEnabled) {
      series.forEach((item, index) => {
        const latest = item.points.reduce<(typeof item.points)[number] | undefined>((best, point) => {
          if (point.value === null || !Number.isFinite(point.value) || !Number.isFinite(point.time)) {
            return best;
          }

          return !best || point.time >= best.time ? point : best;
        }, undefined);

        const forecast = forecasts.find((entry) => entry.seriesIndex === index);

        measurements.push({
          name: item.name,
          unit: getSeriesUnit(item, series, options),
          value: latest?.value ?? NaN,
          predictedValue: forecast?.result.predictedValue,
        });
      });
    }

    return analyzeEnvironmentalRisk(measurements);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, forecasts, riskEnabled, options.measurementUnit]);

  return {
    movingAverageWindow,
    movingAverageSeries,
    anomalyEnabled,
    anomalySensitivity,
    anomalyResults,
    totalAnomalies,
    forecastEnabled,
    forecasts,
    riskEnabled,
    riskReport,
  };
}
