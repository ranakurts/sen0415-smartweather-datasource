import { dateTime, DataQueryRequest, DataSourceInstanceSettings } from '@grafana/data';
import { of, throwError } from 'rxjs';
import { DataSource } from '../datasource';
import { WeatherOptions, WeatherQuery } from '../types';

const fetchMock = jest.fn();
jest.mock('@grafana/runtime', () => ({
  ...jest.requireActual('@grafana/runtime'),
  getBackendSrv: () => ({ fetch: fetchMock }),
}));

const H = 3600;
const NOW = Date.UTC(2026, 11, 3, 12);
const T = NOW / 1000;

function settings(): DataSourceInstanceSettings<WeatherOptions> {
  return ({
    id: 1,
    uid: 'sw',
    type: 'ranakurt-smartweather-datasource',
    name: 'SmartWeather',
    url: '/api/datasources/proxy/uid/sw',
    jsonData: { apiBaseUrl: 'https://api.open-meteo.com/v1' },
    meta: {} as any,
    readOnly: false,
    access: 'proxy',
  } as unknown) as DataSourceInstanceSettings<WeatherOptions>;
}

function response() {
  return {
    hourly_units: { temperature_2m: '°C', relative_humidity_2m: '%', wind_speed_10m: 'km/h', precipitation: 'mm' },
    hourly: {
      time: [T - 2 * H, T - H, T, T + H],
      temperature_2m: [1, 2, 3, 99],
      relative_humidity_2m: [50, 51, 52, 99],
      wind_speed_10m: [5, 6, 7, 99],
      precipitation: [0, 0, 0.1, 99],
    },
  };
}

function request(targets: WeatherQuery[], hours = 3): DataQueryRequest<WeatherQuery> {
  return {
    targets,
    range: { from: dateTime(NOW - hours * H * 1000), to: dateTime(NOW + 24 * H * 1000), raw: { from: '', to: '' } },
  } as unknown as DataQueryRequest<WeatherQuery>;
}

beforeEach(() => {
  fetchMock.mockReset();
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
});
afterEach(() => jest.restoreAllMocks());

describe('DataSource.query', () => {
  it('calls Open-Meteo through the data proxy and returns a DataFrame without future points', async () => {
    fetchMock.mockReturnValue(of({ data: response() }));
    const res = await new DataSource(settings()).query(request([{ refId: 'A', city: 'istanbul' }]));
    expect(fetchMock.mock.calls[0][0].url).toMatch(/^\/api\/datasources\/proxy\/uid\/sw\/openmeteo\/forecast\?latitude=41.0082/);
    const frame = res.data[0];
    expect(frame.name).toBe('Istanbul Weather');
    expect(frame.fields[0].values).toEqual([(T - 2 * H) * 1000, (T - H) * 1000, T * 1000]);
    expect(frame.fields[1].values).toEqual([1, 2, 3]);
  });

  it('runs several queries and keeps refIds', async () => {
    fetchMock.mockReturnValue(of({ data: response() }));
    const res = await new DataSource(settings()).query(
      request([
        { refId: 'A', city: 'istanbul', metrics: ['temperature_2m'] },
        { refId: 'B', city: 'london', metrics: ['precipitation', 'wind_speed_10m'] },
      ])
    );
    expect(res.data.map((f) => f.refId)).toEqual(['A', 'B']);
    expect(res.data[1].fields.map((f: any) => f.name)).toEqual(['Time', 'Wind speed', 'Precipitation']);
  });

  it('skips hidden queries and caches identical requests', async () => {
    fetchMock.mockReturnValue(of({ data: response() }));
    const ds = new DataSource(settings());
    await ds.query(request([{ refId: 'A' }, { refId: 'B', hide: true }]));
    await ds.query(request([{ refId: 'A' }]));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports a readable error per query without crashing', async () => {
    fetchMock.mockReturnValue(throwError(() => ({ status: 429 })));
    const res = await new DataSource(settings()).query(request([{ refId: 'A' }]));
    expect(res.data).toEqual([]);
    expect(res.errors?.[0]).toMatchObject({ refId: 'A', message: expect.stringMatching(/rate limit/) });
  });

  it('reports invalid coordinates without calling the API', async () => {
    const res = await new DataSource(settings()).query(request([{ refId: 'A', city: 'custom', latitude: 200, longitude: 0 }]));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.errors?.[0].message).toMatch(/latitude/);
  });
});

describe('DataSource.testDatasource', () => {
  it('returns success when the API answers', async () => {
    fetchMock.mockReturnValue(of({ data: response() }));
    await expect(new DataSource(settings()).testDatasource()).resolves.toEqual({
      status: 'success',
      message: 'Successfully connected to Open-Meteo API.',
    });
  });
  it('returns an error message when the API is unreachable', async () => {
    fetchMock.mockReturnValue(throwError(() => ({ status: 500 })));
    const res = await new DataSource(settings()).testDatasource();
    expect(res.status).toBe('error');
    expect(res.message).toMatch(/server error/);
  });
});
