
import React, {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  getDisplayProcessor,
  formattedValueToString,
} from '@grafana/data';

import { useTheme2 } from '@grafana/ui';
import { ChartSeries } from '../utils/dataProcessor';
import { SimpleOptions } from '../types';
import { ChartTooltip } from './ChartTooltip';
import { ForecastInsights } from './ForecastInsights';
import { RiskAnalysis } from './RiskAnalysis';
import { exportMeasurements, exportForecasts, exportAnomalies } from '../utils/csvExport';
import {
  analyzeEnvironmentalRisk,
  EnvironmentalMeasurement,
} from '../ai/riskAnalysis';
import { generateForecast } from '../ai/forecasting';
import {
  ForecastOverlay,
  ForecastSeries,
  getForecastColor,
} from './ForecastOverlay';

import { calculateMovingAverage } from '../ai/movingAverage';

import {
  detectAnomalies,
  Anomaly,
} from '../ai/anomalyDetection';

import {
  getHoverData,
  mousePositionToTime,
} from '../utils/chartInteraction';

import {
  ZoomRange,
  DragSelection,
  clamp,
  getFullTimeRange,
  createZoomRange,
  filterSeriesByRange,
  isValidZoomRange,
  getZoomPercentage,
  formatZoomRange,
} from '../utils/chartZoom';

interface Props {
  series: ChartSeries[];
  width: number;
  height: number;
  options: SimpleOptions;
}

const COLORS = [
  '#5794F2',
  '#73BF69',
  '#FF9830',
  '#B877D9',
  '#F2495C',
  '#56D2CF',
  '#FADE2A',
];

const ANOMALY_COLORS = {
  moderate: '#FFB357',
  high: '#F2495C',
  critical: '#E02F44',
};

export const WeatherChart: React.FC<Props> = ({
  series,
  width,
  height,
  options,
}) => {
  const theme = useTheme2();
  const clipId = useId();

  const mixedUnits =
    new Set(series.map((item) => item.unit)).size > 1;

  const [exportCategory, setExportCategory] =
    useState('');

  const [showRiskView, setShowRiskView] =
    useState(false);

  const [showForecastInsights, setShowForecastInsights] =
    useState(false);

  const [hoverTime, setHoverTime] =
    useState<number | null>(null);

  const [pinnedTime, setPinnedTime] =
    useState<number | null>(null);

  const [mouseY, setMouseY] = useState(20);

  const [zoomRange, setZoomRange] =
    useState<ZoomRange | null>(null);

  const [drag, setDrag] =
    useState<DragSelection | null>(null);

  const dragRef =
    useRef<DragSelection | null>(null);

  const fullRange = getFullTimeRange(series);

  const activeZoom =
    options.enableZoom &&
    zoomRange &&
    fullRange &&
    zoomRange.from >= fullRange.from &&
    zoomRange.to <= fullRange.to &&
    isValidZoomRange(series, zoomRange)
      ? zoomRange
      : null;

  const [previousZoomEnabled, setPreviousZoomEnabled] =
    useState(options.enableZoom);

  const [previousTooltipEnabled, setPreviousTooltipEnabled] =
    useState(options.showTooltip);

  if (previousZoomEnabled !== options.enableZoom) {
    setPreviousZoomEnabled(options.enableZoom);

    if (!options.enableZoom) {
      setZoomRange(null);
      setDrag(null);
    }
  }

  if (previousTooltipEnabled !== options.showTooltip) {
    setPreviousTooltipEnabled(options.showTooltip);

    if (!options.showTooltip) {
      setHoverTime(null);
      setPinnedTime(null);
    }
  }

  useEffect(() => {
    if (!options.enableZoom) {
      dragRef.current = null;
    }
  }, [options.enableZoom]);

  const visibleSeries = filterSeriesByRange(
    series,
    activeZoom
  );

  const currentRange = activeZoom ?? fullRange;

  // MOVING AVERAGE

  const movingAverageWindow = Number.isFinite(
    options.movingAverageWindow
  )
    ? Math.max(
        2,
        Math.min(
          48,
          Math.floor(options.movingAverageWindow)
        )
      )
    : 5;

  const allMovingAverageSeries = useMemo(
    () =>
      options.showMovingAverage
        ? series.map((item) => ({
            ...item,
            id: `${item.id}-ma`,
            name: `${item.name} — SMA`,
            points: calculateMovingAverage(
              item.points,
              movingAverageWindow
            ),
          }))
        : [],
    [
      series,
      options.showMovingAverage,
      movingAverageWindow,
    ]
  );

  const movingAverageSeries = filterSeriesByRange(
    allMovingAverageSeries,
    activeZoom
  );

  // AI ANOMALY DETECTION

  const anomalyEnabled =
    options.showAi && options.showAnomalies;

  const anomalySensitivity = Number.isFinite(
    options.anomalySensitivity
  )
    ? Math.max(
        1,
        Math.min(5, options.anomalySensitivity)
      )
    : 2.5;

  const anomalyResults = useMemo(
    () =>
      anomalyEnabled
        ? series.map((item, index) => ({
            id: item.id,
            name: item.name,
            seriesIndex: index,
            anomalies: detectAnomalies(
              item.points,
              anomalySensitivity,
              24
            ),
          }))
        : [],
    [
      series,
      anomalyEnabled,
      anomalySensitivity,
    ]
  );

  const totalAnomalies = anomalyResults.reduce(
    (sum, item) => sum + item.anomalies.length,
    0
  );

  const visibleAnomalies = anomalyResults.flatMap(
    (item) =>
      item.anomalies
        .filter(
          (anomaly) =>
            !activeZoom ||
            (
              anomaly.time >= activeZoom.from &&
              anomaly.time <= activeZoom.to
            )
        )
        .map((anomaly) => ({
          ...anomaly,
          seriesId: item.id,
          seriesName: item.name,
          seriesIndex: item.seriesIndex,
        }))
  );

  const criticalCount = visibleAnomalies.filter(
    (item) => item.severity === 'critical'
  ).length;

  const formatZScore = (score: number) =>
    Number.isFinite(score)
      ? score.toFixed(2)
      : score > 0
        ? '+∞'
        : '-∞';

  const getAnomalyDescription = (
    anomaly: Anomaly
  ) =>
    `${anomaly.severity.toUpperCase()} | ` +
    `Z-score: ${formatZScore(anomaly.zScore)} | ` +
    `Expected: ${anomaly.expectedValue.toFixed(2)}`;

  // AI FORECASTING

  const forecastEnabled =
    options.showAi && options.showForecast;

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
        results.push({
          id: item.id,
          name: item.name,
          seriesIndex: index,
          result,
        });
      }
    });

    return results;
  }, [
    series,
    forecastEnabled,
    options.forecastHours,
    options.forecastModel,
  ]);

  // Forecast is displayed in the full-range view.
  const visibleForecasts = activeZoom
    ? []
    : forecasts;

  // ENVIRONMENTAL RISK ANALYSIS

  const riskEnabled = options.showRiskAnalysis;

  const riskReport = useMemo(() => {
    const measurements: EnvironmentalMeasurement[] = [];

    if (riskEnabled) {
      series.forEach((item, index) => {
        const latest = item.points.reduce<
          (typeof item.points)[number] | undefined
        >((best, point) => {
          if (
            point.value === null ||
            !Number.isFinite(point.value) ||
            !Number.isFinite(point.time)
          ) {
            return best;
          }

          return !best || point.time >= best.time
            ? point
            : best;
        }, undefined);

        const forecast = forecasts.find(
          (entry) => entry.seriesIndex === index
        );

        measurements.push({
          name: item.name,
          unit:
            item.unit && item.unit !== 'none'
              ? item.unit
              : series.length === 1 &&
                  options.measurementUnit &&
                  options.measurementUnit !== 'auto'
                ? options.measurementUnit
                : '',
          value: latest?.value ?? NaN,
          predictedValue:
            forecast?.result.predictedValue,
        });
      });
    }

    return analyzeEnvironmentalRisk(measurements);
  }, [
    series,
    forecasts,
    riskEnabled,
    options.measurementUnit,
  ]);

  // CSV EXPORT

  const csvEnabled = options.enableCsvExport;

  const getExportUnit = (item: ChartSeries) => {
    if (item.unit && item.unit !== 'none') {
      return item.unit;
    }

    if (
      series.length === 1 &&
      options.measurementUnit &&
      options.measurementUnit !== 'auto'
    ) {
      return options.measurementUnit;
    }

    return '';
  };

  const handleCsvExport = (category: string) => {
    setExportCategory('');

    if (category === 'measurements') {
      exportMeasurements(
        series.map((item) => ({
          ...item,
          unit: getExportUnit(item),
        }))
      );
    }

    if (
      category === 'forecasts' &&
      forecasts.length > 0
    ) {
      exportForecasts(
        forecasts.map((item) => {
          const source = series[item.seriesIndex];

          return {
            name: item.name,
            unit: source
              ? getExportUnit(source)
              : '',
            result: item.result,
          };
        })
      );
    }

    if (
      category === 'anomalies' &&
      anomalyEnabled
    ) {
      exportAnomalies(
        anomalyResults.map((item) => {
          const source = series[item.seriesIndex];

          return {
            name: item.name,
            unit: source
              ? getExportUnit(source)
              : '',
            anomalies: item.anomalies,
          };
        })
      );
    }
  };

  // VISUALIZATION SETTINGS

  const mode = options.mode ?? 'line';

  const lineWidth = Number.isFinite(options.lineWidth)
    ? Math.max(1, Math.min(6, options.lineWidth))
    : 2;

  const thresholdEnabled =
    !mixedUnits &&
    options.showThreshold &&
    Number.isFinite(options.threshold);

  const getColor = (index: number) =>
    index === 0
      ? theme.visualization.getColorByName(
          options.lineColor || COLORS[0]
        )
      : COLORS[index % COLORS.length];

  const legendHeight =
    options.showLegend ? 30 : 0;

  const baseToolbarHeight =
    options.enableZoom || anomalyEnabled || forecastEnabled || riskEnabled || csvEnabled
      ? 30
      : 0;

  const compactToolbar = width < 850;

  const toolbarHeight =
    baseToolbarHeight > 0 && compactToolbar
      ? baseToolbarHeight + 12
      : baseToolbarHeight;

  const svgHeight = Math.max(
    0,
    height - legendHeight - toolbarHeight
  );

  const margin = {
    top: 15,
    right: 24,
    bottom: 36,
    left: 65,
  };

  const chartWidth = Math.max(
    1,
    width - margin.left - margin.right
  );

  const chartHeight = Math.max(
    1,
    svgHeight - margin.top - margin.bottom
  );

  const allPoints = visibleSeries.flatMap(
    (item) => item.points
  );

  const validValues = allPoints
    .map((point) => point.value)
    .filter(
      (value): value is number => value !== null
    );

  if (riskEnabled && showRiskView) {
    return (
      <div
        style={{
          width,
          height,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '4px 8px',
            gap: 8,
            flexShrink: 0,
          }}
        >
          <span
            style={{
              fontSize: 11,
              color: theme.colors.text.secondary,
            }}
          >
            Environmental assessment
          </span>

          <button
            type="button"
            onClick={() => setShowRiskView(false)}
            style={{
              border: `1px solid ${theme.colors.border.medium}`,
              background: theme.colors.background.secondary,
              color: theme.colors.text.primary,
              padding: '5px 12px',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 11,
            }}
          >
            Back to chart
          </button>
        </div>

        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
          }}
        >
          <RiskAnalysis
            report={riskReport}
            forecastHours={
              forecastEnabled
                ? options.forecastHours ?? 6
                : undefined
            }
          />
        </div>
      </div>
    );
  }

  if (
    !currentRange ||
    !fullRange ||
    !validValues.length
  ) {
    return (
      <div>
        No valid time series data available.
      </div>
    );
  }

  if (width < 180 || svgHeight < 100) {
    return (
      <div>
        Enlarge the panel to view the chart.
      </div>
    );
  }

  const minTime = currentRange.from;
  const maxTime = visibleForecasts.reduce(
    (latestTime, item) => {
      const points = item.result.points;

      return Math.max(
        latestTime,
        points[points.length - 1].time
      );
    },
    currentRange.to
  );

  const normalizationRanges = series.map((item, index) => {
    let min = Infinity;
    let max = -Infinity;

    const include = (value: number | null) => {
      if (value !== null && Number.isFinite(value)) {
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
    };

    item.points.forEach((point) => include(point.value));

    const prediction = forecasts.find(
      (entry) => entry.seriesIndex === index
    );

    prediction?.result.points.forEach((point) => {
      include(point.value);
      include(point.lower);
      include(point.upper);
    });

    return { min, max };
  });

  const normalizeValue = (
    value: number,
    seriesIndex: number
  ): number => {
    const range = normalizationRanges[seriesIndex];

    if (
      !range ||
      !Number.isFinite(range.min) ||
      !Number.isFinite(range.max) ||
      range.min === range.max
    ) {
      return 50;
    }

    return (
      (value - range.min) /
      (range.max - range.min)
    ) * 100;
  };

  let minValue = Infinity;
  let maxValue = -Infinity;

  for (const value of validValues) {
    minValue = Math.min(minValue, value);
    maxValue = Math.max(maxValue, value);
  }

  for (const item of movingAverageSeries) {
    for (const point of item.points) {
      if (point.value !== null) {
        minValue = Math.min(minValue, point.value);
        maxValue = Math.max(maxValue, point.value);
      }
    }
  }

  // Include predictions and error bands in Y-axis limits.

  for (const item of visibleForecasts) {
    for (const point of item.result.points) {
      minValue = Math.min(minValue, point.lower);
      maxValue = Math.max(maxValue, point.upper);
    }
  }

  if (mode === 'bar' || mode === 'area') {
    minValue = Math.min(0, minValue);
    maxValue = Math.max(0, maxValue);
  }

  if (thresholdEnabled) {
    minValue = Math.min(
      minValue,
      options.threshold
    );

    maxValue = Math.max(
      maxValue,
      options.threshold
    );
  }

  const padding =
    (maxValue - minValue) * 0.1 ||
    Math.abs(maxValue) * 0.1 ||
    1;

  if (mixedUnits) {
    minValue = 0;
    maxValue = 100;
  } else {
    minValue -= padding;
    maxValue += padding;
  }

  const scaleX = (time: number) =>
    margin.left +
    (
      (time - minTime) /
      (maxTime - minTime)
    ) * chartWidth;

  const scaleY = (
    value: number,
    seriesIndex?: number
  ): number => {
    const chartValue =
      mixedUnits && seriesIndex !== undefined
        ? normalizeValue(value, seriesIndex)
        : value;

    return (
      margin.top +
      chartHeight -
      (
        (chartValue - minValue) /
        (maxValue - minValue)
      ) * chartHeight
    );
  };

  const baseline = scaleY(0);

  const yTicks = svgHeight < 220 ? 3 : 5;

  const xTicks =
    width < 400 ? 2 : width < 650 ? 4 : 6;

  const display = getDisplayProcessor({
    field: series[0].field,
    theme,
  });

  const formatValue = (value: number) =>
    mixedUnits
      ? value.toFixed(0)
      : formattedValueToString(display(value));

  const formatTime = (time: number) =>
    new Date(time).toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

  // LINE CHART

  const createLinePath = (item: ChartSeries, seriesIndex: number) => {
    let path = '';
    let drawing = false;

    for (const point of item.points) {
      if (point.value === null) {
        drawing = false;
        continue;
      }

      const x = scaleX(point.time);
      const y = scaleY(point.value, seriesIndex);

      path += `${drawing ? 'L' : 'M'} ${x} ${y} `;
      drawing = true;
    }

    return path;
  };

  // AREA CHART

  const createAreaPath = (item: ChartSeries, seriesIndex: number) => {
    let path = '';
    let startX = 0;
    let lastX = 0;
    let drawing = false;

    for (const point of item.points) {
      if (point.value === null) {
        if (drawing) {
          path += `L ${lastX} ${baseline} `;
          path += `L ${startX} ${baseline} Z `;
          drawing = false;
        }

        continue;
      }

      const x = scaleX(point.time);
      const y = scaleY(point.value, seriesIndex);

      if (!drawing) {
        startX = x;
        path += `M ${x} ${baseline} L ${x} ${y} `;
        drawing = true;
      } else {
        path += `L ${x} ${y} `;
      }

      lastX = x;
    }

    if (drawing) {
      path += `L ${lastX} ${baseline} `;
      path += `L ${startX} ${baseline} Z`;
    }

    return path;
  };

  // BAR CHART

  const uniqueTimes = Array.from(
    new Set(allPoints.map((point) => point.time))
  ).sort((a, b) => a - b);

  let minimumGap = maxTime - minTime;

  for (let i = 1; i < uniqueTimes.length; i++) {
    minimumGap = Math.min(
      minimumGap,
      uniqueTimes[i] - uniqueTimes[i - 1]
    );
  }

  const barWidth = Math.min(
    35,
    (
      minimumGap /
      (maxTime - minTime)
    ) * chartWidth * 0.8 / series.length
  );

  const getPointX = (
    time: number,
    seriesIndex: number
  ) =>
    mode === 'bar'
      ? scaleX(time) -
        (series.length * barWidth) / 2 +
        seriesIndex * barWidth +
        barWidth / 2
      : scaleX(time);

  const exceedsThreshold = (value: number) =>
    thresholdEnabled &&
    value > options.threshold;

  // TOOLTIP

  const activeTime = pinnedTime ?? hoverTime;

  const hoverData =
    options.showTooltip &&
    !drag &&
    activeTime !== null &&
    activeTime >= minTime &&
    activeTime <= currentRange.to
      ? getHoverData(visibleSeries, activeTime)
      : null;

  const activeX = hoverData
    ? scaleX(hoverData.time)
    : 0;

  const selectedAnomalies = hoverData
    ? visibleAnomalies.filter(
        (item) => item.time === hoverData.time
      )
    : [];

  const getMousePosition = (
    event: React.PointerEvent<SVGSVGElement>
  ) => {
    const rect =
      event.currentTarget.getBoundingClientRect();

    return {
      x:
        (event.clientX - rect.left) *
        (width / Math.max(1, rect.width)),
      y:
        (event.clientY - rect.top) *
        (svgHeight / Math.max(1, rect.height)),
    };
  };

  const isInsideChart = (
    x: number,
    y: number
  ) =>
    x >= margin.left &&
    x <= margin.left + chartWidth &&
    y >= margin.top &&
    y <= margin.top + chartHeight;

  // POINTER MOVEMENT

  const handlePointerMove = (
    event: React.PointerEvent<SVGSVGElement>
  ) => {
    const { x, y } = getMousePosition(event);

    if (dragRef.current) {
      const selection = {
        ...dragRef.current,
        currentX: clamp(
          x,
          margin.left,
          margin.left + chartWidth
        ),
      };

      dragRef.current = selection;
      setDrag(selection);
      return;
    }

    if (
      !options.showTooltip ||
      pinnedTime !== null
    ) {
      return;
    }

    if (!isInsideChart(x, y)) {
      setHoverTime(null);
      return;
    }

    setHoverTime(
      mousePositionToTime(
        x,
        margin.left,
        chartWidth,
        minTime,
        maxTime
      )
    );

    setMouseY(y);
  };

  // BEGIN ZOOM

  const handlePointerDown = (
    event: React.PointerEvent<SVGSVGElement>
  ) => {
    if (
      event.button !== 0 ||
      !event.isPrimary
    ) {
      return;
    }

    if (
      !options.enableZoom &&
      !options.showTooltip
    ) {
      return;
    }

    const { x, y } = getMousePosition(event);

    if (!isInsideChart(x, y)) {
      return;
    }

    const selection = {
      startX: x,
      currentX: x,
    };

    dragRef.current = selection;
    setDrag(selection);

    event.currentTarget.setPointerCapture(
      event.pointerId
    );
  };

  // COMPLETE ZOOM OR PIN

  const handlePointerUp = (
    event: React.PointerEvent<SVGSVGElement>
  ) => {
    const selection = dragRef.current;

    dragRef.current = null;
    setDrag(null);

    if (
      event.currentTarget.hasPointerCapture(
        event.pointerId
      )
    ) {
      event.currentTarget.releasePointerCapture(
        event.pointerId
      );
    }

    if (!selection) {
      return;
    }

    const { x, y } = getMousePosition(event);

    const distance = Math.abs(
      x - selection.startX
    );

    if (distance >= 8) {
      if (options.enableZoom) {
        const selectedRange = createZoomRange(
          selection.startX,
          x,
          margin.left,
          chartWidth,
          { from: minTime, to: maxTime }
        );

        const nextRange = selectedRange
          ? {
              from: Math.max(
                selectedRange.from,
                currentRange.from
              ),
              to: Math.min(
                selectedRange.to,
                currentRange.to
              ),
            }
          : null;

        if (
          nextRange &&
          isValidZoomRange(series, nextRange)
        ) {
          setZoomRange(nextRange);
          setPinnedTime(null);
          setHoverTime(null);
        }
      }

      return;
    }

    if (
      !options.showTooltip ||
      !isInsideChart(x, y)
    ) {
      return;
    }

    if (pinnedTime !== null) {
      setPinnedTime(null);
      setHoverTime(null);
      return;
    }

    const time = mousePositionToTime(
      x,
      margin.left,
      chartWidth,
      minTime,
      maxTime
    );

    const selected = getHoverData(
      visibleSeries,
      time
    );

    if (selected && time <= currentRange.to) {
      setPinnedTime(selected.time);
      setMouseY(y);
    }
  };

  const cancelSelection = () => {
    dragRef.current = null;
    setDrag(null);
  };

  const resetZoom = () => {
    setZoomRange(null);
    setPinnedTime(null);
    setHoverTime(null);
    cancelSelection();
  };

  const zoomPercentage = getZoomPercentage(
    fullRange,
    currentRange
  );

  if (forecastEnabled && showForecastInsights) {
    return (
      <div
        style={{
          width,
          height,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '4px 8px',
            gap: 8,
            flexShrink: 0,
          }}
        >
          <span
            style={{
              fontSize: 11,
              color: theme.colors.text.secondary,
            }}
          >
            Forecast model evaluation
          </span>

          <button
            type="button"
            onClick={() => setShowForecastInsights(false)}
            style={{
              border: `1px solid ${theme.colors.border.medium}`,
              background: theme.colors.background.secondary,
              color: theme.colors.text.primary,
              padding: '5px 12px',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 11,
            }}
          >
            Back to chart
          </button>
        </div>

        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
          }}
        >
          <ForecastInsights
            forecasts={forecasts}
            series={series}
            requestedModel={options.forecastModel ?? 'auto'}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        width,
        height,
        position: 'relative',
      }}
    >
      {/* TOOLBAR */}

      {toolbarHeight > 0 && (
        <div
          style={{
            height: toolbarHeight,
            display: 'flex',
            alignItems: 'center',
            gap: compactToolbar ? 5 : 8,
            padding: '0 8px',
            boxSizing: 'border-box',
            fontSize: 10,
            color: theme.colors.text.secondary,
            overflowX: 'auto',
            overflowY: 'hidden',
            scrollbarWidth: 'thin',
            justifyContent: compactToolbar
              ? 'flex-start'
              : 'space-between',
          }}
        >
          {mixedUnits && (
            <span
              title="Each series uses its own historical and forecast range. Original values are preserved."
              style={{
                color: '#56D2CF',
                fontWeight: 600,
                flexShrink: 0,
                whiteSpace: 'nowrap',
              }}
            >
              Normalized (0–100)
            </span>
          )}

          {options.enableZoom && (
            <span
              title={formatZoomRange(currentRange)}
              style={{
                flexShrink: compactToolbar ? 0 : 1,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {activeZoom
                ? `Zoom: ${zoomPercentage.toFixed(1)}%`
                : options.showTooltip
                  ? 'Drag to zoom | Click to pin'
                  : 'Drag to zoom'}
            </span>
          )}

          {anomalyEnabled && (
            <div
              title={
                selectedAnomalies.length > 0
                  ? selectedAnomalies
                      .map(
                        (item) =>
                          `${item.seriesName}: ` +
                          getAnomalyDescription(item)
                      )
                      .join('\n')
                  : `Sensitivity: ${anomalySensitivity} | ` +
                    `Critical deviations: ${criticalCount}`
              }
              style={{
                color:
                  visibleAnomalies.length > 0
                    ? '#F2495C'
                    : theme.colors.text.secondary,
                fontWeight: 600,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                flex: compactToolbar ? '0 0 auto' : 1,
                textAlign: 'center',
              }}
            >
              {selectedAnomalies.length > 0
                ? `AI: ${selectedAnomalies[0].severity} · Z: ${formatZScore(
                    selectedAnomalies[0].zScore
                  )}`
                : `AI Anomalies: ${visibleAnomalies.length}/${totalAnomalies}`}
            </div>
          )}

          {forecastEnabled && (
            <span
              title={forecasts
                .map((item) =>
                  `${item.name}: ${item.result.modelLabel} | ` +
                  `MAE: ${item.result.metrics.mae.toFixed(2)}`
                )
                .join(' | ')}
              style={{
                color: '#B877D9',
                fontWeight: 600,
                fontSize: 10,
                flexShrink: compactToolbar ? 0 : 1,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {activeZoom
                ? 'Reset zoom to view forecast'
                : forecasts.length > 0
                  ? `${forecasts[0].result.forecastHours}h Forecast`
                  : 'Insufficient forecast data'}
            </span>
          )}

          {csvEnabled && (
            <select
              aria-label="Export CSV"
              title="Export all query data as CSV"
              value={exportCategory}
              onChange={(event) =>
                handleCsvExport(event.target.value)
              }
              style={{
                border: '1px solid #73BF69',
                background:
                  theme.colors.background.secondary,
                color: '#73BF69',
                borderRadius: 4,
                padding: '3px 8px',
                cursor: 'pointer',
                fontSize: 10,
                fontWeight: 600,
                flexShrink: 0,
                width: compactToolbar ? 115 : 145,
                minWidth: compactToolbar ? 115 : 145,
                height: 28,
                maxWidth: compactToolbar ? 115 : 145,
              }}
            >
              <option value="">
                Export CSV
              </option>

              <option
                value="measurements"
                disabled={series.length === 0}
              >
                Measurements
              </option>

              <option
                value="forecasts"
                disabled={forecasts.length === 0}
              >
                Forecasts
              </option>

              <option
                value="anomalies"
                disabled={!anomalyEnabled}
              >
                Anomalies
              </option>
            </select>
          )}

          {riskEnabled && (
            <button
              type="button"
              onClick={() => {
                setHoverTime(null);
                setPinnedTime(null);
                cancelSelection();
                setShowForecastInsights(false);
                setShowRiskView(true);
              }}
              title="Open environmental risk analysis"
              style={{
                border: '1px solid #FF9830',
                background: theme.colors.background.secondary,
                color: '#FF9830',
                borderRadius: 4,
                padding: '3px 10px',
                cursor: 'pointer',
                fontSize: 10,
                fontWeight: 600,
                flexShrink: 0,
              }}
            >
              Risk analysis
            </button>
          )}

          {forecastEnabled && (
            <button
              type="button"
              onClick={() => {
                setHoverTime(null);
                setPinnedTime(null);
                cancelSelection();
                setShowForecastInsights(true);
              }}
              style={{
                border: '1px solid #B877D9',
                background: theme.colors.background.secondary,
                color: '#B877D9',
                borderRadius: 4,
                padding: '3px 10px',
                cursor: 'pointer',
                fontSize: 10,
                fontWeight: 600,
                flexShrink: 0,
              }}
            >
              Forecast insights
            </button>
          )}

          {options.enableZoom && (
            <button
              type="button"
              onClick={resetZoom}
              disabled={!activeZoom}
              style={{
                border:
                  `1px solid ${theme.colors.border.medium}`,
                background:
                  theme.colors.background.secondary,
                color: theme.colors.text.primary,
                borderRadius: 4,
                padding: '3px 10px',
                cursor: activeZoom
                  ? 'pointer'
                  : 'default',
                opacity: activeZoom ? 1 : 0.45,
                fontSize: 10,
                flexShrink: 0,
              }}
            >
              Reset zoom
            </button>
          )}
        </div>
      )}

      <svg
        data-testid="weather-chart"
        width={width}
        height={svgHeight}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={cancelSelection}
        onLostPointerCapture={cancelSelection}
        onPointerLeave={() => setHoverTime(null)}
        style={{
          display: 'block',
          cursor:
            options.showTooltip || options.enableZoom
              ? 'crosshair'
              : 'default',
          touchAction: 'none',
          userSelect: 'none',
        }}
      >
        <defs>
          <clipPath id={clipId}>
            <rect
              x={margin.left}
              y={margin.top}
              width={chartWidth}
              height={chartHeight}
            />
          </clipPath>
        </defs>

        {/* Y AXIS */}

        {Array.from(
          { length: yTicks + 1 },
          (_, i) => {
            const value =
              minValue +
              ((maxValue - minValue) * i) / yTicks;

            const y = scaleY(value);

            return (
              <g key={`y-${i}`}>
                {options.showGrid && (
                  <line
                    x1={margin.left}
                    x2={width - margin.right}
                    y1={y}
                    y2={y}
                    stroke={theme.colors.border.weak}
                    strokeDasharray="4 4"
                  />
                )}

                <text
                  x={margin.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize={11}
                  fill={theme.colors.text.secondary}
                >
                  {formatValue(value)}
                </text>
              </g>
            );
          }
        )}

        {/* X AXIS */}

        {Array.from(
          { length: xTicks + 1 },
          (_, i) => {
            const time =
              minTime +
              ((maxTime - minTime) * i) / xTicks;

            const x = scaleX(time);

            return (
              <g key={`x-${i}`}>
                {options.showGrid && (
                  <line
                    x1={x}
                    x2={x}
                    y1={margin.top}
                    y2={margin.top + chartHeight}
                    stroke={theme.colors.border.weak}
                    strokeDasharray="4 4"
                  />
                )}

                <text
                  x={x}
                  y={margin.top + chartHeight + 22}
                  textAnchor={
                    i === 0
                      ? 'start'
                      : i === xTicks
                        ? 'end'
                        : 'middle'
                  }
                  fontSize={10}
                  fill={theme.colors.text.secondary}
                >
                  {formatTime(time)}
                </text>
              </g>
            );
          }
        )}

        {/* AXIS BORDERS */}

        <line
          x1={margin.left}
          x2={margin.left}
          y1={margin.top}
          y2={margin.top + chartHeight}
          stroke={theme.colors.border.medium}
        />

        <line
          x1={margin.left}
          x2={width - margin.right}
          y1={margin.top + chartHeight}
          y2={margin.top + chartHeight}
          stroke={theme.colors.border.medium}
        />

        <g clipPath={`url(#${clipId})`}>

          {/* AREA GRAPH */}

          {mode === 'area' &&
            visibleSeries.map((item, index) => (
              <path
                data-testid="weather-area"
                key={`area-${item.id}`}
                d={createAreaPath(item, index)}
                fill={getColor(index)}
                fillOpacity={0.18}
              />
            ))}

          {/* LINE GRAPH */}

          {mode !== 'bar' &&
            visibleSeries.map((item, index) => (
              <path
                data-testid="weather-line"
                key={item.id}
                d={createLinePath(item, index)}
                fill="none"
                stroke={getColor(index)}
                strokeWidth={lineWidth}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}

          {/* BAR GRAPH */}

          {mode === 'bar' &&
            visibleSeries.map((item, index) =>
              item.points.map((point, pointIndex) => {
                if (point.value === null) {
                  return null;
                }

                const y = scaleY(point.value, index);

                return (
                  <rect
                    data-testid="weather-bar"
                    key={`${item.id}-bar-${pointIndex}`}
                    x={
                      getPointX(point.time, index) -
                      barWidth / 2
                    }
                    y={Math.min(y, baseline)}
                    width={barWidth}
                    height={Math.abs(baseline - y)}
                    fill={
                      exceedsThreshold(point.value)
                        ? '#F2495C'
                        : getColor(index)
                    }
                    fillOpacity={0.85}
                    rx={1}
                  />
                );
              })
            )}

          {/* MOVING AVERAGE */}

          {options.showMovingAverage &&
            movingAverageSeries.map((item, index) => (
              <g data-testid="weather-moving-average" key={`moving-average-${item.id}`}>
                <path
                  d={createLinePath(item, index)}
                  fill="none"
                  stroke={theme.colors.background.primary}
                  strokeWidth={4}
                  strokeDasharray="7 4"
                  pointerEvents="none"
                />

                <path
                  d={createLinePath(item, index)}
                  fill="none"
                  stroke={getColor(index)}
                  strokeWidth={2.5}
                  strokeDasharray="7 4"
                  strokeOpacity={0.95}
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              </g>
            ))}

          {/* THRESHOLD */}

          {thresholdEnabled && (
            <g>
              <line
                data-testid="weather-threshold"
                x1={margin.left}
                x2={width - margin.right}
                y1={scaleY(options.threshold)}
                y2={scaleY(options.threshold)}
                stroke="#F2495C"
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />

              <text
                x={width - margin.right - 5}
                y={Math.max(
                  margin.top + 12,
                  scaleY(options.threshold) - 7
                )}
                fill="#F2495C"
                fontSize={11}
                textAnchor="end"
              >
                Threshold: {formatValue(options.threshold)}
              </text>
            </g>
          )}

          {/* MEASUREMENT POINTS */}

          {mode !== 'bar' &&
            visibleSeries.map((item, index) =>
              item.points.map((point, pointIndex) => {
                if (point.value === null) {
                  return null;
                }

                const above =
                  exceedsThreshold(point.value);

                const previous =
                  item.points[pointIndex - 1];

                const next =
                  item.points[pointIndex + 1];

                const isolated =
                  (!previous || previous.value === null) &&
                  (!next || next.value === null);

                if (
                  !options.showPoints &&
                  !above &&
                  !isolated
                ) {
                  return null;
                }

                return (
                  <circle
                    data-testid="weather-point"
                    key={`${item.id}-point-${pointIndex}`}
                    cx={scaleX(point.time)}
                    cy={scaleY(point.value, index)}
                    r={above ? 3.5 : 2.5}
                    fill={
                      above ? '#F2495C' : getColor(index)
                    }
                  />
                );
              })
            )}

          {/* AI ANOMALY MARKERS */}

          {anomalyEnabled &&
            visibleAnomalies.map((anomaly, index) => {
              const x = getPointX(
                anomaly.time,
                anomaly.seriesIndex
              );

              const y = scaleY(anomaly.value, anomaly.seriesIndex);

              const color =
                ANOMALY_COLORS[anomaly.severity];

              const radius =
                anomaly.severity === 'critical'
                  ? 6
                  : anomaly.severity === 'high'
                    ? 5
                    : 4;

              return (
                <g
                  data-testid="weather-anomaly"
                  key={`${anomaly.seriesId}-${anomaly.time}-${index}`}
                  pointerEvents="none"
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={radius + 4}
                    fill={color}
                    fillOpacity={0.2}
                  />

                  <circle
                    cx={x}
                    cy={y}
                    r={radius}
                    fill={color}
                    stroke={theme.colors.text.primary}
                    strokeWidth={1}
                  />

                  <text
                    x={x}
                    y={y + 2.5}
                    textAnchor="middle"
                    fontSize={8}
                    fontWeight="bold"
                    fill="#FFFFFF"
                  >
                    !
                  </text>
                </g>
              );
            })}

          {/* AI FORECAST OVERLAY */}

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

          {/* ZOOM SELECTION */}

          {drag && options.enableZoom && (
            <rect
              data-testid="weather-zoom-selection"
              x={Math.min(
                drag.startX,
                drag.currentX
              )}
              y={margin.top}
              width={Math.abs(
                drag.currentX - drag.startX
              )}
              height={chartHeight}
              fill="#5794F2"
              fillOpacity={0.2}
              stroke="#5794F2"
              strokeDasharray="5 4"
              pointerEvents="none"
            />
          )}

          {/* CROSSHAIR */}

          {hoverData && (
            <g data-testid="weather-crosshair" pointerEvents="none">
              <line
                x1={activeX}
                x2={activeX}
                y1={margin.top}
                y2={margin.top + chartHeight}
                stroke={theme.colors.text.secondary}
                strokeDasharray="5 4"
              />

              {hoverData.series.map((item) => {
                if (item.point.value === null) {
                  return null;
                }

                const anomaly = selectedAnomalies.find(
                  (entry) =>
                    entry.seriesIndex === item.seriesIndex
                );

                return (
                  <circle
                    key={`highlight-${item.id}`}
                    cx={getPointX(
                      item.point.time,
                      item.seriesIndex
                    )}
                    cy={scaleY(item.point.value, item.seriesIndex)}
                    r={5}
                    fill={
                      anomaly
                        ? ANOMALY_COLORS[anomaly.severity]
                        : getColor(item.seriesIndex)
                    }
                    stroke={theme.colors.text.primary}
                    strokeWidth={2}
                  />
                );
              })}
            </g>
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

      {/* TOOLTIP */}

      {hoverData && (
        <ChartTooltip
          hoverData={hoverData}
          series={visibleSeries}
          x={activeX}
          y={mouseY + toolbarHeight}
          width={width}
          height={height - legendHeight}
          pinned={pinnedTime !== null}
          getColor={getColor}
        />
      )}

      {/* LEGEND */}

      {options.showLegend && (
        <div
          style={{
            height: legendHeight,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-start',
            gap: 18,
            padding: '0 8px',
            boxSizing: 'border-box',
            overflowX: 'auto',
            whiteSpace: 'nowrap',
            fontSize: 11,
          }}
        >
          {series.map((item, index) => (
            <div
              key={item.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                flexShrink: 0,
              }}
            >
              <span
                style={{
                  width: 12,
                  height: 4,
                  borderRadius: 2,
                  background: getColor(index),
                }}
              />

              <span>
                {item.name}
              </span>
            </div>
          ))}

          {options.showMovingAverage &&
            movingAverageSeries.map((item, index) => (
              <div
                key={`legend-${item.id}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  flexShrink: 0,
                }}
              >
                <svg width={20} height={8}>
                  <line
                    x1={0}
                    x2={20}
                    y1={4}
                    y2={4}
                    stroke={getColor(index)}
                    strokeWidth={2}
                    strokeDasharray="5 3"
                  />
                </svg>

                <span>
                  {series[index].name} — SMA ({movingAverageWindow})
                </span>
              </div>
            ))}

          {visibleForecasts.map((item) => (
            <div
              key={`forecast-legend-${item.id}`}
              title={item.result.modelLabel}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                flexShrink: 0,
              }}
            >
              <svg width={20} height={8}>
                <line
                  x1={0}
                  x2={20}
                  y1={4}
                  y2={4}
                  stroke={getForecastColor(item.seriesIndex)}
                  strokeWidth={2}
                  strokeDasharray="7 4"
                />
              </svg>

              <span>
                {item.name} — Forecast
                ({item.result.forecastHours}h)
              </span>
            </div>
          ))}

          {anomalyEnabled && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                flexShrink: 0,
              }}
            >
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: '#F2495C',
                }}
              />

              <span>
                AI Anomaly ({visibleAnomalies.length})
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
