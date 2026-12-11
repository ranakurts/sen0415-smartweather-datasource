
import { ChartPoint } from '../utils/dataProcessor';

function isValidValue(
  value: number | null
): value is number {
  return value !== null && Number.isFinite(value);
}

// Simple Moving Average (SMA)
export function calculateMovingAverage(
  points: ChartPoint[],
  windowSize = 5
): ChartPoint[] {
  const size = Number.isFinite(windowSize)
    ? Math.max(2, Math.floor(windowSize))
    : 5;

  let sum = 0;
  let validCount = 0;

  const result: ChartPoint[] = [];

  for (let i = 0; i < points.length; i++) {
    const current = points[i].value;

    if (isValidValue(current)) {
      sum += current;
      validCount++;
    }

    // Remove the oldest valid measurement.
    if (i >= size) {
      const oldValue = points[i - size].value;

      if (isValidValue(oldValue)) {
        sum -= oldValue;
        validCount--;
      }
    }

    // Wait until the first window is complete.
    if (i < size - 1) {
      result.push({
        time: points[i].time,
        value: null,
      });

      continue;
    }

    result.push({
      time: points[i].time,
      value:
        validCount > 0 && isValidValue(current)
          ? sum / validCount
          : null,
    });
  }

  return result;
}

// Exponential Moving Average (EMA)
export function calculateExponentialMovingAverage(
  points: ChartPoint[],
  windowSize = 5
): ChartPoint[] {
  const size = Number.isFinite(windowSize)
    ? Math.max(2, Math.floor(windowSize))
    : 5;

  const alpha = 2 / (size + 1);

  let previousEma: number | null = null;

  return points.map((point) => {
    if (!isValidValue(point.value)) {
      return {
        time: point.time,
        value: null,
      };
    }

    const ema: number =
      previousEma === null
        ? point.value
        : alpha * point.value +
          (1 - alpha) * previousEma;

    previousEma = ema;

    return {
      time: point.time,
      value: ema,
    };
  });
}
