/**
 * Rolling-origin backtest that compares the panel's forecasting models
 * against simple baselines.
 *
 * Why: a single 80/20 split says how a model did on one period. A rolling
 * backtest repeats "train on the past, forecast the next H hours" at many
 * points in time, which gives a fairer error estimate and lets us check
 * whether a model actually beats a trivial forecast.
 *
 * Baselines (standard in forecasting literature):
 *  - Naive / persistence: the next H hours equal the last observed value.
 *  - Seasonal naive (24 h): the value at the same hour on the previous day.
 *
 * Skill score = 1 − MAE(model) / MAE(naive). Positive means the model is
 * better than persistence, negative means it is worse.
 */
import {
  ValidPoint,
  calculateModelMetrics,
  fitExponentialSmoothing,
  fitLinearRegression,
} from './forecasting';

export type BacktestModel = 'naive' | 'seasonalNaive' | 'linear' | 'exponential';

export const BACKTEST_MODEL_LABELS: Record<BacktestModel, string> = {
  naive: 'Naive (persistence)',
  seasonalNaive: 'Seasonal naive (24 h)',
  linear: 'Linear Regression',
  exponential: 'Exponential Smoothing',
};

export const BASELINE_MODELS: BacktestModel[] = ['naive', 'seasonalNaive'];

const ALL_MODELS: BacktestModel[] = ['naive', 'seasonalNaive', 'linear', 'exponential'];

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export interface BacktestOptions {
  /** Forecast horizon in hours. */
  horizonHours?: number;
  /** Hours between two consecutive forecast origins. */
  stepHours?: number;
  /** Maximum number of forecast origins (most recent first). */
  maxOrigins?: number;
  /** Minimum number of training points before an origin is used. */
  minTrainingPoints?: number;
  /** Smoothing factor used by the exponential model (same as the panel). */
  alpha?: number;
}

export interface BacktestRow {
  model: BacktestModel;
  label: string;
  baseline: boolean;
  mae: number;
  rmse: number;
  /** 1 − MAE / MAE(naive); null when naive MAE is 0. */
  skill: number | null;
  forecasts: number;
}

export interface BacktestResult {
  horizonHours: number;
  origins: number;
  rows: BacktestRow[];
  best: BacktestModel;
  /** Best non-baseline model. */
  bestModel: BacktestModel;
  /** True when the best non-baseline model has a lower MAE than naive. */
  beatsNaive: boolean;
}

/** One-step prediction of a model for a target time, given the training data. */
export function predictWith(
  model: BacktestModel,
  training: ValidPoint[],
  targetTime: number,
  alpha = 0.3,
  history?: Map<number, number>
): number | null {
  if (training.length === 0) {
    return null;
  }

  switch (model) {
    case 'naive':
      return training[training.length - 1].value;

    case 'seasonalNaive': {
      const lookup = history ?? new Map(training.map((point) => [point.time, point.value]));
      const value = lookup.get(targetTime - DAY);
      return value === undefined ? null : value;
    }

    case 'linear': {
      const fitted = fitLinearRegression(training);
      return fitted ? fitted.predict(targetTime) : null;
    }

    case 'exponential': {
      const fitted = fitExponentialSmoothing(training, alpha);
      return fitted ? fitted.predict(targetTime) : null;
    }
  }
}

/** Times at which forecasts are issued, oldest first. */
export function getForecastOrigins(
  points: ValidPoint[],
  horizonHours: number,
  stepHours: number,
  maxOrigins: number,
  minTrainingPoints: number
): number[] {
  if (points.length === 0) {
    return [];
  }

  const firstUsable = points[Math.min(points.length - 1, minTrainingPoints - 1)].time;
  const last = points[points.length - 1].time;
  const origins: number[] = [];

  for (
    let origin = last - horizonHours * HOUR;
    origin >= firstUsable && origins.length < maxOrigins;
    origin -= stepHours * HOUR
  ) {
    origins.push(origin);
  }

  return origins.reverse();
}

export function runBacktest(
  points: ValidPoint[],
  options: BacktestOptions = {}
): BacktestResult | null {
  const horizonHours = Math.max(1, Math.round(options.horizonHours ?? 6));
  const stepHours = Math.max(1, Math.round(options.stepHours ?? horizonHours));
  const maxOrigins = Math.max(1, Math.round(options.maxOrigins ?? 12));
  const minTrainingPoints = Math.max(2, Math.round(options.minTrainingPoints ?? 24));
  const alpha = options.alpha ?? 0.3;

  const sorted = [...points]
    .filter((point) => Number.isFinite(point.time) && Number.isFinite(point.value))
    .sort((a, b) => a.time - b.time);

  const origins = getForecastOrigins(sorted, horizonHours, stepHours, maxOrigins, minTrainingPoints);

  if (origins.length === 0) {
    return null;
  }

  const history = new Map(sorted.map((point) => [point.time, point.value]));

  // Pairs are collected only where every model can forecast,
  // so all models are scored on exactly the same targets.
  const actual: number[] = [];
  const predicted: Record<BacktestModel, number[]> = {
    naive: [],
    seasonalNaive: [],
    linear: [],
    exponential: [],
  };

  // Seasonal naive needs a full day of history; drop it if it can never forecast.
  let seasonalAvailable = false;

  const collect = (models: BacktestModel[]) => {
    actual.length = 0;
    models.forEach((model) => (predicted[model].length = 0));

    for (const origin of origins) {
      const training = sorted.filter((point) => point.time <= origin);

      if (training.length < minTrainingPoints) {
        continue;
      }

      const targets = sorted.filter(
        (point) => point.time > origin && point.time <= origin + horizonHours * HOUR
      );

      for (const target of targets) {
        const values = models.map((model) => predictWith(model, training, target.time, alpha, history));

        if (values.some((value) => value === null || !Number.isFinite(value))) {
          continue;
        }

        actual.push(target.value);
        models.forEach((model, index) => predicted[model].push(values[index] as number));
      }
    }
  };

  collect(ALL_MODELS);
  seasonalAvailable = actual.length > 0;

  const models = seasonalAvailable ? ALL_MODELS : ALL_MODELS.filter((model) => model !== 'seasonalNaive');

  if (!seasonalAvailable) {
    collect(models);
  }

  if (actual.length === 0) {
    return null;
  }

  const naiveMae = calculateModelMetrics(actual, predicted.naive).mae;

  const rows: BacktestRow[] = models.map((model) => {
    const metrics = calculateModelMetrics(actual, predicted[model]);

    return {
      model,
      label: BACKTEST_MODEL_LABELS[model],
      baseline: BASELINE_MODELS.includes(model),
      mae: metrics.mae,
      rmse: metrics.rmse,
      skill: naiveMae > 0 ? 1 - metrics.mae / naiveMae : null,
      forecasts: metrics.samples,
    };
  });

  const byMae = [...rows].sort((a, b) => a.mae - b.mae);
  const bestModelRow = byMae.find((row) => !row.baseline) ?? byMae[0];

  return {
    horizonHours,
    origins: origins.length,
    rows,
    best: byMae[0].model,
    bestModel: bestModelRow.model,
    beatsNaive: bestModelRow.mae < naiveMae,
  };
}
