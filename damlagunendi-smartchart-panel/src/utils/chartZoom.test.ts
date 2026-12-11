
import {
  clamp,
  getFullTimeRange,
  createZoomRange,
  filterSeriesByRange,
  isValidZoomRange,
  getZoomPercentage,
  formatZoomRange,
} from './chartZoom';

import { ChartSeries } from './dataProcessor';
import { FieldType } from '@grafana/data';

const createSeries = (
  values: Array<number | null>,
  id = 'temperature'
): ChartSeries => ({
  id,
  name: id,
  unit: 'celsius',
  field: {
    name: id,
    type: FieldType.number,
    config: {},
    values,
  },
  points: values.map((value, index) => ({
    time: index * 1000,
    value,
  })),
});

describe('Value clamping', () => {
  test('preserves values inside boundaries', () => {
    expect(clamp(50, 0, 100)).toBe(50);
  });

  test('clamps values below minimum', () => {
    expect(clamp(-10, 0, 100)).toBe(0);
  });

  test('clamps values above maximum', () => {
    expect(clamp(150, 0, 100)).toBe(100);
  });

  test('preserves boundary values', () => {
    expect(clamp(0, 0, 100)).toBe(0);
    expect(clamp(100, 0, 100)).toBe(100);
  });
});

describe('Full time range', () => {
  test('calculates full available range', () => {
    expect(
      getFullTimeRange([
        createSeries([10, 20, 30, 40]),
      ])
    ).toEqual({
      from: 0,
      to: 3000,
    });
  });

  test('combines multiple series', () => {
    expect(
      getFullTimeRange([
        createSeries([10, 20]),
        createSeries([10, 20, 30, 40], 'humidity'),
      ])
    ).toEqual({
      from: 0,
      to: 3000,
    });
  });

  test('handles empty series array', () => {
    expect(getFullTimeRange([])).toBeNull();
  });

  test('handles a series without measurements', () => {
    expect(
      getFullTimeRange([createSeries([])])
    ).toBeNull();
  });

  test('expands a single timestamp by one hour', () => {
    expect(
      getFullTimeRange([createSeries([10])])
    ).toEqual({
      from: -1800000,
      to: 1800000,
    });
  });

  test('includes timestamps of missing measurements', () => {
    expect(
      getFullTimeRange([
        createSeries([null, 20, null]),
      ])
    ).toEqual({
      from: 0,
      to: 2000,
    });
  });
});

describe('Drag zoom selection', () => {
  const range = {
    from: 0,
    to: 10000,
  };

  test('converts drag coordinates into a time range', () => {
    expect(
      createZoomRange(25, 75, 0, 100, range)
    ).toEqual({
      from: 2500,
      to: 7500,
    });
  });

  test('supports reverse dragging', () => {
    expect(
      createZoomRange(75, 25, 0, 100, range)
    ).toEqual({
      from: 2500,
      to: 7500,
    });
  });

  test('accounts for chart left offset', () => {
    expect(
      createZoomRange(45, 95, 20, 100, range)
    ).toEqual({
      from: 2500,
      to: 7500,
    });
  });

  test('clamps selection to chart boundaries', () => {
    expect(
      createZoomRange(-50, 150, 0, 100, range)
    ).toEqual(range);
  });

  test('ignores accidental clicks', () => {
    expect(
      createZoomRange(50, 50, 0, 100, range)
    ).toBeNull();
  });

  test('ignores movements smaller than eight pixels', () => {
    expect(
      createZoomRange(20, 27, 0, 100, range)
    ).toBeNull();
  });

  test('accepts an eight-pixel selection', () => {
    expect(
      createZoomRange(0, 8, 0, 100, range)
    ).toEqual({
      from: 0,
      to: 800,
    });
  });

  test('rejects zero chart width', () => {
    expect(
      createZoomRange(20, 80, 0, 0, range)
    ).toBeNull();
  });

  test('rejects negative chart width', () => {
    expect(
      createZoomRange(20, 80, 0, -100, range)
    ).toBeNull();
  });

  test('rejects invalid time ranges', () => {
    expect(
      createZoomRange(20, 80, 0, 100, {
        from: 100,
        to: 0,
      })
    ).toBeNull();
  });

  test('supports zooming into an existing zoom range', () => {
    expect(
      createZoomRange(25, 75, 0, 100, {
        from: 2000,
        to: 6000,
      })
    ).toEqual({
      from: 3000,
      to: 5000,
    });
  });
});

describe('Series filtering', () => {
  const series = [
    createSeries([10, 20, 30, 40, 50]),
  ];

  test('filters measurements by time range', () => {
    const result = filterSeriesByRange(series, {
      from: 1000,
      to: 3000,
    });

    expect(
      result[0].points.map((point) => point.value)
    ).toEqual([20, 30, 40]);
  });

  test('includes both range boundaries', () => {
    const result = filterSeriesByRange(series, {
      from: 1000,
      to: 2000,
    });

    expect(
      result[0].points.map((point) => point.time)
    ).toEqual([1000, 2000]);
  });

  test('returns full series when zoom is reset', () => {
    expect(
      filterSeriesByRange(series, null)
    ).toBe(series);
  });

  test('preserves original series metadata', () => {
    const result = filterSeriesByRange(series, {
      from: 1000,
      to: 3000,
    });

    expect(result[0].id).toBe(series[0].id);
    expect(result[0].unit).toBe(series[0].unit);
    expect(result[0].field).toBe(series[0].field);
  });

  test('does not modify original measurements', () => {
    filterSeriesByRange(series, {
      from: 1000,
      to: 2000,
    });

    expect(series[0].points).toHaveLength(5);
  });

  test('handles ranges without measurements', () => {
    const result = filterSeriesByRange(series, {
      from: 10000,
      to: 20000,
    });

    expect(result[0].points).toEqual([]);
  });
});

describe('Zoom range validation', () => {
  test('accepts two valid timestamps', () => {
    expect(
      isValidZoomRange(
        [createSeries([10, 20, 30])],
        { from: 0, to: 1000 }
      )
    ).toBe(true);
  });

  test('rejects a single valid timestamp', () => {
    expect(
      isValidZoomRange(
        [createSeries([10, 20, 30])],
        { from: 0, to: 0 }
      )
    ).toBe(false);
  });

  test('rejects completely missing measurements', () => {
    expect(
      isValidZoomRange(
        [createSeries([null, null, null])],
        { from: 0, to: 2000 }
      )
    ).toBe(false);
  });

  test('rejects repeated timestamps across series', () => {
    expect(
      isValidZoomRange(
        [
          createSeries([10]),
          createSeries([20], 'humidity'),
        ],
        { from: 0, to: 1000 }
      )
    ).toBe(false);
  });

  test('combines valid timestamps across series', () => {
    expect(
      isValidZoomRange(
        [
          createSeries([10, null]),
          createSeries([null, 20], 'humidity'),
        ],
        { from: 0, to: 1000 }
      )
    ).toBe(true);
  });
});

describe('Zoom percentage', () => {
  const full = { from: 0, to: 10000 };

  test('returns 100 percent for the full range', () => {
    expect(getZoomPercentage(full, full)).toBe(100);
  });

  test('calculates a 50 percent selection', () => {
    expect(
      getZoomPercentage(full, {
        from: 2500,
        to: 7500,
      })
    ).toBe(50);
  });

  test('calculates a 25 percent selection', () => {
    expect(
      getZoomPercentage(full, {
        from: 0,
        to: 2500,
      })
    ).toBe(25);
  });

  test('clamps percentage above 100', () => {
    expect(
      getZoomPercentage(full, {
        from: 0,
        to: 20000,
      })
    ).toBe(100);
  });

  test('clamps negative percentages', () => {
    expect(
      getZoomPercentage(full, {
        from: 5000,
        to: 0,
      })
    ).toBe(0);
  });

  test('handles zero full duration', () => {
    expect(
      getZoomPercentage(
        { from: 0, to: 0 },
        { from: 0, to: 1000 }
      )
    ).toBe(100);
  });
});

describe('Zoom range formatting', () => {
  test('formats both time range endpoints', () => {
    const result = formatZoomRange({
      from: Date.UTC(2026, 11, 2, 12),
      to: Date.UTC(2026, 11, 2, 13),
    });

    expect(result.split(' — ')).toHaveLength(2);
    expect(result).toMatch(/02[./]12/);
  });
});


describe('Non-finite zoom measurements', () => {
  test.each([NaN, Infinity, -Infinity])(
    'rejects invalid measurement %s',
    (invalid) => {
      expect(
        isValidZoomRange(
          [createSeries([10, invalid])],
          { from: 0, to: 1000 }
        )
      ).toBe(false);
    }
  );

  test('accepts valid points around invalid measurements', () => {
    expect(
      isValidZoomRange(
        [createSeries([10, NaN, 30])],
        { from: 0, to: 2000 }
      )
    ).toBe(true);
  });
});
