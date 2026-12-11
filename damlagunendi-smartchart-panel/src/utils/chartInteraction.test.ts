
import {
  findNearestPoint,
  getHoverData,
  mousePositionToTime,
  formatTooltipTime,
} from './chartInteraction';

import {
  ChartPoint,
  ChartSeries,
} from './dataProcessor';

import { FieldType } from '@grafana/data';

const points: ChartPoint[] = [
  { time: 0, value: 10 },
  { time: 1000, value: 20 },
  { time: 2000, value: 30 },
  { time: 3000, value: 40 },
];

const createSeries = (
  id: string,
  measurements: ChartPoint[]
): ChartSeries => ({
  id,
  name: id,
  unit: 'celsius',
  field: {
    name: id,
    type: FieldType.number,
    config: {},
    values: measurements.map((point) => point.value),
  },
  points: measurements,
});

describe('Nearest measurement binary search', () => {
  test('finds an exact timestamp', () => {
    expect(
      findNearestPoint(points, 2000)
    ).toEqual({
      time: 2000,
      value: 30,
    });
  });

  test('finds nearest measurement on the left', () => {
    expect(
      findNearestPoint(points, 1200)
    ).toEqual(points[1]);
  });

  test('finds nearest measurement on the right', () => {
    expect(
      findNearestPoint(points, 1800)
    ).toEqual(points[2]);
  });

  test('prefers earlier timestamp when distances match', () => {
    expect(
      findNearestPoint(points, 1500)
    ).toEqual(points[1]);
  });

  test('returns first point before time range', () => {
    expect(
      findNearestPoint(points, -1000)
    ).toEqual(points[0]);
  });

  test('returns last point after time range', () => {
    expect(
      findNearestPoint(points, 5000)
    ).toEqual(points[3]);
  });

  test('handles empty measurements', () => {
    expect(
      findNearestPoint([], 1000)
    ).toBeNull();
  });

  test('handles a single measurement', () => {
    expect(
      findNearestPoint([points[0]], 5000)
    ).toEqual(points[0]);
  });

  test('preserves missing measurement values', () => {
    const missing = [
      { time: 0, value: 10 },
      { time: 1000, value: null },
    ];

    expect(
      findNearestPoint(missing, 1000)
    ).toEqual({
      time: 1000,
      value: null,
    });
  });

  test('finds measurements in large datasets', () => {
    const largeDataset = Array.from(
      { length: 10000 },
      (_, index) => ({
        time: index * 1000,
        value: index,
      })
    );

    expect(
      findNearestPoint(
        largeDataset,
        5432200
      )?.value
    ).toBe(5432);
  });
});

describe('Multi-series hover data', () => {
  const temperature = createSeries(
    'Temperature',
    points
  );

  const humidity = createSeries(
    'Humidity',
    [
      { time: 0, value: 50 },
      { time: 1000, value: 60 },
      { time: 2000, value: 70 },
      { time: 3000, value: 80 },
    ]
  );

  test('returns nearest timestamp', () => {
    expect(
      getHoverData([temperature], 1800)?.time
    ).toBe(2000);
  });

  test('returns values from matching series', () => {
    const result = getHoverData(
      [temperature, humidity],
      2000
    );

    expect(result?.series).toHaveLength(2);

    expect(
      result?.series.map(
        (item) => item.point.value
      )
    ).toEqual([30, 70]);
  });

  test('preserves series metadata', () => {
    const result = getHoverData(
      [temperature, humidity],
      1000
    );

    expect(result?.series[0].name).toBe(
      'Temperature'
    );

    expect(result?.series[1].seriesIndex).toBe(1);
  });

  test('excludes series without matching timestamps', () => {
    const irregular = createSeries(
      'Irregular',
      [
        { time: 500, value: 10 },
        { time: 1500, value: 20 },
      ]
    );

    const result = getHoverData(
      [temperature, irregular],
      1000
    );

    expect(result?.series).toHaveLength(1);
    expect(result?.series[0].name).toBe(
      'Temperature'
    );
  });

  test('finds nearest time across different series', () => {
    const irregular = createSeries(
      'Irregular',
      [{ time: 1750, value: 55 }]
    );

    expect(
      getHoverData(
        [temperature, irregular],
        1800
      )?.time
    ).toBe(1750);
  });

  test('handles an empty series array', () => {
    expect(getHoverData([], 1000)).toBeNull();
  });

  test('handles series without measurements', () => {
    expect(
      getHoverData(
        [createSeries('Empty', [])],
        1000
      )
    ).toBeNull();
  });

  test('ignores empty series when other data exists', () => {
    const result = getHoverData(
      [
        createSeries('Empty', []),
        temperature,
      ],
      1000
    );

    expect(result?.series).toHaveLength(1);
    expect(result?.series[0].seriesIndex).toBe(1);
  });
});

describe('Mouse position conversion', () => {
  test('converts center position to midpoint time', () => {
    expect(
      mousePositionToTime(50, 0, 100, 0, 10000)
    ).toBe(5000);
  });

  test('accounts for chart left offset', () => {
    expect(
      mousePositionToTime(70, 20, 100, 0, 10000)
    ).toBe(5000);
  });

  test('clamps mouse position before chart', () => {
    expect(
      mousePositionToTime(-50, 0, 100, 0, 10000)
    ).toBe(0);
  });

  test('clamps mouse position after chart', () => {
    expect(
      mousePositionToTime(150, 0, 100, 0, 10000)
    ).toBe(10000);
  });

  test('returns minimum time for zero chart width', () => {
    expect(
      mousePositionToTime(50, 0, 0, 1000, 10000)
    ).toBe(1000);
  });

  test('returns minimum time for negative chart width', () => {
    expect(
      mousePositionToTime(50, 0, -100, 1000, 10000)
    ).toBe(1000);
  });

  test('supports non-zero minimum timestamps', () => {
    expect(
      mousePositionToTime(50, 0, 100, 2000, 6000)
    ).toBe(4000);
  });
});

describe('Tooltip time formatting', () => {
  test('formats timestamp using Turkish locale', () => {
    const timestamp = Date.UTC(
      2026, 11, 2, 12, 30, 0
    );

    const result = formatTooltipTime(timestamp);

    expect(result).toContain('Aralık');
    expect(result).toContain('2026');
  });
});
