
import { ChartSeries } from './dataProcessor';
import { ForecastResult } from '../ai/forecasting';
import { Anomaly } from '../ai/anomalyDetection';

export interface ForecastExportSeries {
  name: string;
  unit?: string;
  result: ForecastResult;
}

export interface AnomalyExportSeries {
  name: string;
  unit?: string;
  anomalies: Anomaly[];
}

type CsvCell =
  | string
  | number
  | boolean
  | null
  | undefined;

// Convert timestamps into a consistent UTC format.
export function formatCsvTimestamp(
  timestamp: number
): string {
  const date = new Date(timestamp);

  if (!Number.isFinite(date.getTime())) {
    return '';
  }

  return date.toISOString();
}

// Escape CSV cells and protect against
// spreadsheet formula injection.
export function escapeCsvCell(
  value: CsvCell
): string {
  if (value === null || value === undefined) {
    return '';
  }

  if (typeof value === 'number') {
    return Number.isFinite(value)
      ? String(value)
      : '';
  }

  let text = String(value);

  if (
    /^[\s]*[=+\-@]/.test(text) ||
    /^[\t\r\n]/.test(text)
  ) {
    text = "'" + text;
  }

  return '"' + text.replace(/"/g, '""') + '"';
}

// Generate CSV content from rows.
export function createCsv(
  headers: string[],
  rows: CsvCell[][]
): string {
  const header = headers
    .map(escapeCsvCell)
    .join(',');

  const body = rows
    .map((row) =>
      row.map(escapeCsvCell).join(',')
    )
    .join('\r\n');

  return body
    ? `${header}\r\n${body}\r\n`
    : `${header}\r\n`;
}

// Export historical measurements.
export function createMeasurementsCsv(
  series: ChartSeries[]
): string {
  const headers = [
    'Series',
    'Timestamp_UTC',
    'Value',
    'Unit',
    'Missing',
  ];

  const rows: CsvCell[][] = [];

  for (const item of series) {
    for (const point of item.points) {
      const valid =
        point.value !== null &&
        Number.isFinite(point.value);

      rows.push([
        item.name,
        formatCsvTimestamp(point.time),
        valid ? point.value : null,
        item.unit ?? '',
        !valid,
      ]);
    }
  }

  return createCsv(headers, rows);
}

// Export model predictions and evaluation metrics.
export function createForecastsCsv(
  forecasts: ForecastExportSeries[]
): string {
  const headers = [
    'Series',
    'Timestamp_UTC',
    'Predicted_Value',
    'Lower_Estimate',
    'Upper_Estimate',
    'Unit',
    'Model',
    'Forecast_Hours',
    'Validation_MAE',
    'Validation_RMSE',
    'Validation_R2',
    'Training_Samples',
    'Validation_Samples',
    'Expected_Trend',
  ];

  const rows: CsvCell[][] = [];

  for (const item of forecasts) {
    const { result } = item;

    for (const point of result.points) {
      rows.push([
        item.name,
        formatCsvTimestamp(point.time),
        point.value,
        point.lower,
        point.upper,
        item.unit ?? '',
        result.modelLabel,
        result.forecastHours,
        result.metrics.mae,
        result.metrics.rmse,
        result.metrics.r2,
        result.trainingSamples,
        result.metrics.samples,
        result.trend,
      ]);
    }
  }

  return createCsv(headers, rows);
}

// Export detected anomalies.
export function createAnomaliesCsv(
  results: AnomalyExportSeries[]
): string {
  const headers = [
    'Series',
    'Timestamp_UTC',
    'Observed_Value',
    'Expected_Value',
    'Standard_Deviation',
    'Z_Score',
    'Direction',
    'Severity',
    'Unit',
  ];

  const rows: CsvCell[][] = [];

  for (const item of results) {
    for (const anomaly of item.anomalies) {
      const zScore = Number.isFinite(
        anomaly.zScore
      )
        ? anomaly.zScore
        : anomaly.zScore > 0
          ? 'Positive infinity'
          : 'Negative infinity';

      rows.push([
        item.name,
        formatCsvTimestamp(anomaly.time),
        anomaly.value,
        anomaly.expectedValue,
        anomaly.standardDeviation,
        zScore,
        anomaly.direction,
        anomaly.severity,
        item.unit ?? '',
      ]);
    }
  }

  return createCsv(headers, rows);
}

// Generate a unique, readable export filename.
export function createExportFilename(
  category: 'measurements' | 'forecasts' | 'anomalies'
): string {
  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, '-');

  return `smartweather-${category}-${timestamp}.csv`;
}

// Download CSV directly from the browser.
export function downloadCsv(
  content: string,
  filename: string
): void {
  // UTF-8 BOM improves Excel compatibility.
  const blob = new Blob(
    ['\uFEFF', content],
    {
      type: 'text/csv;charset=utf-8;',
    }
  );

  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  link.style.display = 'none';

  try {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';

    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}

// Public export functions.
export function exportMeasurements(
  series: ChartSeries[]
): void {
  downloadCsv(
    createMeasurementsCsv(series),
    createExportFilename('measurements')
  );
}

export function exportForecasts(
  forecasts: ForecastExportSeries[]
): void {
  downloadCsv(
    createForecastsCsv(forecasts),
    createExportFilename('forecasts')
  );
}

export function exportAnomalies(
  results: AnomalyExportSeries[]
): void {
  downloadCsv(
    createAnomaliesCsv(results),
    createExportFilename('anomalies')
  );
}
