import { FieldType } from '@grafana/data';
import {
  ARCHIVE_MIN_TIME,
  buildUrl,
  describeHttpError,
  filterRange,
  parseResponse,
  planRequest,
  resolveLocation,
  resolveMetrics,
  toDataFrame,
  validateCoordinates,
  WeatherError,
} from '../openmeteo';
import { ALL_METRICS } from '../types';

const H = 3600; // seconds
const T0 = 1795824000; // 2026-11-28T00:00:00Z in seconds
const NOW = (T0 + 10 * H) * 1000;

function apiResponse(overrides: Record<string, unknown> = {}) {
  return {
    latitude: 41,
    longitude: 29,
    hourly_units: { time: 'unixtime', temperature_2m: '°C', relative_humidity_2m: '%', wind_speed_10m: 'km/h', precipitation: 'mm' },
    hourly: {
      time: [T0, T0 + H, T0 + 2 * H],
      temperature_2m: [7.5, 8.2, 9.1],
      relative_humidity_2m: [77, 80, 82],
      wind_speed_10m: [23.6, 21.4, 19.2],
      precipitation: [0, 0.2, 0.4],
      ...overrides,
    },
  };
}

describe('validateCoordinates', () => {
  it('accepts valid coordinates and numeric strings', () => {
    expect(validateCoordinates(41.0082, 28.9784)).toEqual({ lat: 41.0082, lon: 28.9784 });
    expect(validateCoordinates('-90', '180')).toEqual({ lat: -90, lon: 180 });
  });
  it.each([
    [91, 0],
    [-91, 0],
    [NaN, 0],
    [undefined, 0],
  ])('rejects invalid latitude %p', (lat, lon) => {
    expect(() => validateCoordinates(lat, lon)).toThrow(/latitude/);
  });
  it.each([
    [0, 181],
    [0, -181],
    [0, Infinity],
  ])('rejects invalid longitude %p,%p', (lat, lon) => {
    expect(() => validateCoordinates(lat, lon)).toThrow(/longitude/);
  });
});

describe('resolveLocation / resolveMetrics', () => {
  it('uses preset city coordinates', () => {
    expect(resolveLocation({ refId: 'A', city: 'ankara' }, {})).toMatchObject({ label: 'Ankara', lat: 39.9334 });
  });
  it('uses custom coordinates for Custom Location', () => {
    expect(resolveLocation({ refId: 'A', city: 'custom', latitude: 10, longitude: 20 }, {})).toEqual({
      label: 'Custom Location',
      lat: 10,
      lon: 20,
    });
  });
  it('rejects invalid custom coordinates', () => {
    expect(() => resolveLocation({ refId: 'A', city: 'custom', latitude: 120, longitude: 20 }, {})).toThrow(WeatherError);
  });
  it('falls back to data source defaults, then Istanbul', () => {
    expect(resolveLocation({ refId: 'A' }, { defaultCity: 'paris' }).label).toBe('Paris');
    expect(resolveLocation({ refId: 'A' }, {})).toMatchObject({ label: 'Istanbul', lat: 41.0082 });
  });
  it('returns metrics in stable order and requires at least one', () => {
    expect(resolveMetrics({ refId: 'A', metrics: ['precipitation', 'temperature_2m'] })).toEqual([
      'temperature_2m',
      'precipitation',
    ]);
    expect(resolveMetrics({ refId: 'A' })).toEqual(ALL_METRICS);
    expect(() => resolveMetrics({ refId: 'A', metrics: [] })).toThrow(/at least one/);
  });
});

describe('planRequest / buildUrl', () => {
  const loc = { label: 'Istanbul', lat: 41.0082, lon: 28.9784 };

  it('builds forecast params for a recent range and cuts off the future', () => {
    const plan = planRequest(loc, ['temperature_2m', 'precipitation'], NOW - 24 * H * 1000, NOW + 48 * H * 1000, NOW);
    expect(plan.endpoint).toBe('forecast');
    expect(plan.to).toBe(NOW);
    expect(plan.params).toMatchObject({
      latitude: '41.0082',
      longitude: '28.9784',
      hourly: 'temperature_2m,precipitation',
      timezone: 'UTC',
      timeformat: 'unixtime',
      start_date: '2026-11-27',
      end_date: '2026-11-28',
    });
  });
  it('uses the archive endpoint for old ranges', () => {
    const from = Date.UTC(2020, 0, 1);
    expect(planRequest(loc, ['temperature_2m'], from, from + 86400000, NOW).endpoint).toBe('archive');
  });
  it('rejects future, inverted and unsupported ranges', () => {
    expect(() => planRequest(loc, ['temperature_2m'], NOW + 1000, NOW + 5000, NOW)).toThrow(/future/);
    expect(() => planRequest(loc, ['temperature_2m'], NOW, NOW - 1, NOW)).toThrow(/Invalid time range/);
    expect(() => planRequest(loc, ['temperature_2m'], ARCHIVE_MIN_TIME - 1, NOW, NOW)).toThrow(/1940/);
  });
  it('encodes the URL correctly', () => {
    expect(buildUrl('/api/datasources/proxy/uid/x/', '/openmeteo/forecast', { hourly: 'a,b', tz: 'UTC' })).toBe(
      '/api/datasources/proxy/uid/x/openmeteo/forecast?hourly=a%2Cb&tz=UTC'
    );
  });
});

describe('parseResponse', () => {
  it('converts unix seconds to milliseconds and keeps numbers', () => {
    const p = parseResponse(apiResponse(), ALL_METRICS);
    expect(p.times).toEqual([T0 * 1000, (T0 + H) * 1000, (T0 + 2 * H) * 1000]);
    expect(p.values.temperature_2m).toEqual([7.5, 8.2, 9.1]);
    expect(p.warnings).toEqual([]);
  });
  it('keeps zeros, turns missing / NaN / Infinity into null', () => {
    const p = parseResponse(apiResponse({ precipitation: [0, null, 'NaN'], temperature_2m: [Infinity, 1, undefined] }), [
      'temperature_2m',
      'precipitation',
    ]);
    expect(p.values.precipitation).toEqual([0, null, null]);
    expect(p.values.temperature_2m).toEqual([null, 1, null]);
  });
  it('drops invalid timestamps, sorts and de-duplicates', () => {
    const p = parseResponse(
      apiResponse({ time: [T0 + 2 * H, 'garbage', T0, T0 + 2 * H], temperature_2m: [1, 2, 3, 4] }),
      ['temperature_2m']
    );
    expect(p.times).toEqual([T0 * 1000, (T0 + 2 * H) * 1000]);
    expect(p.values.temperature_2m).toEqual([3, 4]);
  });
  it('accepts ISO time strings as UTC', () => {
    const p = parseResponse(apiResponse({ time: ['2026-11-26T00:00'], temperature_2m: [5] }), ['temperature_2m']);
    expect(p.times).toEqual([Date.UTC(2026, 10, 26)]);
  });
  it('handles empty arrays', () => {
    const p = parseResponse(apiResponse({ time: [], temperature_2m: [] }), ['temperature_2m']);
    expect(p.times).toEqual([]);
  });
  it('warns on unexpected units', () => {
    const r = apiResponse();
    r.hourly_units.temperature_2m = '°F';
    expect(parseResponse(r, ['temperature_2m']).warnings[0]).toMatch(/Unexpected unit/);
  });
  it.each([
    [null, /empty/],
    ['{not json', /invalid JSON/],
    [{ error: true, reason: 'Latitude must be in range' }, /Latitude must be in range/],
    [{ hourly: {} }, /hourly.time/],
  ])('rejects bad payload %#', (payload, msg) => {
    expect(() => parseResponse(payload, ['temperature_2m'])).toThrow(msg);
  });
  it('rejects a response that is missing a requested field', () => {
    const r = apiResponse();
    delete (r.hourly as any).wind_speed_10m;
    expect(() => parseResponse(r, ['wind_speed_10m'])).toThrow(/hourly.wind_speed_10m/);
  });
});

describe('filterRange', () => {
  it('keeps only points inside the range (removes future points)', () => {
    const p = filterRange(parseResponse(apiResponse(), ALL_METRICS), T0 * 1000, (T0 + H) * 1000);
    expect(p.times).toHaveLength(2);
    expect(p.values.humidity).toBeUndefined();
    expect(p.values.relative_humidity_2m).toEqual([77, 80]);
  });
});

describe('toDataFrame', () => {
  it('produces the contract shape the panel expects', () => {
    const frame = toDataFrame('A', 'Istanbul', ALL_METRICS, parseResponse(apiResponse(), ALL_METRICS));
    expect(frame.refId).toBe('A');
    expect(frame.name).toBe('Istanbul Weather');
    expect(frame.length).toBe(3);
    expect(frame.fields.map((f) => f.name)).toEqual(['Time', 'Temperature', 'Humidity', 'Wind speed', 'Precipitation']);
    expect(frame.fields[0].type).toBe(FieldType.time);
    expect(frame.fields.slice(1).map((f) => f.type)).toEqual(Array(4).fill(FieldType.number));
    expect(frame.fields.slice(1).map((f) => f.config.unit)).toEqual(['celsius', 'percent', 'velocitykmh', 'mm/h']);
    expect(new Set(frame.fields.map((f) => f.values.length)).size).toBe(1);
  });
  it('supports a single series', () => {
    const frame = toDataFrame('B', 'Paris', ['precipitation'], parseResponse(apiResponse(), ['precipitation']));
    expect(frame.fields.map((f) => f.name)).toEqual(['Time', 'Precipitation']);
  });
  it('adds a notice when there are warnings', () => {
    const frame = toDataFrame('A', 'X', ['temperature_2m'], { times: [], values: { temperature_2m: [] }, warnings: ['w'] });
    expect(frame.meta?.notices?.[0].text).toBe('w');
  });
});

describe('describeHttpError', () => {
  it.each([
    [{ status: 400, data: { reason: 'bad' } }, /HTTP 400.*bad/],
    [{ status: 429 }, /rate limit/],
    [{ status: 503 }, /server error/],
    [{ status: 0 }, /internet/],
    [{ name: 'TimeoutError' }, /timeout/],
    [new WeatherError('custom'), /^custom$/],
  ])('maps %p', (err, msg) => {
    expect(describeHttpError(err)).toMatch(msg);
  });
});
