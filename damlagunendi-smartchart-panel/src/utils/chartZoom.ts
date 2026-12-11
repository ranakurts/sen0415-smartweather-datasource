
import { ChartSeries } from './dataProcessor';

export interface ZoomRange {
  from: number;
  to: number;
}

export interface DragSelection {
  startX: number;
  currentX: number;
}

// Keep a value within the specified boundaries.
export function clamp(
  value: number,
  min: number,
  max: number
): number {
  return Math.min(max, Math.max(min, value));
}

// Calculate the full available time range.
export function getFullTimeRange(
  series: ChartSeries[]
): ZoomRange | null {
  let from = Infinity;
  let to = -Infinity;

  for (const item of series) {
    for (const point of item.points) {
      from = Math.min(from, point.time);
      to = Math.max(to, point.time);
    }
  }

  if (
    !Number.isFinite(from) ||
    !Number.isFinite(to)
  ) {
    return null;
  }

  if (from === to) {
    from -= 1800000;
    to += 1800000;
  }

  return { from, to };
}

// Convert a drag selection into a time range.
export function createZoomRange(
  startX: number,
  endX: number,
  chartLeft: number,
  chartWidth: number,
  currentRange: ZoomRange
): ZoomRange | null {
  if (
    chartWidth <= 0 ||
    currentRange.to <= currentRange.from
  ) {
    return null;
  }

  const left = clamp(
    Math.min(startX, endX),
    chartLeft,
    chartLeft + chartWidth
  );

  const right = clamp(
    Math.max(startX, endX),
    chartLeft,
    chartLeft + chartWidth
  );

  // Ignore accidental clicks and small movements.
  if (right - left < 8) {
    return null;
  }

  const duration =
    currentRange.to - currentRange.from;

  const from =
    currentRange.from +
    ((left - chartLeft) / chartWidth) *
      duration;

  const to =
    currentRange.from +
    ((right - chartLeft) / chartWidth) *
      duration;

  return { from, to };
}

// Return only the measurements inside the zoom range.
export function filterSeriesByRange(
  series: ChartSeries[],
  range: ZoomRange | null
): ChartSeries[] {
  if (!range) {
    return series;
  }

  return series.map((item) => ({
    ...item,
    points: item.points.filter(
      (point) =>
        point.time >= range.from &&
        point.time <= range.to
    ),
  }));
}

// Ensure the selected range still contains valid data.
export function isValidZoomRange(
  series: ChartSeries[],
  range: ZoomRange
): boolean {
  const filtered = filterSeriesByRange(
    series,
    range
  );

  const validTimes = new Set<number>();

  for (const item of filtered) {
    for (const point of item.points) {
      if (point.value !== null && Number.isFinite(point.value)) {
        validTimes.add(point.time);

        if (validTimes.size >= 2) {
          return true;
        }
      }
    }
  }

  return false;
}

// Calculate the percentage of the full range displayed.
export function getZoomPercentage(
  fullRange: ZoomRange,
  selectedRange: ZoomRange
): number {
  const fullDuration =
    fullRange.to - fullRange.from;

  const selectedDuration =
    selectedRange.to - selectedRange.from;

  if (fullDuration <= 0) {
    return 100;
  }

  return clamp(
    (selectedDuration / fullDuration) * 100,
    0,
    100
  );
}

// Display the selected time range.
export function formatZoomRange(
  range: ZoomRange
): string {
  const format = (time: number) =>
    new Date(time).toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  return `${format(range.from)} — ${format(range.to)}`;
}
