
import { ChartPoint } from '../utils/dataProcessor';

export interface Anomaly {
  time: number;
  value: number;
  expectedValue: number;
  standardDeviation: number;
  zScore: number;
  direction: 'high' | 'low';
  severity: 'moderate' | 'high' | 'critical';
}

export function detectAnomalies(
  points: ChartPoint[],
  sensitivity = 2.5,
  windowSize = 24
): Anomaly[] {
  const anomalies: Anomaly[] = [];

  const threshold = Number.isFinite(sensitivity)
    ? Math.max(1, Math.min(5, sensitivity))
    : 2.5;

  const size = Number.isFinite(windowSize)
    ? Math.max(5, Math.floor(windowSize))
    : 24;

  for (let i = size; i < points.length; i++) {
    const current = points[i];

    if (
      current.value === null ||
      !Number.isFinite(current.value)
    ) {
      continue;
    }

    // Use only measurements before the current point.
    const previousValues = points
      .slice(i - size, i)
      .map((point) => point.value)
      .filter(
        (value): value is number =>
          value !== null && Number.isFinite(value)
      );

    // Require sufficient historical measurements.
    if (
      previousValues.length <
      Math.max(5, Math.ceil(size * 0.75))
    ) {
      continue;
    }

    const mean =
      previousValues.reduce(
        (sum, value) => sum + value,
        0
      ) / previousValues.length;

    const variance =
      previousValues.reduce(
        (sum, value) =>
          sum + Math.pow(value - mean, 2),
        0
      ) / previousValues.length;

    const standardDeviation = Math.sqrt(variance);

    const difference = current.value - mean;

    const tolerance =
      Math.max(1, Math.abs(mean)) * 1e-10;

    let zScore: number;

    // Handle constant historical data.
    if (standardDeviation <= tolerance) {
      if (Math.abs(difference) <= tolerance) {
        continue;
      }

      zScore = difference > 0
        ? Infinity
        : -Infinity;
    } else {
      zScore = difference / standardDeviation;
    }

    const absoluteScore = Math.abs(zScore);

    if (absoluteScore <= threshold) {
      continue;
    }

    const severity =
      absoluteScore >= Math.max(4.5, threshold + 2)
        ? 'critical'
        : absoluteScore >= threshold + 1
          ? 'high'
          : 'moderate';

    anomalies.push({
      time: current.time,
      value: current.value,
      expectedValue: mean,
      standardDeviation,
      zScore,
      direction: difference > 0 ? 'high' : 'low',
      severity,
    });
  }

  return anomalies;
}

export function calculateAnomalyRate(
  anomalies: Anomaly[],
  points: ChartPoint[]
): number {
  const validCount = points.filter(
    (point) =>
      point.value !== null &&
      Number.isFinite(point.value)
  ).length;

  if (validCount === 0) {
    return 0;
  }

  return (anomalies.length / validCount) * 100;
}

export function getAnomalySummary(
  anomalies: Anomaly[]
) {
  return {
    total: anomalies.length,

    high: anomalies.filter(
      (item) => item.direction === 'high'
    ).length,

    low: anomalies.filter(
      (item) => item.direction === 'low'
    ).length,

    moderate: anomalies.filter(
      (item) => item.severity === 'moderate'
    ).length,

    severe: anomalies.filter(
      (item) => item.severity === 'high'
    ).length,

    critical: anomalies.filter(
      (item) => item.severity === 'critical'
    ).length,
  };
}
