import React, { useId, useState } from 'react';
import { getDisplayProcessor, formattedValueToString } from '@grafana/data';
import { useTheme2 } from '@grafana/ui';

import { ChartSeries } from '../utils/dataProcessor';
import { SimpleOptions } from '../types';
import { exportAnomalies, exportForecasts, exportMeasurements } from '../utils/csvExport';
import { getHoverData } from '../utils/chartInteraction';
import { getChartLayout } from '../utils/chartLayout';
import { getBarWidth, getNormalizationRanges, getValueDomain, normalizeToRange } from '../utils/chartGeometry';
import {
  filterSeriesByRange,
  formatZoomRange,
  getFullTimeRange,
  getZoomPercentage,
  isValidZoomRange,
} from '../utils/chartZoom';

import { ChartTooltip } from './ChartTooltip';
import { ForecastInsights } from './ForecastInsights';
import { ForecastOverlay } from './ForecastOverlay';
import { RiskAnalysis } from './RiskAnalysis';
import { ChartAxes } from './chart/ChartAxes';
import { ChartLegend } from './chart/ChartLegend';
import { AnomalyMarkers, Crosshair, VisibleAnomaly, ZoomSelection } from './chart/ChartMarkers';
import { ChartToolbar, ExportCategory } from './chart/ChartToolbar';
import { SeriesLayers } from './chart/SeriesLayers';
import { SubView } from './chart/SubView';
import { SERIES_COLORS } from './chart/constants';
import { getSeriesUnit, useChartAnalytics } from './chart/useChartAnalytics';
import { createPointerHandlers, useChartInteractionState } from './chart/useChartInteraction';

interface Props {
  series: ChartSeries[];
  width: number;
  height: number;
  options: SimpleOptions;
}

const formatZScore = (score: number) => (Number.isFinite(score) ? score.toFixed(2) : score > 0 ? '+∞' : '-∞');

const formatTime = (time: number) =>
  new Date(time).toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

/**
 * Weather chart: composes the analytics hook, the interaction hook and the
 * presentational parts in ./chart (toolbar, axes, series layers, markers, legend).
 */
export const WeatherChart: React.FC<Props> = ({ series, width, height, options }) => {
  const theme = useTheme2();
  const clipId = useId();

  const [view, setView] = useState<'chart' | 'risk' | 'forecast'>('chart');

  const interaction = useChartInteractionState(options);
  const analytics = useChartAnalytics(series, options);

  const mixedUnits = new Set(series.map((item) => item.unit)).size > 1;
  const { anomalyEnabled, forecastEnabled, riskEnabled, forecasts } = analytics;
  const csvEnabled = options.enableCsvExport;

  // ZOOM

  const fullRange = getFullTimeRange(series);
  const { zoomRange } = interaction;

  const activeZoom =
    options.enableZoom &&
    zoomRange &&
    fullRange &&
    zoomRange.from >= fullRange.from &&
    zoomRange.to <= fullRange.to &&
    isValidZoomRange(series, zoomRange)
      ? zoomRange
      : null;

  const visibleSeries = filterSeriesByRange(series, activeZoom);
  const movingAverageSeries = filterSeriesByRange(analytics.movingAverageSeries, activeZoom);
  const currentRange = activeZoom ?? fullRange;

  // Forecast is displayed in the full-range view only.
  const visibleForecasts = activeZoom ? [] : forecasts;

  const visibleAnomalies: VisibleAnomaly[] = analytics.anomalyResults.flatMap((item) =>
    item.anomalies
      .filter((anomaly) => !activeZoom || (anomaly.time >= activeZoom.from && anomaly.time <= activeZoom.to))
      .map((anomaly) => ({
        ...anomaly,
        seriesId: item.id,
        seriesName: item.name,
        seriesIndex: item.seriesIndex,
      }))
  );

  // LAYOUT

  const hasToolbar = options.enableZoom || anomalyEnabled || forecastEnabled || riskEnabled || csvEnabled;
  const layout = getChartLayout(width, height, hasToolbar, options.showLegend);
  const { margin, chartWidth, chartHeight, svgHeight } = layout;

  const getColor = (index: number) =>
    index === 0
      ? theme.visualization.getColorByName(options.lineColor || SERIES_COLORS[0])
      : SERIES_COLORS[index % SERIES_COLORS.length];

  // CSV EXPORT

  const handleExport = (category: ExportCategory) => {
    const unitOf = (index: number) => {
      const source = series[index];
      return source ? getSeriesUnit(source, series, options) : '';
    };

    if (category === 'measurements') {
      exportMeasurements(series.map((item) => ({ ...item, unit: getSeriesUnit(item, series, options) })));
    }

    if (category === 'forecasts' && forecasts.length > 0) {
      exportForecasts(
        forecasts.map((item) => ({ name: item.name, unit: unitOf(item.seriesIndex), result: item.result }))
      );
    }

    if (category === 'anomalies' && anomalyEnabled) {
      exportAnomalies(
        analytics.anomalyResults.map((item) => ({
          name: item.name,
          unit: unitOf(item.seriesIndex),
          anomalies: item.anomalies,
        }))
      );
    }
  };

  const openView = (next: 'risk' | 'forecast') => {
    interaction.clearHover();
    setView(next);
  };

  // SUB VIEWS

  if (riskEnabled && view === 'risk') {
    return (
      <SubView width={width} height={height} title="Environmental assessment" onBack={() => setView('chart')}>
        <RiskAnalysis
          report={analytics.riskReport}
          forecastHours={forecastEnabled ? options.forecastHours ?? 6 : undefined}
        />
      </SubView>
    );
  }

  const validValues = visibleSeries
    .flatMap((item) => item.points)
    .map((point) => point.value)
    .filter((value): value is number => value !== null);

  if (!currentRange || !fullRange || !validValues.length) {
    return <div>No valid time series data available.</div>;
  }

  if (forecastEnabled && view === 'forecast') {
    return (
      <SubView width={width} height={height} title="Forecast model evaluation" onBack={() => setView('chart')}>
        <ForecastInsights forecasts={forecasts} series={series} requestedModel={options.forecastModel ?? 'auto'} />
      </SubView>
    );
  }

  if (width < 180 || svgHeight < 100) {
    return <div style={{ padding: 8, fontSize: 11 }}>Enlarge the panel to view the chart.</div>;
  }

  // SCALES

  const mode = options.mode ?? 'line';
  const lineWidth = Number.isFinite(options.lineWidth) ? Math.max(1, Math.min(6, options.lineWidth)) : 2;
  const thresholdEnabled = !mixedUnits && options.showThreshold && Number.isFinite(options.threshold);
  const threshold = thresholdEnabled ? options.threshold : null;

  const minTime = currentRange.from;
  const maxTime = visibleForecasts.reduce(
    (latest, item) => Math.max(latest, item.result.points[item.result.points.length - 1].time),
    currentRange.to
  );

  const normalizationRanges = getNormalizationRanges(series, forecasts);
  const domain = getValueDomain({
    values: validValues,
    movingAverage: movingAverageSeries,
    forecasts: visibleForecasts,
    mode,
    threshold,
    mixedUnits,
  });

  const scaleX = (time: number) => margin.left + ((time - minTime) / (maxTime - minTime)) * chartWidth;

  const scaleY = (value: number, seriesIndex?: number) => {
    const chartValue =
      mixedUnits && seriesIndex !== undefined ? normalizeToRange(value, normalizationRanges[seriesIndex]) : value;

    return margin.top + chartHeight - ((chartValue - domain.min) / (domain.max - domain.min)) * chartHeight;
  };

  const display = getDisplayProcessor({ field: series[0].field, theme });
  const formatValue = (value: number) =>
    mixedUnits ? value.toFixed(0) : formattedValueToString(display(value));

  const barWidth = getBarWidth(
    visibleSeries.flatMap((item) => item.points),
    minTime,
    maxTime,
    chartWidth,
    series.length
  );

  const getPointX = (time: number, seriesIndex: number) =>
    mode === 'bar'
      ? scaleX(time) - (series.length * barWidth) / 2 + seriesIndex * barWidth + barWidth / 2
      : scaleX(time);

  // TOOLTIP

  const { hoverTime, pinnedTime, drag } = interaction;
  const activeTime = pinnedTime ?? hoverTime;

  const hoverData =
    options.showTooltip && !drag && activeTime !== null && activeTime >= minTime && activeTime <= currentRange.to
      ? getHoverData(visibleSeries, activeTime)
      : null;

  const activeX = hoverData ? scaleX(hoverData.time) : 0;
  const selectedAnomalies = hoverData ? visibleAnomalies.filter((item) => item.time === hoverData.time) : [];

  const pointer = createPointerHandlers({
    state: interaction,
    options,
    series,
    visibleSeries,
    width,
    svgHeight,
    margin,
    chartWidth,
    chartHeight,
    minTime,
    maxTime,
    currentRange,
  });

  // TOOLBAR TEXT

  const zoomPercentage = getZoomPercentage(fullRange, currentRange);
  const criticalCount = visibleAnomalies.filter((item) => item.severity === 'critical').length;

  const anomalyTitle =
    selectedAnomalies.length > 0
      ? selectedAnomalies
          .map(
            (item) =>
              `${item.seriesName}: ${item.severity.toUpperCase()} | ` +
              `Z-score: ${formatZScore(item.zScore)} | Expected: ${item.expectedValue.toFixed(2)}`
          )
          .join('\n')
      : `Sensitivity: ${analytics.anomalySensitivity} | Critical deviations: ${criticalCount}`;

  const anomalyLabel =
    selectedAnomalies.length > 0
      ? `AI: ${selectedAnomalies[0].severity} · Z: ${formatZScore(selectedAnomalies[0].zScore)}`
      : `AI Anomalies: ${visibleAnomalies.length}/${analytics.totalAnomalies}`;

  return (
    <div style={{ width, height, position: 'relative' }}>
      {hasToolbar && (
        <ChartToolbar
          tier={layout.tier}
          height={layout.toolbarHeight}
          mixedUnits={mixedUnits}
          zoomEnabled={options.enableZoom}
          zoomActive={!!activeZoom}
          zoomLabel={
            activeZoom
              ? `Zoom: ${zoomPercentage.toFixed(1)}%`
              : options.showTooltip
                ? 'Drag to zoom | Click to pin'
                : 'Drag to zoom'
          }
          zoomTitle={formatZoomRange(currentRange)}
          onResetZoom={interaction.resetZoom}
          anomalyEnabled={anomalyEnabled}
          anomalyLabel={anomalyLabel}
          anomalyShortLabel={`⚠ ${visibleAnomalies.length}`}
          anomalyTitle={anomalyTitle}
          anomalyHighlighted={visibleAnomalies.length > 0}
          forecastEnabled={forecastEnabled}
          forecastLabel={
            activeZoom
              ? 'Reset zoom to view forecast'
              : forecasts.length > 0
                ? `${forecasts[0].result.forecastHours}h Forecast`
                : 'Insufficient forecast data'
          }
          forecastTitle={forecasts
            .map((item) => `${item.name}: ${item.result.modelLabel} | MAE: ${item.result.metrics.mae.toFixed(2)}`)
            .join(' | ')}
          onOpenForecastInsights={() => openView('forecast')}
          riskEnabled={riskEnabled}
          onOpenRisk={() => openView('risk')}
          csvEnabled={csvEnabled}
          canExportMeasurements={series.length > 0}
          canExportForecasts={forecasts.length > 0}
          canExportAnomalies={anomalyEnabled}
          onExport={handleExport}
        />
      )}

      <svg
        data-testid="weather-chart"
        width={width}
        height={svgHeight}
        {...pointer}
        style={{
          display: 'block',
          cursor: options.showTooltip || options.enableZoom ? 'crosshair' : 'default',
          touchAction: 'none',
          userSelect: 'none',
        }}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={margin.left} y={margin.top} width={chartWidth} height={chartHeight} />
          </clipPath>
        </defs>

        <ChartAxes
          width={width}
          margin={margin}
          chartHeight={chartHeight}
          minTime={minTime}
          maxTime={maxTime}
          minValue={domain.min}
          maxValue={domain.max}
          xTicks={layout.xTicks}
          yTicks={layout.yTicks}
          fontSize={layout.axisFontSize}
          showGrid={options.showGrid}
          scaleX={scaleX}
          scaleY={scaleY}
          formatValue={formatValue}
          formatTime={formatTime}
        />

        <g clipPath={`url(#${clipId})`}>
          <SeriesLayers
            mode={mode}
            series={visibleSeries}
            movingAverageSeries={options.showMovingAverage ? movingAverageSeries : []}
            lineWidth={lineWidth}
            showPoints={options.showPoints}
            barWidth={barWidth}
            baseline={scaleY(0)}
            threshold={threshold}
            thresholdLabel={threshold !== null ? `Threshold: ${formatValue(threshold)}` : ''}
            thresholdX1={margin.left}
            thresholdX2={width - margin.right}
            chartTop={margin.top}
            scaleX={scaleX}
            scaleY={scaleY}
            getPointX={getPointX}
            getColor={getColor}
          />

          {anomalyEnabled && (
            <AnomalyMarkers anomalies={visibleAnomalies} getPointX={getPointX} scaleY={scaleY} />
          )}

          {visibleForecasts.length > 0 && (
            <ForecastOverlay
              forecasts={visibleForecasts}
              scaleX={scaleX}
              scaleY={scaleY}
              chartTop={margin.top}
              chartHeight={chartHeight}
              showUncertainty
            />
          )}

          {drag && options.enableZoom && <ZoomSelection drag={drag} top={margin.top} height={chartHeight} />}

          {hoverData && (
            <Crosshair
              hoverData={hoverData}
              x={activeX}
              top={margin.top}
              height={chartHeight}
              selectedAnomalies={selectedAnomalies}
              getPointX={getPointX}
              scaleY={scaleY}
              getColor={getColor}
            />
          )}
        </g>

        {/* INTERACTION SURFACE */}

        <rect
          data-testid="weather-interaction"
          x={margin.left}
          y={margin.top}
          width={chartWidth}
          height={chartHeight}
          fill="transparent"
          pointerEvents="all"
        />
      </svg>

      {hoverData && (
        <ChartTooltip
          hoverData={hoverData}
          series={visibleSeries}
          x={activeX}
          y={interaction.mouseY + layout.toolbarHeight}
          width={width}
          height={height - layout.legendHeight}
          pinned={pinnedTime !== null}
          getColor={getColor}
        />
      )}

      {options.showLegend && (
        <ChartLegend
          tier={layout.tier}
          height={layout.legendHeight}
          series={series}
          movingAverageSeries={options.showMovingAverage ? movingAverageSeries : []}
          movingAverageWindow={analytics.movingAverageWindow}
          forecasts={visibleForecasts}
          anomalyCount={anomalyEnabled ? visibleAnomalies.length : null}
          getColor={getColor}
        />
      )}
    </div>
  );
};
