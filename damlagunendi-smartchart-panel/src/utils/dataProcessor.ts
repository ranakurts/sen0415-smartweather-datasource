
import { DataFrame, Field, FieldType } from '@grafana/data';

export interface ChartPoint {
  time: number;
  value: number | null;
}

export interface ChartSeries {
  id: string;
  name: string;
  unit: string;
  field: Field;
  points: ChartPoint[];
}

export interface SeriesStatistics {
  min: number | null;
  max: number | null;
  average: number | null;
  latest: number | null;
  count: number;
  missingCount: number;
}

export function processData(
  frames: DataFrame[]
): ChartSeries[] {
  const result: ChartSeries[] = [];

  frames.forEach((frame, frameIndex) => {
    const timeField = frame.fields.find(
      (field) => field.type === FieldType.time
    );

    const numberFields = frame.fields.filter(
      (field) => field.type === FieldType.number
    );

    if (!timeField) {
      return;
    }

    numberFields.forEach((field, fieldIndex) => {
      const points: ChartPoint[] = [];

      for (let i = 0; i < timeField.values.length; i++) {
        const time = timeField.values[i];
        const value = field.values[i];

        if (typeof time !== 'number' || !Number.isFinite(time)) {
          continue;
        }

        points.push({
          time,
          value:
            typeof value === 'number' && Number.isFinite(value)
              ? value
              : null,
        });
      }

      points.sort((a, b) => a.time - b.time);

      result.push({
        id: `${frame.refId ?? 'series'}-${frameIndex}-${fieldIndex}`,
        name:
          field.config.displayName ??
          (numberFields.length === 1
            ? frame.name ?? field.name
            : `${frame.name ?? 'Series'} - ${field.name}`),
        unit: field.config.unit ?? '',
        field,
        points,
      });
    });
  });

  return result;
}

export function calculateStatistics(
  points: ChartPoint[]
): SeriesStatistics {
  const values = points
    .map((point) => point.value)
    .filter(
      (value): value is number =>
        value !== null && Number.isFinite(value)
    );

  if (values.length === 0) {
    return {
      min: null,
      max: null,
      average: null,
      latest: null,
      count: 0,
      missingCount: points.length,
    };
  }

  let min = values[0];
  let max = values[0];
  let sum = 0;

  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
    sum += value;
  }

  return {
    min,
    max,
    average: sum / values.length,
    latest: values[values.length - 1],
    count: values.length,
    missingCount: points.length - values.length,
  };
}


// Explicit fallback units for weather measurements.
const SUPPORTED_FALLBACK_UNITS = new Set([
  'celsius',
  'fahrenheit',
  'kelvin',
  'percent',
  'percentunit',
  'velocitykmh',
  'velocityms',
  'mph',
  'mm/h',
]);

export function parseSeriesUnitMapping(
  mapping = ''
): Map<string, string> {
  const result = new Map<string, string>();

  for (const entry of mapping.split(/[;\n]+/)) {
    const separator = entry.indexOf('=');

    if (separator < 0) {
      continue;
    }

    const name = entry
      .slice(0, separator)
      .trim()
      .toLowerCase();

    const unit = entry
      .slice(separator + 1)
      .trim()
      .toLowerCase();

    if (
      name &&
      SUPPORTED_FALLBACK_UNITS.has(unit)
    ) {
      result.set(name, unit);
    }
  }

  return result;
}

export function applySeriesUnits(
  series: ChartSeries[],
  mapping = '',
  singleSeriesUnit = 'auto'
): ChartSeries[] {
  const units = parseSeriesUnitMapping(mapping);

  return series.map((item) => {
    const existingUnit = item.unit.trim();

    // Preserve explicitly supplied datasource units.
    if (
      existingUnit &&
      existingUnit.toLowerCase() !== 'none'
    ) {
      return item;
    }

    const configuredUnit =
      units.get(item.name.trim().toLowerCase()) ??
      units.get(item.field.name.trim().toLowerCase());

    const fallbackUnit =
      series.length === 1 &&
      SUPPORTED_FALLBACK_UNITS.has(singleSeriesUnit)
        ? singleSeriesUnit
        : '';

    const resolvedUnit =
      configuredUnit ?? fallbackUnit;

    if (!resolvedUnit) {
      return item;
    }

    const displayUnit =
      resolvedUnit === 'mm/h'
        ? 'suffix: mm/h'
        : resolvedUnit;

    return {
      ...item,
      unit: resolvedUnit,
      field: {
        ...item.field,
        config: {
          ...item.field.config,
          unit: displayUnit,
        },
      },
    };
  });
}
