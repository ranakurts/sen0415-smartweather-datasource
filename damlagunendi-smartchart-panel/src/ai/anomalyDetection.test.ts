
import {
  detectAnomalies,
  calculateAnomalyRate,
  getAnomalySummary,
  Anomaly,
} from './anomalyDetection';

import { ChartPoint } from '../utils/dataProcessor';

const createPoints = (
  values: Array<number | null>
): ChartPoint[] =>
  values.map((value, index) => ({
    time: index * 1000,
    value,
  }));

const baseline = [9, 11, 9, 11, 10];

describe('Basic anomaly detection', () => {
  test('detects a sudden increase', () => {
    const points = createPoints([
      ...Array(24).fill(20),
      100,
    ]);

    const result = detectAnomalies(points);

    expect(result).toHaveLength(1);
    expect(result[0].direction).toBe('high');
    expect(result[0].value).toBe(100);
  });

  test('detects a sudden decrease', () => {
    const points = createPoints([
      ...Array(24).fill(20),
      -10,
    ]);

    const result = detectAnomalies(points);

    expect(result).toHaveLength(1);
    expect(result[0].direction).toBe('low');
  });

  test('does not flag constant measurements', () => {
    const points = createPoints(
      Array(100).fill(20)
    );

    expect(detectAnomalies(points)).toEqual([]);
  });

  test('handles an empty dataset', () => {
    expect(detectAnomalies([])).toEqual([]);
  });

  test('handles insufficient historical data', () => {
    expect(
      detectAnomalies(createPoints([10, 20, 100]))
    ).toEqual([]);
  });

  test('preserves anomaly timestamp', () => {
    const points = createPoints([
      ...Array(24).fill(10),
      100,
    ]);

    const result = detectAnomalies(points);

    expect(result[0].time).toBe(24000);
  });
});

describe('Z-score calculation', () => {
  test('calculates historical mean correctly', () => {
    const result = detectAnomalies(
      createPoints([...baseline, 14]),
      2.5,
      5
    );

    expect(result[0].expectedValue).toBe(10);
  });

  test('calculates standard deviation correctly', () => {
    const result = detectAnomalies(
      createPoints([...baseline, 14]),
      2.5,
      5
    );

    expect(
      result[0].standardDeviation
    ).toBeCloseTo(Math.sqrt(0.8), 6);
  });

  test('calculates positive Z-score correctly', () => {
    const result = detectAnomalies(
      createPoints([...baseline, 14]),
      2.5,
      5
    );

    expect(result[0].zScore).toBeCloseTo(
      4 / Math.sqrt(0.8),
      6
    );
  });

  test('calculates negative Z-score correctly', () => {
    const result = detectAnomalies(
      createPoints([...baseline, 6]),
      2.5,
      5
    );

    expect(result[0].zScore).toBeCloseTo(
      -4 / Math.sqrt(0.8),
      6
    );
  });

  test('handles positive infinity for constant history', () => {
    const result = detectAnomalies(
      createPoints([10, 10, 10, 10, 10, 30]),
      2.5,
      5
    );

    expect(result[0].zScore).toBe(Infinity);
  });

  test('handles negative infinity for constant history', () => {
    const result = detectAnomalies(
      createPoints([10, 10, 10, 10, 10, 0]),
      2.5,
      5
    );

    expect(result[0].zScore).toBe(-Infinity);
  });

  test('ignores negligible floating point differences', () => {
    const result = detectAnomalies(
      createPoints([
        10, 10, 10, 10, 10,
        10 + 1e-12,
      ]),
      2.5,
      5
    );

    expect(result).toHaveLength(0);
  });
});

describe('Anomaly severity classification', () => {
  test.each([
    [12.5, 'moderate'],
    [14, 'high'],
    [15, 'critical'],
  ])(
    'classifies measurement %f as %s',
    (value, severity) => {
      const result = detectAnomalies(
        createPoints([...baseline, value]),
        2.5,
        5
      );

      expect(result).toHaveLength(1);
      expect(result[0].severity).toBe(severity);
    }
  );
});

describe('Anomaly sensitivity', () => {
  test('detects more anomalies with a lower threshold', () => {
    const points = createPoints([
      ...baseline,
      12.5,
    ]);

    expect(
      detectAnomalies(points, 1.5, 5)
    ).toHaveLength(1);

    expect(
      detectAnomalies(points, 3.5, 5)
    ).toHaveLength(0);
  });

  test('clamps sensitivity to the minimum value', () => {
    const points = createPoints([...baseline, 12]);

    expect(
      detectAnomalies(points, -10, 5)
    ).toEqual(
      detectAnomalies(points, 1, 5)
    );
  });

  test('clamps sensitivity to the maximum value', () => {
    const points = createPoints([...baseline, 15]);

    expect(
      detectAnomalies(points, 100, 5)
    ).toEqual(
      detectAnomalies(points, 5, 5)
    );
  });

  test('uses default sensitivity for invalid values', () => {
    const points = createPoints([...baseline, 14]);

    expect(
      detectAnomalies(points, NaN, 5)
    ).toEqual(
      detectAnomalies(points, 2.5, 5)
    );
  });
});

describe('Historical window handling', () => {
  test('uses a minimum window size of five', () => {
    const points = createPoints([...baseline, 14]);

    expect(
      detectAnomalies(points, 2.5, 1)
    ).toEqual(
      detectAnomalies(points, 2.5, 5)
    );
  });

  test('rounds fractional window sizes down', () => {
    const points = createPoints([...baseline, 14]);

    expect(
      detectAnomalies(points, 2.5, 5.9)
    ).toEqual(
      detectAnomalies(points, 2.5, 5)
    );
  });

  test('uses default window size for NaN', () => {
    const points = createPoints([
      ...Array(24).fill(20),
      100,
    ]);

    expect(
      detectAnomalies(points, 2.5, NaN)
    ).toEqual(
      detectAnomalies(points, 2.5, 24)
    );
  });

  test('uses only previous measurements', () => {
    const result = detectAnomalies(
      createPoints([10, 10, 10, 10, 10, 100]),
      2.5,
      5
    );

    expect(result[0].expectedValue).toBe(10);
  });
});

describe('Invalid measurement handling', () => {
  test.each([null, NaN, Infinity, -Infinity])(
    'ignores invalid current value %s',
    (value) => {
      const points = createPoints([
        ...baseline,
        value,
      ]);

      expect(
        detectAnomalies(points, 2.5, 5)
      ).toEqual([]);
    }
  );

  test('ignores insufficient valid historical values', () => {
    const points = createPoints([
      10, null, 10, null, 10, 100,
    ]);

    expect(
      detectAnomalies(points, 2.5, 5)
    ).toEqual([]);
  });

  test('detects anomalies with sufficient valid history', () => {
    const points = createPoints([
      10, 10, null, 10,
      10, 10, null, 10,
      100,
    ]);

    expect(
      detectAnomalies(points, 2.5, 8)
    ).toHaveLength(1);
  });
});

describe('Anomaly rate calculation', () => {
  const points = createPoints([
    ...baseline,
    15,
  ]);

  const anomalies = detectAnomalies(
    points,
    2.5,
    5
  );

  test('calculates anomaly percentage', () => {
    expect(
      calculateAnomalyRate(anomalies, points)
    ).toBeCloseTo(100 / 6, 6);
  });

  test('returns zero for an empty dataset', () => {
    expect(
      calculateAnomalyRate([], [])
    ).toBe(0);
  });

  test('returns zero when no anomalies exist', () => {
    expect(
      calculateAnomalyRate([], points)
    ).toBe(0);
  });

  test('excludes invalid values from denominator', () => {
    const extended = [
      ...points,
      { time: 6000, value: null },
      { time: 7000, value: NaN },
    ];

    expect(
      calculateAnomalyRate(anomalies, extended)
    ).toBeCloseTo(100 / 6, 6);
  });
});

describe('Anomaly summary', () => {
  const createAnomaly = (
    direction: Anomaly['direction'],
    severity: Anomaly['severity']
  ): Anomaly => ({
    time: 0,
    value: direction === 'high' ? 15 : 5,
    expectedValue: 10,
    standardDeviation: 1,
    zScore: direction === 'high' ? 5 : -5,
    direction,
    severity,
  });

  test('summarizes anomaly directions and severity', () => {
    const anomalies = [
      createAnomaly('high', 'moderate'),
      createAnomaly('low', 'high'),
      createAnomaly('high', 'critical'),
    ];

    expect(getAnomalySummary(anomalies)).toEqual({
      total: 3,
      high: 2,
      low: 1,
      moderate: 1,
      severe: 1,
      critical: 1,
    });
  });

  test('handles an empty anomaly summary', () => {
    expect(getAnomalySummary([])).toEqual({
      total: 0,
      high: 0,
      low: 0,
      moderate: 0,
      severe: 0,
      critical: 0,
    });
  });
});
