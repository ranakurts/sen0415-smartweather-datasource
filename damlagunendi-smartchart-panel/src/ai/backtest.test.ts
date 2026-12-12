import { ValidPoint } from './forecasting';
import { getForecastOrigins, predictWith, runBacktest } from './backtest';

const HOUR = 60 * 60 * 1000;
const T0 = Date.UTC(2026, 10, 1);

function series(hours: number, f: (h: number) => number): ValidPoint[] {
  return Array.from({ length: hours }, (_, h) => ({ time: T0 + h * HOUR, value: f(h) }));
}

describe('predictWith', () => {
  const training = series(48, (h) => h);

  it('naive returns the last observed value', () => {
    expect(predictWith('naive', training, T0 + 50 * HOUR)).toBe(47);
  });

  it('seasonal naive returns the value 24 h earlier', () => {
    expect(predictWith('seasonalNaive', training, T0 + 50 * HOUR)).toBe(26);
  });

  it('seasonal naive returns null without history', () => {
    expect(predictWith('seasonalNaive', series(5, (h) => h), T0 + 6 * HOUR)).toBeNull();
  });

  it('linear regression extrapolates a straight line', () => {
    expect(predictWith('linear', training, T0 + 50 * HOUR)).toBeCloseTo(50, 6);
  });

  it('returns null for empty training data', () => {
    expect(predictWith('naive', [], T0)).toBeNull();
  });
});

describe('getForecastOrigins', () => {
  it('steps back from the end and keeps the oldest first', () => {
    const origins = getForecastOrigins(series(72, () => 1), 6, 6, 3, 24);
    expect(origins).toEqual([T0 + 53 * HOUR, T0 + 59 * HOUR, T0 + 65 * HOUR]);
  });

  it('respects the minimum training size', () => {
    expect(getForecastOrigins(series(20, () => 1), 6, 6, 10, 24)).toEqual([]);
  });
});

describe('runBacktest', () => {
  it('returns null when there is not enough data', () => {
    expect(runBacktest(series(10, (h) => h))).toBeNull();
  });

  it('scores every model on the same targets', () => {
    const result = runBacktest(series(24 * 7, (h) => 10 + 5 * Math.sin((2 * Math.PI * h) / 24)))!;
    const counts = new Set(result.rows.map((row) => row.forecasts));
    expect(counts.size).toBe(1);
    expect(result.rows.map((row) => row.model)).toEqual(['naive', 'seasonalNaive', 'linear', 'exponential']);
  });

  it('seasonal naive wins on a perfect daily cycle', () => {
    const result = runBacktest(series(24 * 7, (h) => 10 + 5 * Math.sin((2 * Math.PI * h) / 24)))!;
    const seasonal = result.rows.find((row) => row.model === 'seasonalNaive')!;
    expect(seasonal.mae).toBeCloseTo(0, 6);
    expect(result.best).toBe('seasonalNaive');
  });

  it('linear regression beats naive on a steady trend', () => {
    const result = runBacktest(series(24 * 4, (h) => 2 * h))!;
    const linear = result.rows.find((row) => row.model === 'linear')!;
    expect(linear.mae).toBeCloseTo(0, 6);
    expect(linear.skill).toBeCloseTo(1, 6);
    expect(result.bestModel).toBe('linear');
    expect(result.beatsNaive).toBe(true);
  });

  it('naive has skill 0 by definition', () => {
    const result = runBacktest(series(24 * 4, (h) => h + (h % 3)))!;
    expect(result.rows.find((row) => row.model === 'naive')!.skill).toBeCloseTo(0, 10);
  });

  it('drops seasonal naive when there is less than a day of history', () => {
    const result = runBacktest(series(20, (h) => h), { minTrainingPoints: 12, horizonHours: 3 })!;
    expect(result.rows.map((row) => row.model)).not.toContain('seasonalNaive');
  });

  it('ignores non-finite values and unsorted input', () => {
    const points = series(24 * 3, (h) => h).reverse();
    points.push({ time: T0 + 999 * HOUR, value: NaN });
    expect(runBacktest(points)).not.toBeNull();
  });
});
