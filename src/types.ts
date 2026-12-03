import { DataSourceJsonData } from '@grafana/data';
import { DataQuery } from '@grafana/schema';

/** Open-Meteo hourly variables supported by this data source. */
export type MetricKey = 'temperature_2m' | 'relative_humidity_2m' | 'wind_speed_10m' | 'precipitation';

export interface MetricInfo {
  /** Field name in the DataFrame (Damla's panel depends on these names). */
  name: string;
  /** Grafana unit id stored in field.config.unit. */
  unit: string;
  /** Unit string Open-Meteo returns in hourly_units. */
  apiUnit: string;
  label: string;
}

export const METRICS: Record<MetricKey, MetricInfo> = {
  temperature_2m: { name: 'Temperature', unit: 'celsius', apiUnit: '°C', label: 'Temperature (°C)' },
  relative_humidity_2m: { name: 'Humidity', unit: 'percent', apiUnit: '%', label: 'Humidity (%)' },
  wind_speed_10m: { name: 'Wind speed', unit: 'velocitykmh', apiUnit: 'km/h', label: 'Wind speed (km/h)' },
  precipitation: { name: 'Precipitation', unit: 'mm/h', apiUnit: 'mm', label: 'Precipitation (mm/h)' },
};

export const ALL_METRICS: MetricKey[] = ['temperature_2m', 'relative_humidity_2m', 'wind_speed_10m', 'precipitation'];

export type CityKey = 'istanbul' | 'ankara' | 'izmir' | 'london' | 'paris' | 'berlin' | 'newyork' | 'custom';

export interface CityInfo {
  label: string;
  lat: number;
  lon: number;
}

export const CITIES: Record<Exclude<CityKey, 'custom'>, CityInfo> = {
  istanbul: { label: 'Istanbul', lat: 41.0082, lon: 28.9784 },
  ankara: { label: 'Ankara', lat: 39.9334, lon: 32.8597 },
  izmir: { label: 'Izmir', lat: 38.4237, lon: 27.1428 },
  london: { label: 'London', lat: 51.5072, lon: -0.1276 },
  paris: { label: 'Paris', lat: 48.8566, lon: 2.3522 },
  berlin: { label: 'Berlin', lat: 52.52, lon: 13.405 },
  newyork: { label: 'New York', lat: 40.7128, lon: -74.006 },
};

export interface WeatherQuery extends DataQuery {
  city?: CityKey;
  /** Only used when city === 'custom'. */
  latitude?: number;
  longitude?: number;
  metrics?: MetricKey[];
}

export const DEFAULT_QUERY: Partial<WeatherQuery> = {
  metrics: [...ALL_METRICS],
};

export interface WeatherOptions extends DataSourceJsonData {
  apiBaseUrl?: string;
  defaultCity?: CityKey;
  defaultLatitude?: number;
  defaultLongitude?: number;
  defaultPastDays?: number;
}

export const DEFAULT_API_BASE_URL = 'https://api.open-meteo.com/v1';
export const DEFAULT_PAST_DAYS = 7;
export const AUTHOR_LINE = 'Developed by Rana Neslihan Kurt — SEN0415, Fall 2026';
