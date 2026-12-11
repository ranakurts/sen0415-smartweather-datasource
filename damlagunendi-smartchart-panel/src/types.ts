
export type ChartMode = 'line' | 'bar' | 'area';

export type ForecastModel =
  | 'auto'
  | 'linear'
  | 'exponential';

export type MeasurementUnit =
  | 'auto'
  | 'celsius'
  | 'fahrenheit'
  | 'kelvin'
  | 'percent'
  | 'percentunit'
  | 'velocitykmh'
  | 'velocityms'
  | 'mph'
  | 'mm/h';

export interface SimpleOptions {
  mode: ChartMode;

  lineColor: string;
  lineWidth: number;
  showGrid: boolean;
  showLegend: boolean;
  showPoints: boolean;

  showThreshold: boolean;
  threshold: number;

  showStatistics: boolean;
  showTooltip: boolean;
  enableZoom: boolean;

  showAi: boolean;
  showAnomalies: boolean;
  anomalySensitivity: number;

  showForecast: boolean;
  forecastHours: number;
  forecastModel: ForecastModel;

  showMovingAverage: boolean;
  movingAverageWindow: number;

  showRiskAnalysis: boolean;
  measurementUnit: MeasurementUnit;
  seriesUnitMapping?: string;
  enableCsvExport: boolean;
}
