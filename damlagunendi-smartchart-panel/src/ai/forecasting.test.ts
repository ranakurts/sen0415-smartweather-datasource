
import {
  prepareForecastData,
  fitLinearRegression,
  fitExponentialSmoothing,
  calculateModelMetrics,
  evaluateModel,
  selectBestModel,
  generateForecast,
  generateForecastInsight,
} from './forecasting';

import { ChartPoint } from '../utils/dataProcessor';

const HOUR = 60 * 60 * 1000;

const createPoints = (
  values: number[]
): ChartPoint[] =>
  values.map((value, index) => ({
    time: index * HOUR,
    value,
  }));

const increasingData = createPoints(
  Array.from(
    { length: 30 },
    (_, i) => 10 + i * 2
  )
);

const decreasingData = createPoints(
  Array.from(
    { length: 30 },
    (_, i) => 100 - i * 2
  )
);

const constantData = createPoints(
  Array(30).fill(20)
);

describe('Forecast data preparation', () => {
  test('removes null and invalid values', () => {
    const data: ChartPoint[] = [
      { time: 0, value: 10 },
      { time: HOUR, value: null },
      { time: HOUR * 2, value: NaN },
      { time: HOUR * 3, value: 20 },
      { time: HOUR * 4, value: Infinity },
    ];

    expect(
      prepareForecastData(data)
    ).toEqual([
      { time: 0, value: 10 },
      { time: HOUR * 3, value: 20 },
    ]);
  });

  test('sorts timestamps and removes duplicates', () => {
    const data: ChartPoint[] = [
      { time: HOUR * 2, value: 30 },
      { time: 0, value: 10 },
      { time: HOUR, value: 20 },
      { time: HOUR, value: 25 },
    ];

    expect(
      prepareForecastData(data)
    ).toEqual([
      { time: 0, value: 10 },
      { time: HOUR, value: 25 },
      { time: HOUR * 2, value: 30 },
    ]);
  });
});

describe('Linear Regression', () => {
  test('calculates the correct slope', () => {
    const model = fitLinearRegression(
      prepareForecastData(increasingData)
    );

    expect(model).not.toBeNull();
    expect(model?.slope).toBeCloseTo(2, 6);
  });

  test('predicts future values correctly', () => {
    const model = fitLinearRegression(
      prepareForecastData(increasingData)
    );

    expect(
      model?.predict(30 * HOUR)
    ).toBeCloseTo(70, 6);
  });

  test('detects a decreasing trend', () => {
    const model = fitLinearRegression(
      prepareForecastData(decreasingData)
    );

    expect(model?.slope).toBeCloseTo(-2, 6);
  });
});

describe('Exponential Smoothing', () => {
  test('preserves constant measurements', () => {
    const model = fitExponentialSmoothing(
      prepareForecastData(constantData)
    );

    expect(model?.level).toBeCloseTo(20, 6);

    expect(
      model?.predict(40 * HOUR)
    ).toBeCloseTo(20, 6);
  });

  test('applies exponential weighting correctly', () => {
    const data = prepareForecastData(
      createPoints([10, 20])
    );

    const model = fitExponentialSmoothing(
      data,
      0.3
    );

    expect(model?.level).toBeCloseTo(13, 6);
  });
});

describe('Model evaluation metrics', () => {
  test('returns zero error for perfect predictions', () => {
    const metrics = calculateModelMetrics(
      [10, 20, 30],
      [10, 20, 30]
    );

    expect(metrics.mae).toBe(0);
    expect(metrics.rmse).toBe(0);
    expect(metrics.r2).toBe(1);
  });

  test('calculates MAE and RMSE correctly', () => {
    const metrics = calculateModelMetrics(
      [10, 20, 30],
      [12, 18, 34]
    );

    expect(metrics.mae).toBeCloseTo(
      8 / 3,
      6
    );

    expect(metrics.rmse).toBeCloseTo(
      Math.sqrt(8),
      6
    );
  });

  test('handles constant actual values', () => {
    const metrics = calculateModelMetrics(
      [20, 20, 20],
      [20, 20, 20]
    );

    expect(metrics.r2).toBeNull();
  });

  test('uses chronological validation data', () => {
    const metrics = evaluateModel(
      prepareForecastData(increasingData),
      'linear'
    );

    expect(metrics.samples).toBe(6);
    expect(metrics.mae).toBeCloseTo(0, 6);
  });
});

describe('Automatic model selection', () => {
  test('selects the model with lower MAE', () => {
    const selected = selectBestModel({
      linear: {
        mae: 0.5,
        rmse: 0.7,
        r2: 0.95,
        samples: 10,
      },

      exponential: {
        mae: 2.5,
        rmse: 3,
        r2: 0.5,
        samples: 10,
      },
    });

    expect(selected).toBe('linear');
  });
});

describe('Forecast generation', () => {
  test.each([6, 12, 24])(
    'generates a %i-hour forecast',
    (hours) => {
      const result = generateForecast(
        increasingData,
        hours,
        'linear'
      );

      expect(result).not.toBeNull();
      expect(result?.points).toHaveLength(hours);

      expect(
        result?.forecastHours
      ).toBe(hours);
    }
  );

  test('selects linear regression for linear data', () => {
    const result = generateForecast(
      increasingData,
      6,
      'auto'
    );

    expect(result?.model).toBe('linear');
  });

  test('generates correct future measurements', () => {
    const result = generateForecast(
      increasingData,
      6,
      'linear'
    );

    expect(
      result?.latestValue
    ).toBeCloseTo(68, 6);

    expect(
      result?.predictedValue
    ).toBeCloseTo(80, 6);

    expect(result?.trend).toBe('increasing');
  });

  test('detects decreasing forecasts', () => {
    const result = generateForecast(
      decreasingData,
      6,
      'linear'
    );

    expect(result?.trend).toBe('decreasing');
  });

  test('detects stable forecasts', () => {
    const result = generateForecast(
      constantData,
      6,
      'exponential'
    );

    expect(result?.trend).toBe('stable');

    expect(
      result?.predictedValue
    ).toBeCloseTo(20, 6);
  });

  test('creates valid uncertainty bands', () => {
    const data = createPoints(
      Array.from(
        { length: 30 },
        (_, i) => 20 + i + Math.sin(i) * 2
      )
    );

    const result = generateForecast(
      data,
      6,
      'linear'
    );

    expect(result).not.toBeNull();

    for (const point of result?.points ?? []) {
      expect(point.lower).toBeLessThanOrEqual(
        point.value
      );

      expect(point.upper).toBeGreaterThanOrEqual(
        point.value
      );
    }
  });

  test.each(['velocitykmh', 'mm/h', ' M/S ', 'mph', 'mm/hr'])(
    'clips only the part of the forecast band below zero for %s',
    (unit) => {
      const data = createPoints([...Array(16).fill(0), 4, 0, 0, 0]);
      const raw = generateForecast(data, 6, 'exponential')!;
      const forecast = generateForecast(data, 6, 'exponential', unit)!;

      expect(forecast.points).toHaveLength(6);
      raw.points.forEach((point, i) => {
        expect(point.value).toBeGreaterThan(0);
        expect(point.lower).toBeLessThan(0);
        expect(forecast.points[i]).toEqual({ ...point, lower: 0 });
      });
    }
  );

  test('keeps a declining wind forecast and both limits ordered at zero', () => {
    const data = createPoints([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    const forecast = generateForecast(data, 6, 'linear', 'velocitykmh')!;

    expect(forecast.points).toHaveLength(6);
    for (const point of forecast.points) {
      expect(point.lower).toBe(0);
      expect(point.value).toBe(0);
      expect(point.upper).toBe(0);
    }
    expect(forecast.predictedValue).toBe(0);
    expect(forecast.change).toBe(-1);
  });

  test.each(['celsius', 'fahrenheit', 'custom'])(
    'preserves negative predictions and bands for %s',
    (unit) => {
      const data = createPoints([-1, -2, -1, -3, -2, -1, -3, -2, -1, -2]);
      const raw = generateForecast(data, 6, 'exponential')!;
      expect(raw.points[0].value).toBeLessThan(0);
      expect(raw.points[0].lower).toBeLessThan(raw.points[0].value);
      expect(generateForecast(data, 6, 'exponential', unit)).toEqual(raw);
    }
  );

  test('retains a positive lower estimate for wind speed', () => {
    const raw = generateForecast(increasingData, 6, 'linear')!;
    expect(raw.points[0].lower).toBeGreaterThan(0);
    expect(generateForecast(increasingData, 6, 'linear', 'velocitykmh')).toEqual(raw);
  });

  test('rejects insufficient historical data', () => {
    expect(
      generateForecast(
        createPoints([10, 12, 14]),
        6
      )
    ).toBeNull();
  });

  test('rejects empty datasets', () => {
    expect(
      generateForecast([], 6)
    ).toBeNull();
  });

  test('generates readable forecast insights', () => {
    const result = generateForecast(
      increasingData,
      6,
      'linear'
    );

    expect(result).not.toBeNull();

    if (result) {
      const insight = generateForecastInsight(
        result
      );

      expect(insight).toContain(
        'Linear Regression'
      );

      expect(insight).toContain(
        '6 hours'
      );

      expect(insight).toContain(
        'Validation MAE'
      );
    }
  });
});
