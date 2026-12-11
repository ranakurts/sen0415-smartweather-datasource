
import {
  processData,
  parseSeriesUnitMapping,
  applySeriesUnits,
  calculateStatistics,
  ChartPoint,
} from './dataProcessor';

import {
  DataFrame,
  FieldType,
} from '@grafana/data';

const createFrame = (
  times: number[],
  values: Array<number | null>
): DataFrame => ({
  name: 'Temperature',
  refId: 'A',
  length: times.length,
  fields: [
    {
      name: 'Time',
      type: FieldType.time,
      config: {},
      values: times,
    },
    {
      name: 'Value',
      type: FieldType.number,
      config: { unit: 'celsius' },
      values,
    },
  ],
});

const createPoints = (
  values: Array<number | null>
): ChartPoint[] =>
  values.map((value, index) => ({
    time: index * 1000,
    value,
  }));

describe('Grafana DataFrame processing', () => {
  test('converts a DataFrame into chart series', () => {
    const result = processData([
      createFrame(
        [0, 1000, 2000],
        [10, 20, 30]
      ),
    ]);

    expect(result).toHaveLength(1);

    expect(result[0].points).toEqual([
      { time: 0, value: 10 },
      { time: 1000, value: 20 },
      { time: 2000, value: 30 },
    ]);
  });

  test('preserves measurement unit', () => {
    const result = processData([
      createFrame([0], [25]),
    ]);

    expect(result[0].unit).toBe('celsius');
  });

  test('uses frame name for a single numeric field', () => {
    const result = processData([
      createFrame([0], [25]),
    ]);

    expect(result[0].name).toBe('Temperature');
  });

  test('generates deterministic series identifiers', () => {
    const result = processData([
      createFrame([0], [25]),
    ]);

    expect(result[0].id).toBe('A-0-0');
  });

  test('preserves original numeric field', () => {
    const frame = createFrame([0], [25]);

    const result = processData([frame]);

    expect(result[0].field).toBe(frame.fields[1]);
  });

  test('handles an empty frame array', () => {
    expect(processData([])).toEqual([]);
  });

  test('ignores frames without time fields', () => {
    const frame = createFrame([0], [25]);

    frame.fields = [frame.fields[1]];

    expect(processData([frame])).toEqual([]);
  });

  test('ignores frames without numeric fields', () => {
    const frame = createFrame([0], [25]);

    frame.fields = [frame.fields[0]];

    expect(processData([frame])).toEqual([]);
  });

  test('handles empty measurements', () => {
    const result = processData([
      createFrame([], []),
    ]);

    expect(result[0].points).toEqual([]);
  });

  test('sorts measurements chronologically', () => {
    const result = processData([
      createFrame(
        [3000, 1000, 2000],
        [30, 10, 20]
      ),
    ]);

    expect(result[0].points).toEqual([
      { time: 1000, value: 10 },
      { time: 2000, value: 20 },
      { time: 3000, value: 30 },
    ]);
  });
});

describe('Missing and invalid measurements', () => {
  test('preserves null values', () => {
    const result = processData([
      createFrame(
        [0, 1000, 2000],
        [10, null, 30]
      ),
    ]);

    expect(result[0].points[1].value).toBeNull();
  });

  test.each([NaN, Infinity, -Infinity])(
    'converts invalid measurement %s into null',
    (invalid) => {
      const result = processData([
        createFrame([0], [invalid]),
      ]);

      expect(result[0].points[0].value).toBeNull();
    }
  );

  test.each([NaN, Infinity, -Infinity])(
    'skips invalid timestamp %s',
    (invalid) => {
      const result = processData([
        createFrame(
          [0, invalid, 2000],
          [10, 20, 30]
        ),
      ]);

      expect(result[0].points).toHaveLength(2);
    }
  );

  test('handles missing trailing measurements', () => {
    const result = processData([
      createFrame([0, 1000, 2000], [10]),
    ]);

    expect(
      result[0].points.map((point) => point.value)
    ).toEqual([10, null, null]);
  });

  test('preserves zero measurements', () => {
    const result = processData([
      createFrame([0], [0]),
    ]);

    expect(result[0].points[0].value).toBe(0);
  });

  test('preserves negative measurements', () => {
    const result = processData([
      createFrame([0], [-25]),
    ]);

    expect(result[0].points[0].value).toBe(-25);
  });
});

describe('Multiple data series', () => {
  test('processes multiple frames', () => {
    const temperature = createFrame(
      [0, 1000],
      [25, 26]
    );

    const humidity = createFrame(
      [0, 1000],
      [60, 70]
    );

    humidity.name = 'Humidity';
    humidity.refId = 'B';
    humidity.fields[1].config.unit = 'percent';

    const result = processData([
      temperature,
      humidity,
    ]);

    expect(result).toHaveLength(2);
    expect(result[1].name).toBe('Humidity');
    expect(result[1].unit).toBe('percent');
    expect(result[1].id).toBe('B-1-0');
  });

  test('processes multiple numeric fields', () => {
    const frame = createFrame(
      [0, 1000],
      [25, 26]
    );

    frame.name = 'Weather';

    frame.fields[1].name = 'Temperature';

    frame.fields.push({
      name: 'Humidity',
      type: FieldType.number,
      config: { unit: 'percent' },
      values: [60, 70],
    });

    const result = processData([frame]);

    expect(result).toHaveLength(2);

    expect(result.map((item) => item.name))
      .toEqual([
        'Weather - Temperature',
        'Weather - Humidity',
      ]);
  });

  test('prioritizes configured display name', () => {
    const frame = createFrame([0], [25]);

    frame.fields[1].config.displayName =
      'Outdoor Temperature';

    expect(
      processData([frame])[0].name
    ).toBe('Outdoor Temperature');
  });

  test('falls back to field name', () => {
    const frame = createFrame([0], [25]);

    delete frame.name;

    expect(
      processData([frame])[0].name
    ).toBe('Value');
  });

  test('handles unavailable measurement units', () => {
    const frame = createFrame([0], [25]);

    frame.fields[1].config = {};

    expect(
      processData([frame])[0].unit
    ).toBe('');
  });

  test('handles unavailable reference IDs', () => {
    const frame = createFrame([0], [25]);

    delete frame.refId;

    expect(
      processData([frame])[0].id
    ).toBe('series-0-0');
  });

  test('ignores string fields', () => {
    const frame = createFrame([0], [25]);

    frame.fields.push({
      name: 'Status',
      type: FieldType.string,
      config: {},
      values: ['Normal'],
    });

    expect(processData([frame])).toHaveLength(1);
  });
});

describe('Statistical calculations', () => {
  test('calculates minimum value', () => {
    expect(
      calculateStatistics(
        createPoints([30, 10, 20])
      ).min
    ).toBe(10);
  });

  test('calculates maximum value', () => {
    expect(
      calculateStatistics(
        createPoints([30, 10, 20])
      ).max
    ).toBe(30);
  });

  test('calculates average value', () => {
    expect(
      calculateStatistics(
        createPoints([10, 20, 30])
      ).average
    ).toBe(20);
  });

  test('returns latest valid measurement', () => {
    expect(
      calculateStatistics(
        createPoints([10, 20, 30, null])
      ).latest
    ).toBe(30);
  });

  test('counts valid measurements', () => {
    expect(
      calculateStatistics(
        createPoints([10, null, 20])
      ).count
    ).toBe(2);
  });

  test('counts missing measurements', () => {
    expect(
      calculateStatistics(
        createPoints([10, null, 20, null])
      ).missingCount
    ).toBe(2);
  });

  test('excludes missing values from average', () => {
    expect(
      calculateStatistics(
        createPoints([10, null, 30])
      ).average
    ).toBe(20);
  });

  test('handles negative measurements', () => {
    const result = calculateStatistics(
      createPoints([-30, -20, -10])
    );

    expect(result.min).toBe(-30);
    expect(result.max).toBe(-10);
    expect(result.average).toBe(-20);
  });

  test('handles constant measurements', () => {
    const result = calculateStatistics(
      createPoints([25, 25, 25])
    );

    expect(result.min).toBe(25);
    expect(result.max).toBe(25);
    expect(result.average).toBe(25);
  });

  test('handles zero measurements', () => {
    const result = calculateStatistics(
      createPoints([0, 0, 0])
    );

    expect(result.average).toBe(0);
    expect(result.count).toBe(3);
  });

  test('handles decimal measurements', () => {
    expect(
      calculateStatistics(
        createPoints([1.5, 2.5, 3.5])
      ).average
    ).toBeCloseTo(2.5);
  });

  test('handles a single measurement', () => {
    expect(
      calculateStatistics(createPoints([25]))
    ).toEqual({
      min: 25,
      max: 25,
      average: 25,
      latest: 25,
      count: 1,
      missingCount: 0,
    });
  });

  test('handles empty datasets', () => {
    expect(calculateStatistics([])).toEqual({
      min: null,
      max: null,
      average: null,
      latest: null,
      count: 0,
      missingCount: 0,
    });
  });

  test('handles completely missing datasets', () => {
    expect(
      calculateStatistics(
        createPoints([null, null, null])
      )
    ).toEqual({
      min: null,
      max: null,
      average: null,
      latest: null,
      count: 0,
      missingCount: 3,
    });
  });
});


describe('Non-finite statistical measurements', () => {
  test.each([NaN, Infinity, -Infinity])(
    'excludes invalid value %s from statistics',
    (invalid) => {
      const result = calculateStatistics(
        createPoints([10, invalid, 30])
      );

      expect(result).toEqual({
        min: 10,
        max: 30,
        average: 20,
        latest: 30,
        count: 2,
        missingCount: 1,
      });
    }
  );

  test('handles completely invalid measurements', () => {
    expect(
      calculateStatistics(
        createPoints([NaN, Infinity, -Infinity])
      )
    ).toEqual({
      min: null,
      max: null,
      average: null,
      latest: null,
      count: 0,
      missingCount: 3,
    });
  });

  test('returns the latest finite measurement', () => {
    expect(
      calculateStatistics(
        createPoints([10, 20, NaN, Infinity])
      ).latest
    ).toBe(20);
  });

  test('handles mixed missing and invalid measurements', () => {
    expect(
      calculateStatistics(
        createPoints([null, NaN, 20, Infinity, 40])
      )
    ).toEqual({
      min: 20,
      max: 40,
      average: 30,
      latest: 40,
      count: 2,
      missingCount: 3,
    });
  });
});

describe('Explicit series unit mapping', () => {

  test('parses multiple configured units', () => {
    const result = parseSeriesUnitMapping(
      'Temperature=celsius; Humidity=percent'
    );

    expect(result.get('temperature')).toBe('celsius');
    expect(result.get('humidity')).toBe('percent');
  });

  test('handles spaces and case differences', () => {
    const result = parseSeriesUnitMapping(
      ' TEMPERATURE = CELSIUS '
    );

    expect(result.get('temperature')).toBe('celsius');
  });

  test('ignores unsupported unit mappings', () => {
    const result = parseSeriesUnitMapping(
      'Temperature=invalid; Broken; Humidity=percent'
    );

    expect(result.size).toBe(1);
    expect(result.get('humidity')).toBe('percent');
  });

  test('preserves datasource units', () => {
    const series = processData([
      createFrame([0], [25]),
    ]);

    const result = applySeriesUnits(
      series,
      'Temperature=fahrenheit'
    );

    expect(result[0].unit).toBe('celsius');
  });

  test('uses explicit mapping for missing units', () => {
    const frame = createFrame([0], [25]);

    frame.fields[1].config = {};

    const result = applySeriesUnits(
      processData([frame]),
      'Temperature=celsius'
    );

    expect(result[0].unit).toBe('celsius');
    expect(result[0].field.config.unit).toBe('celsius');
  });

  test('assigns different units to multiple fields', () => {
    const frame = createFrame([0], [25]);

    frame.fields[1].name = 'Temperature';
    frame.fields[1].config = {};

    frame.fields.push({
      name: 'Humidity',
      type: FieldType.number,
      config: {},
      values: [77],
    });

    const result = applySeriesUnits(
      processData([frame]),
      'Temperature=celsius; Humidity=percent'
    );

    expect(result.map((item) => item.unit))
      .toEqual(['celsius', 'percent']);
  });

  test('uses single series fallback unit', () => {
    const frame = createFrame([0], [77]);

    frame.fields[1].config = {};

    const result = applySeriesUnits(
      processData([frame]),
      '',
      'percent'
    );

    expect(result[0].unit).toBe('percent');
  });

  test('does not apply single fallback to multiple series', () => {
    const first = createFrame([0], [25]);
    const second = createFrame([0], [77]);

    first.fields[1].config = {};
    second.fields[1].config = {};

    const result = applySeriesUnits(
      processData([first, second]),
      '',
      'celsius'
    );

    expect(result.map((item) => item.unit))
      .toEqual(['', '']);
  });

  test('preserves original field configuration', () => {
    const frame = createFrame([0], [25]);

    frame.fields[1].config = {};

    const series = processData([frame]);

    const result = applySeriesUnits(
      series,
      'Temperature=celsius'
    );

    expect(series[0].unit).toBe('');
    expect(frame.fields[1].config.unit).toBeUndefined();
    expect(result[0].field).not.toBe(frame.fields[1]);
  });

  test('does not guess units from measurement names', () => {
    const frame = createFrame([0], [25]);

    frame.fields[1].config = {};

    const result = applySeriesUnits(
      processData([frame])
    );

    expect(result[0].unit).toBe('');
  });

});
