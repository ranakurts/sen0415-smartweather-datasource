
import {
  calculateMovingAverage,
  calculateExponentialMovingAverage,
} from './movingAverage';

import { ChartPoint } from '../utils/dataProcessor';

const createPoints = (
  values: Array<number | null>
): ChartPoint[] =>
  values.map((value, index) => ({
    time: index * 1000,
    value,
  }));

describe('Simple Moving Average', () => {
  test('calculates a three-point moving average', () => {
    const result = calculateMovingAverage(
      createPoints([10, 20, 30, 40, 50]),
      3
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([
      null, null, 20, 30, 40,
    ]);
  });

  test('calculates a two-point moving average', () => {
    const result = calculateMovingAverage(
      createPoints([10, 20, 30, 40]),
      2
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([
      null, 15, 25, 35,
    ]);
  });

  test('preserves constant values', () => {
    const result = calculateMovingAverage(
      createPoints([20, 20, 20, 20, 20]),
      3
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([
      null, null, 20, 20, 20,
    ]);
  });

  test('calculates negative measurements', () => {
    const result = calculateMovingAverage(
      createPoints([-10, -20, -30]),
      2
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([
      null, -15, -25,
    ]);
  });

  test('handles zero values correctly', () => {
    const result = calculateMovingAverage(
      createPoints([0, 10, 0, 20]),
      2
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([
      null, 5, 5, 10,
    ]);
  });

  test('handles decimal measurements', () => {
    const result = calculateMovingAverage(
      createPoints([1.5, 2.5, 3.5]),
      2
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([
      null, 2, 3,
    ]);
  });

  test('preserves timestamps', () => {
    const points = createPoints([10, 20, 30]);

    const result = calculateMovingAverage(
      points,
      2
    );

    expect(
      result.map((point) => point.time)
    ).toEqual(
      points.map((point) => point.time)
    );
  });

  test('preserves dataset length', () => {
    const points = createPoints([10, 20, 30]);

    expect(
      calculateMovingAverage(points, 2)
    ).toHaveLength(points.length);
  });

  test('handles empty input', () => {
    expect(calculateMovingAverage([])).toEqual([]);
  });

  test('handles a window larger than the dataset', () => {
    const result = calculateMovingAverage(
      createPoints([10, 20, 30]),
      10
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([null, null, null]);
  });
});

describe('SMA missing measurement handling', () => {
  test('excludes null values from the average', () => {
    const result = calculateMovingAverage(
      createPoints([10, null, 30]),
      3
    );

    expect(result[2].value).toBe(20);
  });

  test('preserves missing current measurements', () => {
    const result = calculateMovingAverage(
      createPoints([10, 20, null]),
      3
    );

    expect(result[2].value).toBeNull();
  });

  test('handles completely missing measurements', () => {
    const result = calculateMovingAverage(
      createPoints([null, null, null]),
      2
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([null, null, null]);
  });

  test('correctly removes old values from the window', () => {
    const result = calculateMovingAverage(
      createPoints([10, null, 30, 40, 50]),
      3
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([
      null, null, 20, 35, 40,
    ]);
  });
});

describe('SMA window validation', () => {
  const points = createPoints([
    10, 20, 30, 40, 50, 60,
  ]);

  test('uses default window size of five', () => {
    expect(
      calculateMovingAverage(points)
    ).toEqual(
      calculateMovingAverage(points, 5)
    );
  });

  test('clamps small windows to two', () => {
    expect(
      calculateMovingAverage(points, 0)
    ).toEqual(
      calculateMovingAverage(points, 2)
    );
  });

  test('rounds fractional window sizes down', () => {
    expect(
      calculateMovingAverage(points, 3.9)
    ).toEqual(
      calculateMovingAverage(points, 3)
    );
  });

  test('handles invalid window sizes', () => {
    expect(
      calculateMovingAverage(points, NaN)
    ).toEqual(
      calculateMovingAverage(points, 5)
    );
  });
});

describe('Exponential Moving Average', () => {
  test('starts with the first valid measurement', () => {
    const result = calculateExponentialMovingAverage(
      createPoints([10, 20, 30]),
      3
    );

    expect(result[0].value).toBe(10);
  });

  test('calculates EMA with alpha 0.5', () => {
    const result = calculateExponentialMovingAverage(
      createPoints([10, 20, 30, 40]),
      3
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([
      10, 15, 22.5, 31.25,
    ]);
  });

  test('preserves constant measurements', () => {
    const result = calculateExponentialMovingAverage(
      createPoints([20, 20, 20]),
      3
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([20, 20, 20]);
  });

  test('calculates negative measurements', () => {
    const result = calculateExponentialMovingAverage(
      createPoints([-10, -20, -30]),
      3
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([
      -10, -15, -22.5,
    ]);
  });

  test('gives more weight to recent measurements', () => {
    const points = createPoints([10, 100]);

    const fast = calculateExponentialMovingAverage(
      points,
      2
    );

    const slow = calculateExponentialMovingAverage(
      points,
      10
    );

    expect(fast[1].value!).toBeGreaterThan(
      slow[1].value!
    );
  });

  test('handles an empty dataset', () => {
    expect(
      calculateExponentialMovingAverage([])
    ).toEqual([]);
  });

  test('preserves timestamps and dataset length', () => {
    const points = createPoints([10, 20, 30]);

    const result = calculateExponentialMovingAverage(
      points,
      3
    );

    expect(result).toHaveLength(points.length);

    expect(
      result.map((point) => point.time)
    ).toEqual(
      points.map((point) => point.time)
    );
  });
});

describe('EMA missing measurement handling', () => {
  test('skips null values while preserving EMA state', () => {
    const result = calculateExponentialMovingAverage(
      createPoints([10, null, 30]),
      3
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([
      10, null, 20,
    ]);
  });

  test('waits for the first valid measurement', () => {
    const result = calculateExponentialMovingAverage(
      createPoints([null, null, 20, 30]),
      3
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([
      null, null, 20, 25,
    ]);
  });

  test('handles completely missing datasets', () => {
    const result = calculateExponentialMovingAverage(
      createPoints([null, null, null]),
      3
    );

    expect(
      result.map((point) => point.value)
    ).toEqual([null, null, null]);
  });
});

describe('EMA window validation', () => {
  const points = createPoints([10, 20, 30, 40]);

  test('uses the default window size', () => {
    expect(
      calculateExponentialMovingAverage(points)
    ).toEqual(
      calculateExponentialMovingAverage(points, 5)
    );
  });

  test('clamps window size to two', () => {
    expect(
      calculateExponentialMovingAverage(points, 0)
    ).toEqual(
      calculateExponentialMovingAverage(points, 2)
    );
  });

  test('rounds fractional window sizes down', () => {
    expect(
      calculateExponentialMovingAverage(points, 3.9)
    ).toEqual(
      calculateExponentialMovingAverage(points, 3)
    );
  });

  test('handles invalid window sizes', () => {
    expect(
      calculateExponentialMovingAverage(points, NaN)
    ).toEqual(
      calculateExponentialMovingAverage(points, 5)
    );
  });
});


describe('Invalid numerical measurement handling', () => {
  test.each([NaN, Infinity, -Infinity])(
    'SMA excludes invalid value %s',
    (invalid) => {
      const result = calculateMovingAverage(
        createPoints([10, invalid, 30, 40, 50]),
        3
      );

      expect(
        result.map((point) => point.value)
      ).toEqual([
        null, null, 20, 35, 40,
      ]);
    }
  );

  test.each([NaN, Infinity, -Infinity])(
    'SMA preserves gaps for invalid current value %s',
    (invalid) => {
      const result = calculateMovingAverage(
        createPoints([10, 20, invalid, 40]),
        3
      );

      expect(result[2].value).toBeNull();
      expect(result[3].value).toBe(30);
    }
  );

  test.each([NaN, Infinity, -Infinity])(
    'EMA preserves state after invalid value %s',
    (invalid) => {
      const result =
        calculateExponentialMovingAverage(
          createPoints([10, invalid, 30]),
          3
        );

      expect(
        result.map((point) => point.value)
      ).toEqual([
        10, null, 20,
      ]);
    }
  );

  test('EMA waits for a valid initial value', () => {
    const result =
      calculateExponentialMovingAverage(
        createPoints([NaN, Infinity, 20, 30]),
        3
      );

    expect(
      result.map((point) => point.value)
    ).toEqual([
      null, null, 20, 25,
    ]);
  });
});
