import { FieldType, createDataFrame } from '@grafana/data';
import {
  createAreaPath,
  createLinePath,
  getBarWidth,
  getNormalizationRanges,
  getValueDomain,
  normalizeToRange,
} from './chartGeometry';
import { getChartLayout, getLayoutTier } from './chartLayout';
import { ChartSeries } from './dataProcessor';

const field = createDataFrame({ fields: [{ name: 'v', type: FieldType.number, values: [] }] }).fields[0];

const series = (values: Array<number | null>): ChartSeries => ({
  id: 's',
  name: 's',
  unit: '',
  field,
  points: values.map((value, i) => ({ time: i * 1000, value })),
});

const identity = (v: number) => v;

describe('chartGeometry', () => {
  it('builds a line path that breaks at gaps', () => {
    expect(createLinePath(series([1, 2, null, 4]).points, identity, identity).trim()).toBe('M 0 1 L 1000 2 M 3000 4');
  });

  it('closes area segments at the baseline', () => {
    expect(createAreaPath(series([1, 2]).points, identity, identity, 0)).toBe('M 0 0 L 0 1 L 1000 2 L 1000 0 L 0 0 Z');
  });

  it('includes forecasts in normalization ranges', () => {
    const ranges = getNormalizationRanges([series([1, 5])], [
      { seriesIndex: 0, result: { points: [{ time: 0, value: 6, lower: 0, upper: 9 }] } },
    ]);
    expect(ranges).toEqual([{ min: 0, max: 9 }]);
  });

  it('normalizes to 0–100 and maps flat ranges to 50', () => {
    expect(normalizeToRange(5, { min: 0, max: 10 })).toBe(50);
    expect(normalizeToRange(10, { min: 0, max: 10 })).toBe(100);
    expect(normalizeToRange(3, { min: 3, max: 3 })).toBe(50);
  });

  it('pads the value domain and includes zero for bars', () => {
    const domain = getValueDomain({
      values: [10, 20],
      movingAverage: [],
      forecasts: [],
      mode: 'bar',
      threshold: null,
      mixedUnits: false,
    });
    expect(domain.min).toBeCloseTo(-2);
    expect(domain.max).toBeCloseTo(22);
  });

  it('uses 0–100 for mixed units', () => {
    expect(
      getValueDomain({ values: [1], movingAverage: [], forecasts: [], mode: 'line', threshold: 5, mixedUnits: true })
    ).toEqual({ min: 0, max: 100 });
  });

  it('caps the bar width', () => {
    expect(getBarWidth(series([1, 2, 3]).points, 0, 2000, 10000, 1)).toBe(35);
  });
});

describe('chartLayout', () => {
  it('picks a tier from the width', () => {
    expect(getLayoutTier(1200)).toBe('wide');
    expect(getLayoutTier(700)).toBe('medium');
    expect(getLayoutTier(300)).toBe('narrow');
  });

  it('shrinks margins and ticks on small panels', () => {
    const small = getChartLayout(300, 250, true, true);
    const large = getChartLayout(1200, 600, true, true);
    expect(small.margin.left).toBeLessThan(large.margin.left);
    expect(small.xTicks).toBeLessThan(large.xTicks);
    expect(small.legendHeight).toBeLessThan(large.legendHeight);
    expect(small.chartWidth).toBe(300 - small.margin.left - small.margin.right);
  });

  it('never returns negative sizes', () => {
    const tiny = getChartLayout(50, 20, true, true);
    expect(tiny.svgHeight).toBe(0);
    expect(tiny.chartWidth).toBeGreaterThanOrEqual(1);
    expect(tiny.chartHeight).toBeGreaterThanOrEqual(1);
  });
});
