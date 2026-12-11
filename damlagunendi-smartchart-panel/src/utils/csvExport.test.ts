
import {
  formatCsvTimestamp,
  escapeCsvCell,
  createCsv,
  createExportFilename,
  createMeasurementsCsv,
  createForecastsCsv,
  createAnomaliesCsv,
} from './csvExport';

import { generateForecast } from '../ai/forecasting';
import { ChartSeries } from './dataProcessor';

describe('CSV timestamp formatting', () => {
  test('formats timestamps in UTC', () => {
    expect(
      formatCsvTimestamp(
        Date.UTC(2026, 11, 2, 12, 30, 0)
      )
    ).toBe('2026-12-02T12:30:00.000Z');
  });

  test('formats Unix epoch correctly', () => {
    expect(
      formatCsvTimestamp(0)
    ).toBe('1970-01-01T00:00:00.000Z');
  });

  test('rejects invalid timestamps', () => {
    expect(formatCsvTimestamp(NaN)).toBe('');
  });

  test('rejects infinite timestamps', () => {
    expect(formatCsvTimestamp(Infinity)).toBe('');
  });
});

describe('CSV cell formatting', () => {
  test('preserves numerical values', () => {
    expect(escapeCsvCell(32.5)).toBe('32.5');
  });

  test('preserves negative numerical values', () => {
    expect(escapeCsvCell(-10)).toBe('-10');
  });

  test('preserves zero', () => {
    expect(escapeCsvCell(0)).toBe('0');
  });

  test('handles null values', () => {
    expect(escapeCsvCell(null)).toBe('');
  });

  test('handles undefined values', () => {
    expect(escapeCsvCell(undefined)).toBe('');
  });

  test('handles NaN values', () => {
    expect(escapeCsvCell(NaN)).toBe('');
  });

  test('handles infinite values', () => {
    expect(escapeCsvCell(Infinity)).toBe('');
  });

  test('quotes text values', () => {
    expect(
      escapeCsvCell('Temperature')
    ).toBe('"Temperature"');
  });

  test('escapes embedded commas', () => {
    expect(
      escapeCsvCell('Temperature, Humidity')
    ).toBe('"Temperature, Humidity"');
  });

  test('escapes double quotes', () => {
    expect(
      escapeCsvCell('Sensor "A"')
    ).toBe('"Sensor ""A"""');
  });

  test('preserves Turkish characters', () => {
    expect(
      escapeCsvCell('Sıcaklık Ölçümü')
    ).toBe('"Sıcaklık Ölçümü"');
  });

  test('handles boolean values', () => {
    expect(escapeCsvCell(true)).toBe('"true"');
    expect(escapeCsvCell(false)).toBe('"false"');
  });

  test('preserves multiline text', () => {
    expect(
      escapeCsvCell('First line\nSecond line')
    ).toBe('"First line\nSecond line"');
  });
});

describe('Spreadsheet formula injection protection', () => {
  test.each([
    '=1+1',
    '+SUM(A1:A5)',
    '-10+20',
    '@SUM(A1:A5)',
    '  =1+1',
    '\t=1+1',
  ])(
    'protects potentially unsafe text: %s',
    (value) => {
      expect(
        escapeCsvCell(value)
      ).toBe(`"'${value}"`);
    }
  );

  test('does not modify negative numbers', () => {
    expect(escapeCsvCell(-25)).toBe('-25');
  });

  test('does not modify normal text', () => {
    expect(
      escapeCsvCell('Weather station')
    ).toBe('"Weather station"');
  });
});

describe('CSV document generation', () => {
  test('creates headers and data rows', () => {
    const csv = createCsv(
      ['Name', 'Value'],
      [
        ['Temperature', 32],
        ['Humidity', 75],
      ]
    );

    expect(csv).toBe(
      '"Name","Value"\r\n' +
      '"Temperature",32\r\n' +
      '"Humidity",75\r\n'
    );
  });

  test('creates a header-only document', () => {
    expect(
      createCsv(['Name', 'Value'], [])
    ).toBe('"Name","Value"\r\n');
  });

  test('preserves missing cells', () => {
    expect(
      createCsv(
        ['Name', 'Value'],
        [['Temperature', null]]
      )
    ).toBe(
      '"Name","Value"\r\n' +
      '"Temperature",\r\n'
    );
  });

  test('generates consistent line endings', () => {
    const csv = createCsv(
      ['Value'],
      [[10], [20], [30]]
    );

    expect(
      csv.split('\r\n').filter(Boolean)
    ).toHaveLength(4);
  });
});

describe('Historical measurement export', () => {
  const series: ChartSeries[] = [
    {
      id: 'temperature-1',
      name: 'Temperature',
      unit: 'celsius',
      points: [
        { time: 0, value: 32 },
        { time: 3600000, value: null },
        { time: 7200000, value: 34 },
      ],
    } as ChartSeries,
  ];

  test('creates correct measurement headers', () => {
    const csv = createMeasurementsCsv(series);

    expect(csv).toContain(
      '"Series","Timestamp_UTC","Value","Unit","Missing"'
    );
  });

  test('exports valid measurements', () => {
    const csv = createMeasurementsCsv(series);

    expect(csv).toContain(
      '"Temperature","1970-01-01T00:00:00.000Z",32,"celsius","false"'
    );
  });

  test('marks missing measurements', () => {
    const csv = createMeasurementsCsv(series);

    expect(csv).toContain(
      '"Temperature","1970-01-01T01:00:00.000Z",,"celsius","true"'
    );
  });

  test('exports every measurement', () => {
    const csv = createMeasurementsCsv(series);

    expect(
      csv.split('\r\n').filter(Boolean)
    ).toHaveLength(4);
  });

  test('handles an empty dataset', () => {
    const csv = createMeasurementsCsv([]);

    expect(
      csv.split('\r\n').filter(Boolean)
    ).toHaveLength(1);
  });

  test('exports multiple series', () => {
    const humidity = {
      ...series[0],
      id: 'humidity-1',
      name: 'Humidity',
      unit: 'percent',
      points: [
        { time: 0, value: 75 },
      ],
    };

    const csv = createMeasurementsCsv([
      ...series,
      humidity,
    ]);

    expect(csv).toContain('"Temperature"');
    expect(csv).toContain('"Humidity"');
    expect(csv).toContain('"percent"');

    expect(
      csv.split('\r\n').filter(Boolean)
    ).toHaveLength(5);
  });
});

describe('Forecast CSV export', () => {
  const data = Array.from(
    { length: 30 },
    (_, index) => ({
      time: index * 3600000,
      value: 10 + index * 2,
    })
  );

  test('exports six forecast measurements', () => {
    const result = generateForecast(
      data,
      6,
      'linear'
    );

    expect(result).not.toBeNull();

    if (!result) {
      throw new Error('Forecast generation failed.');
    }

    const csv = createForecastsCsv([
      {
        name: 'Temperature',
        unit: 'celsius',
        result,
      },
    ]);

    expect(
      csv.split('\r\n').filter(Boolean)
    ).toHaveLength(7);

    expect(csv).toContain('Linear Regression');
    expect(csv).toContain('"celsius"');
  });

  test('includes prediction range headers', () => {
    const csv = createForecastsCsv([]);

    expect(csv).toContain('Predicted_Value');
    expect(csv).toContain('Lower_Estimate');
    expect(csv).toContain('Upper_Estimate');
  });

  test('includes model evaluation headers', () => {
    const csv = createForecastsCsv([]);

    expect(csv).toContain('Validation_MAE');
    expect(csv).toContain('Validation_RMSE');
    expect(csv).toContain('Validation_R2');
  });

  test('handles unavailable forecasts', () => {
    const csv = createForecastsCsv([]);

    expect(
      csv.split('\r\n').filter(Boolean)
    ).toHaveLength(1);
  });
});

describe('Anomaly CSV export', () => {
  test('includes anomaly measurement headers', () => {
    const csv = createAnomaliesCsv([]);

    expect(csv).toContain('Observed_Value');
    expect(csv).toContain('Expected_Value');
    expect(csv).toContain('Standard_Deviation');
  });

  test('includes anomaly classification headers', () => {
    const csv = createAnomaliesCsv([]);

    expect(csv).toContain('Z_Score');
    expect(csv).toContain('Direction');
    expect(csv).toContain('Severity');
  });

  test('handles unavailable anomaly data', () => {
    const csv = createAnomaliesCsv([]);

    expect(
      csv.split('\r\n').filter(Boolean)
    ).toHaveLength(1);
  });
});

describe('CSV filename generation', () => {
  test('generates measurement filenames', () => {
    const filename = createExportFilename(
      'measurements'
    );

    expect(filename).toMatch(
      /^smartweather-measurements-.*\.csv$/
    );
  });

  test('generates forecast filenames', () => {
    const filename = createExportFilename(
      'forecasts'
    );

    expect(filename).toMatch(
      /^smartweather-forecasts-.*\.csv$/
    );
  });

  test('generates anomaly filenames', () => {
    const filename = createExportFilename(
      'anomalies'
    );

    expect(filename).toMatch(
      /^smartweather-anomalies-.*\.csv$/
    );
  });

  test('avoids invalid Windows filename characters', () => {
    const filename = createExportFilename(
      'measurements'
    );

    expect(filename).not.toMatch(
      /[<>:"/\\|?*]/
    );
  });
});
