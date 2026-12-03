/**
 * Pure helpers for talking to Open-Meteo and turning its JSON into Grafana DataFrames.
 * Kept free of Grafana runtime calls so they are easy to unit test.
 */
import { createDataFrame, DataFrame, FieldType } from '@grafana/data';
import { ALL_METRICS, CITIES, CityKey, METRICS, MetricKey, WeatherOptions, WeatherQuery } from './types';

const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** The forecast endpoint serves roughly the last 92 days; older ranges go to the archive endpoint. */
export const FORECAST_MAX_PAST_DAYS = 92;
/** ERA5 archive starts in 1940. */
export const ARCHIVE_MIN_TIME = Date.UTC(1940, 0, 1);

export class WeatherError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WeatherError';
  }
}

export interface Location {
  label: string;
  lat: number;
  lon: number;
}

export function validateCoordinates(lat: unknown, lon: unknown): { lat: number; lon: number } {
  const la = typeof lat === 'string' ? Number(lat) : lat;
  const lo = typeof lon === 'string' ? Number(lon) : lon;
  if (typeof la !== 'number' || !Number.isFinite(la) || la < -90 || la > 90) {
    throw new WeatherError('Invalid latitude: must be a number between -90 and 90.');
  }
  if (typeof lo !== 'number' || !Number.isFinite(lo) || lo < -180 || lo > 180) {
    throw new WeatherError('Invalid longitude: must be a number between -180 and 180.');
  }
  return { lat: la, lon: lo };
}

/** Works out which place a query refers to, falling back to the data source defaults. */
export function resolveLocation(query: WeatherQuery, options: WeatherOptions): Location {
  const city: CityKey | undefined = query.city ?? options.defaultCity;
  if (city === 'custom') {
    const { lat, lon } = validateCoordinates(query.latitude, query.longitude);
    return { label: 'Custom Location', lat, lon };
  }
  if (city && CITIES[city]) {
    return CITIES[city];
  }
  const { lat, lon } = validateCoordinates(
    options.defaultLatitude ?? CITIES.istanbul.lat,
    options.defaultLongitude ?? CITIES.istanbul.lon
  );
  return { label: city === undefined && options.defaultLatitude === undefined ? 'Istanbul' : 'Default Location', lat, lon };
}

export function resolveMetrics(query: WeatherQuery): MetricKey[] {
  const picked = (query.metrics ?? ALL_METRICS).filter((m): m is MetricKey => m in METRICS);
  if (picked.length === 0) {
    throw new WeatherError('Select at least one metric (Temperature, Humidity, Wind speed or Precipitation).');
  }
  // keep a stable order regardless of selection order
  return ALL_METRICS.filter((m) => picked.includes(m));
}

function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export interface RequestPlan {
  endpoint: 'forecast' | 'archive';
  from: number;
  to: number;
  params: Record<string, string>;
}

/**
 * Decides the endpoint and query string for a time range.
 * Future time is cut off: only completed past hours are returned (the panel's AI must not train on forecasts).
 */
export function planRequest(loc: Location, metrics: MetricKey[], from: number, to: number, now: number): RequestPlan {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) {
    throw new WeatherError('Invalid time range.');
  }
  if (from > now) {
    throw new WeatherError('The selected time range is in the future. This data source only returns past observations.');
  }
  if (from < ARCHIVE_MIN_TIME) {
    throw new WeatherError('Unsupported time range: historical data is only available from 1940 onwards.');
  }
  const end = Math.min(to, now);
  const endpoint = from >= now - FORECAST_MAX_PAST_DAYS * DAY_MS ? 'forecast' : 'archive';
  return {
    endpoint,
    from,
    to: end,
    params: {
      latitude: String(loc.lat),
      longitude: String(loc.lon),
      hourly: metrics.join(','),
      timezone: 'UTC',
      timeformat: 'unixtime',
      wind_speed_unit: 'kmh',
      start_date: isoDate(from),
      end_date: isoDate(end),
    },
  };
}

export function buildUrl(base: string, path: string, params: Record<string, string>): string {
  const qs = Object.keys(params)
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
    .join('&');
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}?${qs}`;
}

export interface ParsedSeries {
  times: number[];
  values: Record<string, Array<number | null>>;
  warnings: string[];
}

function toNumberOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Validates an Open-Meteo response and returns clean, sorted, de-duplicated hourly series. */
export function parseResponse(json: unknown, metrics: MetricKey[]): ParsedSeries {
  let body = json;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      throw new WeatherError('Open-Meteo returned invalid JSON.');
    }
  }
  if (!body || typeof body !== 'object') {
    throw new WeatherError('Open-Meteo returned an empty response.');
  }
  const b = body as Record<string, any>;
  if (b.error) {
    throw new WeatherError(`Open-Meteo error: ${b.reason ?? 'unknown reason'}`);
  }
  const hourly = b.hourly;
  if (!hourly || typeof hourly !== 'object' || !Array.isArray(hourly.time)) {
    throw new WeatherError('Open-Meteo response is missing the "hourly.time" field.');
  }
  for (const m of metrics) {
    if (!Array.isArray(hourly[m])) {
      throw new WeatherError(`Open-Meteo response is missing the "hourly.${m}" field.`);
    }
  }
  const warnings: string[] = [];
  const units = (b.hourly_units ?? {}) as Record<string, string>;
  for (const m of metrics) {
    if (units[m] !== undefined && units[m] !== METRICS[m].apiUnit) {
      warnings.push(`Unexpected unit for ${METRICS[m].name}: got "${units[m]}", expected "${METRICS[m].apiUnit}".`);
    }
  }

  // timestamp (ms) -> row; later duplicates overwrite earlier ones
  const rows = new Map<number, Record<string, number | null>>();
  (hourly.time as unknown[]).forEach((t, i) => {
    const sec = typeof t === 'number' ? t : typeof t === 'string' ? Date.parse(/Z|[+-]\d\d:?\d\d$/.test(t) ? t : t + 'Z') / 1000 : NaN;
    if (!Number.isFinite(sec)) {
      return; // drop invalid timestamps
    }
    const ms = Math.round(sec * 1000);
    const row: Record<string, number | null> = {};
    for (const m of metrics) {
      row[m] = toNumberOrNull(hourly[m][i]);
    }
    rows.set(ms, row);
  });

  const times = Array.from(rows.keys()).sort((a, b) => a - b);
  const values: Record<string, Array<number | null>> = {};
  for (const m of metrics) {
    values[m] = times.map((t) => rows.get(t)![m]);
  }
  return { times, values, warnings };
}

/** Keeps only points inside [from, to]. */
export function filterRange(series: ParsedSeries, from: number, to: number): ParsedSeries {
  const keep = series.times.map((t) => t >= from && t <= to);
  const values: Record<string, Array<number | null>> = {};
  for (const k of Object.keys(series.values)) {
    values[k] = series.values[k].filter((_, i) => keep[i]);
  }
  return { times: series.times.filter((_, i) => keep[i]), values, warnings: series.warnings };
}

export function toDataFrame(refId: string, locationLabel: string, metrics: MetricKey[], series: ParsedSeries): DataFrame {
  const frame = createDataFrame({
    refId,
    name: `${locationLabel} Weather`,
    fields: [
      { name: 'Time', type: FieldType.time, config: {}, values: series.times },
      ...metrics.map((m) => ({
        name: METRICS[m].name,
        type: FieldType.number,
        config: { unit: METRICS[m].unit, displayName: METRICS[m].name },
        values: series.values[m],
      })),
    ],
  });
  if (series.warnings.length) {
    frame.meta = { notices: series.warnings.map((text) => ({ severity: 'warning' as const, text })) };
  }
  return frame;
}

/** Turns an HTTP / network failure into a readable message. */
export function describeHttpError(err: any): string {
  if (err instanceof WeatherError) {
    return err.message;
  }
  if (err?.name === 'TimeoutError') {
    return 'Open-Meteo did not respond in time (timeout). Please try again.';
  }
  const status: number | undefined = err?.status;
  const reason: string | undefined = err?.data?.reason ?? err?.data?.message;
  if (status === 400) {
    return `Open-Meteo rejected the request (HTTP 400)${reason ? `: ${reason}` : '.'}`;
  }
  if (status === 429) {
    return 'Open-Meteo rate limit reached (HTTP 429). Please wait a minute and refresh.';
  }
  if (status !== undefined && status >= 500) {
    return `Open-Meteo server error (HTTP ${status}). Please try again later.`;
  }
  if (status === 0 || status === -1 || status === undefined) {
    return 'Could not reach Open-Meteo API. Check your internet connection.';
  }
  return `Open-Meteo request failed (HTTP ${status})${reason ? `: ${reason}` : '.'}`;
}
