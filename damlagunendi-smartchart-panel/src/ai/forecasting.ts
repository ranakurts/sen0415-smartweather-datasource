
import { ChartPoint } from '../utils/dataProcessor';
import { ForecastModel } from '../types';

export type ModelName = 'linear' | 'exponential';

export interface ValidPoint {
  time: number;
  value: number;
}

export interface ForecastPoint {
  time: number;
  value: number;
  lower: number;
  upper: number;
}

export interface ModelMetrics {
  mae: number;
  rmse: number;
  r2: number | null;
  samples: number;
}

export interface ForecastResult {
  model: ModelName;
  modelLabel: string;
  points: ForecastPoint[];
  metrics: ModelMetrics;
  comparison: Record<ModelName, ModelMetrics>;
  slope: number;
  trend: 'increasing' | 'decreasing' | 'stable';
  latestValue: number;
  predictedValue: number;
  change: number;
  changePercent: number | null;
  forecastHours: number;
  trainingSamples: number;
  lastObservedTime: number;
}

const HOUR = 60 * 60 * 1000;

// Explicit speed and precipitation-rate units used by weather data sources.
const NONNEGATIVE_FORECAST_UNITS = new Set([
  'velocitykmh', 'km/h', 'kmh',
  'velocityms', 'm/s',
  'velocitymph', 'mph',
  'knots', 'knot', 'kt',
  'mm/h', 'mm/hr', 'mmh', 'in/h', 'in/hr',
]);

// Remove invalid measurements and duplicate timestamps.
export function prepareForecastData(
  points: ChartPoint[]
): ValidPoint[] {
  const unique = new Map<number, number>();

  for (const point of points) {
    if (
      point.value !== null &&
      Number.isFinite(point.value) &&
      Number.isFinite(point.time)
    ) {
      unique.set(point.time, point.value);
    }
  }

  return Array.from(unique.entries())
    .map(([time, value]) => ({
      time,
      value,
    }))
    .sort((a, b) => a.time - b.time);
}

// Linear Regression
export function fitLinearRegression(
  points: ValidPoint[]
) {
  if (points.length < 2) {
    return null;
  }

  const origin = points[0].time;

  const x = points.map(
    (point) => (point.time - origin) / HOUR
  );

  const y = points.map(
    (point) => point.value
  );

  const n = points.length;

  const meanX =
    x.reduce((sum, value) => sum + value, 0) / n;

  const meanY =
    y.reduce((sum, value) => sum + value, 0) / n;

  let numerator = 0;
  let denominator = 0;

  for (let i = 0; i < n; i++) {
    numerator +=
      (x[i] - meanX) * (y[i] - meanY);

    denominator +=
      Math.pow(x[i] - meanX, 2);
  }

  const slope =
    denominator === 0
      ? 0
      : numerator / denominator;

  const intercept =
    meanY - slope * meanX;

  return {
    slope,
    intercept,

    predict: (time: number) =>
      intercept +
      slope * ((time - origin) / HOUR),
  };
}

// Simple Exponential Smoothing
export function fitExponentialSmoothing(
  points: ValidPoint[],
  alpha = 0.3
) {
  if (points.length === 0) {
    return null;
  }

  const smoothingFactor =
    Number.isFinite(alpha)
      ? Math.min(1, Math.max(0.01, alpha))
      : 0.3;

  let level = points[0].value;

  for (let i = 1; i < points.length; i++) {
    level =
      smoothingFactor * points[i].value +
      (1 - smoothingFactor) * level;
  }

  return {
    alpha: smoothingFactor,
    level,

    predict: (_time: number) => level,
  };
}

// Calculate forecast error metrics.
export function calculateModelMetrics(
  actual: number[],
  predicted: number[]
): ModelMetrics {
  if (
    actual.length === 0 ||
    actual.length !== predicted.length
  ) {
    return {
      mae: Infinity,
      rmse: Infinity,
      r2: null,
      samples: 0,
    };
  }

  const n = actual.length;

  const mean =
    actual.reduce(
      (sum, value) => sum + value,
      0
    ) / n;

  let absoluteError = 0;
  let squaredError = 0;
  let totalVariance = 0;

  for (let i = 0; i < n; i++) {
    const error =
      actual[i] - predicted[i];

    absoluteError += Math.abs(error);

    squaredError += error * error;

    totalVariance += Math.pow(
      actual[i] - mean,
      2
    );
  }

  return {
    mae: absoluteError / n,

    rmse: Math.sqrt(
      squaredError / n
    ),

    r2:
      totalVariance > 0
        ? 1 - squaredError / totalVariance
        : null,

    samples: n,
  };
}

// Chronological holdout validation.
// The final 20% is not used during training.
export function evaluateModel(
  points: ValidPoint[],
  model: ModelName
): ModelMetrics {
  if (points.length < 10) {
    return {
      mae: Infinity,
      rmse: Infinity,
      r2: null,
      samples: 0,
    };
  }

  const splitIndex = Math.min(
    points.length - 2,
    Math.max(
      5,
      Math.floor(points.length * 0.8)
    )
  );

  const training = points.slice(
    0,
    splitIndex
  );

  const validation = points.slice(
    splitIndex
  );

  const fitted =
    model === 'linear'
      ? fitLinearRegression(training)
      : fitExponentialSmoothing(
          training,
          0.3
        );

  if (!fitted) {
    return {
      mae: Infinity,
      rmse: Infinity,
      r2: null,
      samples: 0,
    };
  }

  const actual = validation.map(
    (point) => point.value
  );

  const predicted = validation.map(
    (point) => fitted.predict(point.time)
  );

  return calculateModelMetrics(
    actual,
    predicted
  );
}

// Select the model with lower validation MAE.
export function selectBestModel(
  comparison: Record<ModelName, ModelMetrics>
): ModelName {
  return comparison.linear.mae <=
    comparison.exponential.mae
    ? 'linear'
    : 'exponential';
}

// Main forecasting engine.
export function generateForecast(
  input: ChartPoint[],
  hours = 6,
  requestedModel: ForecastModel = 'auto',
  unit = ''
): ForecastResult | null {
  const data = prepareForecastData(input);

  if (data.length < 10) {
    return null;
  }

  const forecastHours =
    Number.isFinite(hours)
      ? Math.max(
          1,
          Math.min(24, Math.round(hours))
        )
      : 6;

  const comparison = {
    linear: evaluateModel(data, 'linear'),

    exponential: evaluateModel(
      data,
      'exponential'
    ),
  };

  const selectedModel: ModelName =
    requestedModel === 'linear' ||
    requestedModel === 'exponential'
      ? requestedModel
      : selectBestModel(comparison);

  const fitted =
    selectedModel === 'linear'
      ? fitLinearRegression(data)
      : fitExponentialSmoothing(
          data,
          0.3
        );

  if (!fitted) {
    return null;
  }

  const metrics =
    comparison[selectedModel];

  if (!Number.isFinite(metrics.rmse)) {
    return null;
  }

  const latest = data[data.length - 1];

  const points: ForecastPoint[] = [];

  // Empirical error band based on validation RMSE.
  // This is not a calibrated confidence interval.
  const errorMargin = metrics.rmse * 1.96;
  const minimum = NONNEGATIVE_FORECAST_UNITS.has(unit.trim().toLowerCase())
    ? 0
    : -Infinity;

  for (
    let hour = 1;
    hour <= forecastHours;
    hour++
  ) {
    const time =
      latest.time + hour * HOUR;

    const prediction = fitted.predict(time);

    if (!Number.isFinite(prediction)) {
      return null;
    }

    points.push({
      time,
      value: Math.max(minimum, prediction),
      lower: Math.max(minimum, prediction - errorMargin),
      upper: Math.max(minimum, prediction + errorMargin),
    });
  }

  const predictedValue =
    points[points.length - 1].value;

  const change =
    predictedValue - latest.value;

  const changePercent =
    Math.abs(latest.value) > 1e-10
      ? (change / Math.abs(latest.value)) * 100
      : null;

  const linearModel =
    fitLinearRegression(data);

  const slope =
    selectedModel === 'linear'
      ? linearModel?.slope ?? 0
      : 0;

  const stableTolerance = Math.max(
    metrics.mae * 0.25,
    Math.abs(latest.value) * 0.005,
    1e-8
  );

  const trend =
    Math.abs(change) <= stableTolerance
      ? 'stable'
      : change > 0
        ? 'increasing'
        : 'decreasing';

  return {
    model: selectedModel,

    modelLabel:
      selectedModel === 'linear'
        ? 'Linear Regression'
        : 'Exponential Smoothing',

    points,
    metrics,
    comparison,
    slope,
    trend,
    latestValue: latest.value,
    predictedValue,
    change,
    changePercent,
    forecastHours,
    trainingSamples: data.length,
    lastObservedTime: latest.time,
  };
}

// Generate a readable model-based insight.
export function generateForecastInsight(
  result: ForecastResult
): string {
  const trendDescription =
    result.trend === 'increasing'
      ? 'an increasing trend'
      : result.trend === 'decreasing'
        ? 'a decreasing trend'
        : 'a relatively stable trend';

  const direction =
    result.change >= 0 ? '+' : '';

  return (
    `${result.modelLabel} predicts ` +
    `${trendDescription} over the next ` +
    `${result.forecastHours} hours. ` +
    `The estimated final value is ` +
    `${result.predictedValue.toFixed(2)}, ` +
    `with a change of ${direction}` +
    `${result.change.toFixed(2)} units. ` +
    `Validation MAE: ` +
    `${result.metrics.mae.toFixed(2)}. ` +
    `Predictions are statistical estimates.`
  );
}
