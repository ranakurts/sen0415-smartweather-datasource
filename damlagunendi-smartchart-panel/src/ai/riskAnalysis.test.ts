
import {
  identifyMetric,
  normalizeMeasurement,
  getRiskLevel,
  evaluateMetricRisk,
  calculateOverallRisk,
  analyzeEnvironmentalRisk,
  generateRiskInsights,
} from './riskAnalysis';

describe('Environmental metric identification', () => {
  test.each([
    ['Temperature', 'celsius', 'temperature'],
    ['temperature', 'fahrenheit', 'temperature'],
    ['Humidity', 'percent', 'humidity'],
    ['Wind speed', 'velocitykmh', 'wind'],
    ['wind_speed', 'velocityms', 'wind'],
    ['Precipitation', 'mm/h', 'precipitation'],
    ['Rainfall', 'mm/h', 'precipitation'],
    ['A-series', '', 'unknown'],
  ])(
    'identifies %s with unit %s as %s',
    (name, unit, expected) => {
      expect(
        identifyMetric(name, unit)
      ).toBe(expected);
    }
  );
});

describe('Environmental unit normalization', () => {
  test('preserves Celsius measurements', () => {
    expect(
      normalizeMeasurement(
        'temperature',
        32,
        'celsius'
      )
    ).toEqual({
      value: 32,
      unit: '°C',
    });
  });

  test('converts Fahrenheit to Celsius', () => {
    const result = normalizeMeasurement(
      'temperature',
      86,
      'fahrenheit'
    );

    expect(result?.value).toBeCloseTo(30, 6);
    expect(result?.unit).toBe('°C');
  });

  test('converts Kelvin to Celsius', () => {
    const result = normalizeMeasurement(
      'temperature',
      303.15,
      'kelvin'
    );

    expect(result?.value).toBeCloseTo(30, 6);
  });

  test('converts fractional humidity to percentage', () => {
    expect(
      normalizeMeasurement(
        'humidity',
        0.75,
        'percentunit'
      )
    ).toEqual({
      value: 75,
      unit: '%',
    });
  });

  test('converts meters per second to kilometers per hour', () => {
    expect(
      normalizeMeasurement(
        'wind',
        10,
        'velocityms'
      )
    ).toEqual({
      value: 36,
      unit: 'km/h',
    });
  });

  test('converts miles per hour correctly', () => {
    const result = normalizeMeasurement(
      'wind',
      10,
      'mph'
    );

    expect(result?.value).toBeCloseTo(
      16.09344,
      5
    );
  });

  test('converts knots to kilometers per hour', () => {
    const result = normalizeMeasurement(
      'wind',
      10,
      'knots'
    );

    expect(result?.value).toBeCloseTo(18.52, 5);
  });

  test('converts inches per hour to millimeters per hour', () => {
    const result = normalizeMeasurement(
      'precipitation',
      2,
      'in/h'
    );

    expect(result?.value).toBeCloseTo(50.8, 5);
  });

  test('rejects humidity above 100 percent', () => {
    expect(
      normalizeMeasurement(
        'humidity',
        110,
        'percent'
      )
    ).toBeNull();
  });

  test('rejects negative wind speed', () => {
    expect(
      normalizeMeasurement(
        'wind',
        -5,
        'velocitykmh'
      )
    ).toBeNull();
  });

  test('rejects negative precipitation', () => {
    expect(
      normalizeMeasurement(
        'precipitation',
        -2,
        'mm/h'
      )
    ).toBeNull();
  });

  test('rejects temperatures below absolute zero', () => {
    expect(
      normalizeMeasurement(
        'temperature',
        -300,
        'celsius'
      )
    ).toBeNull();
  });

  test('rejects invalid numerical values', () => {
    expect(
      normalizeMeasurement(
        'temperature',
        NaN,
        'celsius'
      )
    ).toBeNull();
  });

  test('rejects infinite measurements', () => {
    expect(
      normalizeMeasurement(
        'temperature',
        Infinity,
        'celsius'
      )
    ).toBeNull();
  });

  test('rejects unsupported units', () => {
    expect(
      normalizeMeasurement(
        'temperature',
        32,
        'unknown'
      )
    ).toBeNull();
  });
});

describe('Risk level classification', () => {
  test.each([
    [0, 'low'],
    [34, 'low'],
    [35, 'moderate'],
    [64, 'moderate'],
    [65, 'high'],
    [84, 'high'],
    [85, 'critical'],
    [100, 'critical'],
  ])(
    'classifies score %i as %s',
    (score, expected) => {
      expect(getRiskLevel(score)).toBe(expected);
    }
  );
});

describe('Temperature risk analysis', () => {
  test.each([
    [22, 10, 'low'],
    [32, 50, 'moderate'],
    [37, 75, 'high'],
    [43, 95, 'critical'],
    [0, 50, 'moderate'],
    [-15, 75, 'high'],
    [-25, 95, 'critical'],
  ])(
    'evaluates %i Celsius as score %i and %s risk',
    (value, score, level) => {
      const result = evaluateMetricRisk(
        'Temperature',
        'celsius',
        value
      );

      expect(result).not.toBeNull();
      expect(result?.score).toBe(score);
      expect(result?.level).toBe(level);
    }
  );
});

describe('Humidity risk analysis', () => {
  test.each([
    [50, 10, 'low'],
    [75, 35, 'moderate'],
    [90, 50, 'moderate'],
    [98, 70, 'high'],
    [5, 70, 'high'],
  ])(
    'evaluates %i percent humidity',
    (value, score, level) => {
      const result = evaluateMetricRisk(
        'Humidity',
        'percent',
        value
      );

      expect(result?.score).toBe(score);
      expect(result?.level).toBe(level);
    }
  );
});

describe('Wind speed risk analysis', () => {
  test.each([
    [15, 10, 'low'],
    [30, 35, 'moderate'],
    [45, 55, 'moderate'],
    [70, 80, 'high'],
    [110, 95, 'critical'],
  ])(
    'evaluates %i kilometers per hour',
    (value, score, level) => {
      const result = evaluateMetricRisk(
        'Wind speed',
        'velocitykmh',
        value
      );

      expect(result?.score).toBe(score);
      expect(result?.level).toBe(level);
    }
  );
});

describe('Precipitation risk analysis', () => {
  test.each([
    [0, 5, 'low'],
    [3, 35, 'moderate'],
    [8, 50, 'moderate'],
    [20, 75, 'high'],
    [35, 95, 'critical'],
  ])(
    'evaluates %i millimeters per hour',
    (value, score, level) => {
      const result = evaluateMetricRisk(
        'Precipitation',
        'mm/h',
        value
      );

      expect(result?.score).toBe(score);
      expect(result?.level).toBe(level);
    }
  );
});

describe('Overall environmental risk', () => {
  test('returns null when no risks are available', () => {
    expect(
      calculateOverallRisk([])
    ).toBeNull();
  });

  test('uses the highest individual risk score', () => {
    const report = analyzeEnvironmentalRisk([
      {
        name: 'Temperature',
        unit: 'celsius',
        value: 43,
      },
      {
        name: 'Humidity',
        unit: 'percent',
        value: 50,
      },
      {
        name: 'Wind speed',
        unit: 'velocitykmh',
        value: 15,
      },
    ]);

    expect(report.currentScore).toBe(95);
    expect(report.currentLevel).toBe('critical');
    expect(report.evaluatedMetrics).toBe(3);
  });

  test('ignores unsupported measurements', () => {
    const report = analyzeEnvironmentalRisk([
      {
        name: 'A-series',
        unit: '',
        value: 50,
      },
    ]);

    expect(report.currentScore).toBeNull();
    expect(report.evaluatedMetrics).toBe(0);
    expect(report.ignoredMetrics).toContain(
      'A-series'
    );
  });

  test('handles an empty dataset', () => {
    const report = analyzeEnvironmentalRisk([]);

    expect(report.currentScore).toBeNull();
    expect(report.predictedScore).toBeNull();
    expect(report.evaluatedMetrics).toBe(0);
  });
});

describe('Forecast environmental risk', () => {
  test('detects an increasing risk score', () => {
    const report = analyzeEnvironmentalRisk([
      {
        name: 'Temperature',
        unit: 'celsius',
        value: 32,
        predictedValue: 37,
      },
    ]);

    expect(report.currentScore).toBe(50);
    expect(report.predictedScore).toBe(75);
    expect(report.riskChange).toBe(25);
    expect(report.predictedLevel).toBe('high');
  });

  test('detects a decreasing risk score', () => {
    const report = analyzeEnvironmentalRisk([
      {
        name: 'Temperature',
        unit: 'celsius',
        value: 37,
        predictedValue: 22,
      },
    ]);

    expect(report.currentScore).toBe(75);
    expect(report.predictedScore).toBe(10);
    expect(report.riskChange).toBe(-65);
  });

  test('detects unchanged risk scores', () => {
    const report = analyzeEnvironmentalRisk([
      {
        name: 'Temperature',
        unit: 'celsius',
        value: 32,
        predictedValue: 33,
      },
    ]);

    expect(report.currentScore).toBe(50);
    expect(report.predictedScore).toBe(50);
    expect(report.riskChange).toBe(0);
  });

  test('handles unavailable forecasts', () => {
    const report = analyzeEnvironmentalRisk([
      {
        name: 'Temperature',
        unit: 'celsius',
        value: 32,
      },
    ]);

    expect(report.predictedScore).toBeNull();
    expect(report.riskChange).toBeNull();
  });

  test('rejects invalid forecast values', () => {
    const report = analyzeEnvironmentalRisk([
      {
        name: 'Humidity',
        unit: 'percent',
        value: 80,
        predictedValue: 150,
      },
    ]);

    expect(report.currentScore).toBe(35);
    expect(report.predictedScore).toBeNull();
  });

  test('compares only metrics with available forecasts', () => {
    const report = analyzeEnvironmentalRisk([
      {
        name: 'Temperature',
        unit: 'celsius',
        value: 22,
        predictedValue: 32,
      },
      {
        name: 'Wind speed',
        unit: 'velocitykmh',
        value: 110,
      },
    ]);

    expect(report.currentScore).toBe(95);
    expect(report.predictedScore).toBe(50);
    expect(report.riskChange).toBe(40);
  });
});

describe('Automatic environmental insights', () => {
  test('generates an explanation for missing data', () => {
    const insights = generateRiskInsights([], []);

    expect(insights.join(' ')).toContain(
      'No supported environmental measurements'
    );
  });

  test('identifies the highest-risk measurement', () => {
    const report = analyzeEnvironmentalRisk([
      {
        name: 'Temperature',
        unit: 'celsius',
        value: 43,
      },
    ]);

    expect(report.insights.join(' ')).toContain(
      'highest current risk score'
    );
  });

  test('includes the educational risk disclaimer', () => {
    const report = analyzeEnvironmentalRisk([
      {
        name: 'Temperature',
        unit: 'celsius',
        value: 32,
      },
    ]);

    expect(report.insights.join(' ')).toContain(
      'not official meteorological warnings'
    );
  });
});
