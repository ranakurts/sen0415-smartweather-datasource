import {
  DataFrame,
  DataQueryError,
  DataQueryRequest,
  DataQueryResponse,
  DataSourceApi,
  DataSourceInstanceSettings,
  TestDataSourceResponse,
} from '@grafana/data';
import { getBackendSrv } from '@grafana/runtime';
import { lastValueFrom, timeout } from 'rxjs';
import {
  buildUrl,
  describeHttpError,
  filterRange,
  parseResponse,
  planRequest,
  resolveLocation,
  resolveMetrics,
  toDataFrame,
} from './openmeteo';
import { CITIES, DEFAULT_QUERY, WeatherOptions, WeatherQuery } from './types';

const CACHE_TTL_MS = 60 * 1000;
const REQUEST_TIMEOUT_MS = 15 * 1000;

export class DataSource extends DataSourceApi<WeatherQuery, WeatherOptions> {
  private proxyUrl: string;
  private options: WeatherOptions;
  private cache = new Map<string, { expires: number; data: unknown }>();

  constructor(instanceSettings: DataSourceInstanceSettings<WeatherOptions>) {
    super(instanceSettings);
    // Requests go through Grafana's data proxy (routes in plugin.json) to avoid CORS problems.
    this.proxyUrl = instanceSettings.url ?? '';
    this.options = instanceSettings.jsonData ?? {};
  }

  getDefaultQuery(): Partial<WeatherQuery> {
    return { ...DEFAULT_QUERY, city: this.options.defaultCity ?? 'istanbul' };
  }

  filterQuery(query: WeatherQuery): boolean {
    return !query.hide;
  }

  async query(request: DataQueryRequest<WeatherQuery>): Promise<DataQueryResponse> {
    const from = request.range.from.valueOf();
    const to = request.range.to.valueOf();
    const now = Date.now();
    const data: DataFrame[] = [];
    const errors: DataQueryError[] = [];

    await Promise.all(
      request.targets
        .filter((t) => !t.hide)
        .map(async (target) => {
          try {
            data.push(await this.runQuery(target, from, to, now));
          } catch (err) {
            errors.push({ refId: target.refId, message: describeHttpError(err) });
          }
        })
    );

    data.sort((a, b) => (a.refId ?? '').localeCompare(b.refId ?? ''));
    return errors.length ? { data, errors, error: errors[0] } : { data };
  }

  private async runQuery(target: WeatherQuery, from: number, to: number, now: number): Promise<DataFrame> {
    const location = resolveLocation(target, this.options);
    const metrics = resolveMetrics(target);
    const plan = planRequest(location, metrics, from, to, now);
    const route = plan.endpoint === 'forecast' ? 'openmeteo/forecast' : 'archive/archive';
    const url = buildUrl(this.proxyUrl, route, plan.params);
    const json = await this.fetchJson(url);
    const parsed = filterRange(parseResponse(json, metrics), plan.from, plan.to);
    return toDataFrame(target.refId, location.label, metrics, parsed);
  }

  /** GET with a short-lived cache so refreshes and duplicate queries don't hammer the API. */
  private async fetchJson(url: string): Promise<unknown> {
    const hit = this.cache.get(url);
    if (hit && hit.expires > Date.now()) {
      return hit.data;
    }
    const response = await lastValueFrom(
      getBackendSrv()
        .fetch<unknown>({ url, method: 'GET', showErrorAlert: false })
        .pipe(timeout(REQUEST_TIMEOUT_MS))
    );
    this.cache.set(url, { expires: Date.now() + CACHE_TTL_MS, data: response.data });
    return response.data;
  }

  async testDatasource(): Promise<TestDataSourceResponse> {
    try {
      const lat = this.options.defaultLatitude ?? CITIES.istanbul.lat;
      const lon = this.options.defaultLongitude ?? CITIES.istanbul.lon;
      const url = buildUrl(this.proxyUrl, 'openmeteo/forecast', {
        latitude: String(lat),
        longitude: String(lon),
        hourly: 'temperature_2m',
        past_days: '1',
        forecast_days: '1',
        timezone: 'UTC',
        timeformat: 'unixtime',
      });
      const response = await lastValueFrom(
        getBackendSrv()
          .fetch<unknown>({ url, method: 'GET', showErrorAlert: false })
          .pipe(timeout(REQUEST_TIMEOUT_MS))
      );
      parseResponse(response.data, ['temperature_2m']);
      return { status: 'success', message: 'Successfully connected to Open-Meteo API.' };
    } catch (err) {
      return { status: 'error', message: describeHttpError(err) };
    }
  }
}
