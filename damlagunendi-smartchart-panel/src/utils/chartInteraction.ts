
import {
  ChartPoint,
  ChartSeries,
} from './dataProcessor';

export interface HoveredSeries {
  id: string;
  name: string;
  seriesIndex: number;
  point: ChartPoint;
}

export interface HoverData {
  time: number;
  series: HoveredSeries[];
}

// Find the closest measurement using binary search.
export function findNearestPoint(
  points: ChartPoint[],
  targetTime: number
): ChartPoint | null {
  if (points.length === 0) {
    return null;
  }

  let left = 0;
  let right = points.length - 1;

  while (left < right) {
    const middle = Math.floor(
      (left + right) / 2
    );

    if (points[middle].time < targetTime) {
      left = middle + 1;
    } else {
      right = middle;
    }
  }

  const current = points[left];
  const previous = points[left - 1];

  if (
    previous &&
    Math.abs(previous.time - targetTime) <=
      Math.abs(current.time - targetTime)
  ) {
    return previous;
  }

  return current;
}

// Find the nearest timestamp across all series.
export function getHoverData(
  series: ChartSeries[],
  targetTime: number
): HoverData | null {
  let nearestTime: number | null = null;
  let nearestDistance = Infinity;

  for (const item of series) {
    const point = findNearestPoint(
      item.points,
      targetTime
    );

    if (!point) {
      continue;
    }

    const distance = Math.abs(
      point.time - targetTime
    );

    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestTime = point.time;
    }
  }

  if (nearestTime === null) {
    return null;
  }

  const hoverSeries: HoveredSeries[] = [];

  series.forEach((item, index) => {
    const point = findNearestPoint(
      item.points,
      nearestTime
    );

    if (!point || point.time !== nearestTime) {
      return;
    }

    hoverSeries.push({
      id: item.id,
      name: item.name,
      seriesIndex: index,
      point,
    });
  });

  return {
    time: nearestTime,
    series: hoverSeries,
  };
}

// Convert mouse position to a timestamp.
export function mousePositionToTime(
  mouseX: number,
  chartLeft: number,
  chartWidth: number,
  minTime: number,
  maxTime: number
): number {
  if (chartWidth <= 0) {
    return minTime;
  }

  const relativeX = Math.max(
    0,
    Math.min(
      chartWidth,
      mouseX - chartLeft
    )
  );

  const ratio = relativeX / chartWidth;

  return minTime +
    ratio * (maxTime - minTime);
}

// Format the selected measurement timestamp.
export function formatTooltipTime(
  time: number
): string {
  return new Date(time).toLocaleString(
    'tr-TR',
    {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }
  );
}
