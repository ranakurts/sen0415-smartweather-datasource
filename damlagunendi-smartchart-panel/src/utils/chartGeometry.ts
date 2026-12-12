/**
 * Pure geometry helpers for the weather chart: value domain, normalization,
 * SVG path builders and bar sizing. Kept free of React so they can be unit tested.
 */
import { ChartPoint, ChartSeries } from './dataProcessor';
import { ForecastResult } from '../ai/forecasting';

export interface ValueRange {
  min: number;
  max: number;
}

interface ForecastLike {
  seriesIndex: number;
  result: Pick<ForecastResult, 'points'>;
}

/** Per-series min/max including the forecast and its error band (used for 0–100 normalization). */
export function getNormalizationRanges(series: ChartSeries[], forecasts: ForecastLike[]): ValueRange[] {
  return series.map((item, index) => {
    let min = Infinity;
    let max = -Infinity;

    const include = (value: number | null) => {
      if (value !== null && Number.isFinite(value)) {
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
    };

    item.points.forEach((point) => include(point.value));

    forecasts
      .find((entry) => entry.seriesIndex === index)
      ?.result.points.forEach((point) => {
        include(point.value);
        include(point.lower);
        include(point.upper);
      });

    return { min, max };
  });
}

/** Maps a value to 0–100 inside its series range; flat or empty ranges map to 50. */
export function normalizeToRange(value: number, range: ValueRange | undefined): number {
  if (!range || !Number.isFinite(range.min) || !Number.isFinite(range.max) || range.min === range.max) {
    return 50;
  }

  return ((value - range.min) / (range.max - range.min)) * 100;
}

export interface ValueDomainInput {
  values: number[];
  movingAverage: ChartSeries[];
  forecasts: ForecastLike[];
  mode: 'line' | 'bar' | 'area';
  threshold: number | null;
  mixedUnits: boolean;
}

/** Y-axis domain including moving averages, forecast bands and the threshold, with 10% padding. */
export function getValueDomain(input: ValueDomainInput): ValueRange {
  if (input.mixedUnits) {
    return { min: 0, max: 100 };
  }

  let min = Infinity;
  let max = -Infinity;

  for (const value of input.values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }

  for (const item of input.movingAverage) {
    for (const point of item.points) {
      if (point.value !== null) {
        min = Math.min(min, point.value);
        max = Math.max(max, point.value);
      }
    }
  }

  for (const item of input.forecasts) {
    for (const point of item.result.points) {
      min = Math.min(min, point.lower);
      max = Math.max(max, point.upper);
    }
  }

  if (input.mode === 'bar' || input.mode === 'area') {
    min = Math.min(0, min);
    max = Math.max(0, max);
  }

  if (input.threshold !== null) {
    min = Math.min(min, input.threshold);
    max = Math.max(max, input.threshold);
  }

  const padding = (max - min) * 0.1 || Math.abs(max) * 0.1 || 1;

  return { min: min - padding, max: max + padding };
}

type ScaleX = (time: number) => number;
type ScaleY = (value: number) => number;

/** Line path that breaks at missing values. */
export function createLinePath(points: ChartPoint[], scaleX: ScaleX, scaleY: ScaleY): string {
  let path = '';
  let drawing = false;

  for (const point of points) {
    if (point.value === null) {
      drawing = false;
      continue;
    }

    path += `${drawing ? 'L' : 'M'} ${scaleX(point.time)} ${scaleY(point.value)} `;
    drawing = true;
  }

  return path;
}

/** Closed area segments down to the baseline, split at missing values. */
export function createAreaPath(points: ChartPoint[], scaleX: ScaleX, scaleY: ScaleY, baseline: number): string {
  let path = '';
  let startX = 0;
  let lastX = 0;
  let drawing = false;

  for (const point of points) {
    if (point.value === null) {
      if (drawing) {
        path += `L ${lastX} ${baseline} `;
        path += `L ${startX} ${baseline} Z `;
        drawing = false;
      }

      continue;
    }

    const x = scaleX(point.time);
    const y = scaleY(point.value);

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
}

/** Bar width from the smallest gap between timestamps, shared by all series, max 35 px. */
export function getBarWidth(
  points: ChartPoint[],
  minTime: number,
  maxTime: number,
  chartWidth: number,
  seriesCount: number
): number {
  const times = Array.from(new Set(points.map((point) => point.time))).sort((a, b) => a - b);
  let minimumGap = maxTime - minTime;

  for (let i = 1; i < times.length; i++) {
    minimumGap = Math.min(minimumGap, times[i] - times[i - 1]);
  }

  return Math.min(35, ((minimumGap / (maxTime - minTime)) * chartWidth * 0.8) / Math.max(1, seriesCount));
}
