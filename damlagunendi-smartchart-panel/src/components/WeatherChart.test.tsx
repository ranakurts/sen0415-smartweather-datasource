import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { FieldType, createDataFrame } from '@grafana/data';

import { WeatherChart } from './WeatherChart';
import { ChartSeries } from '../utils/dataProcessor';
import { SimpleOptions } from '../types';

const HOUR = 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 1);

function makeSeries(name: string, unit: string, f: (h: number) => number): ChartSeries {
  const field = createDataFrame({
    fields: [{ name, type: FieldType.number, values: [], config: { unit } }],
  }).fields[0];

  return {
    id: name,
    name,
    unit,
    field,
    points: Array.from({ length: 72 }, (_, h) => ({ time: T0 + h * HOUR, value: f(h) })),
  };
}

const series = [
  makeSeries('Temperature', 'celsius', (h) => 10 + 5 * Math.sin((2 * Math.PI * h) / 24)),
  makeSeries('Humidity', 'percent', (h) => 70 + 10 * Math.cos((2 * Math.PI * h) / 24)),
];

const options: SimpleOptions = {
  mode: 'line',
  lineColor: '#5794F2',
  lineWidth: 2,
  showGrid: true,
  showLegend: true,
  showPoints: false,
  showThreshold: false,
  threshold: 0,
  showStatistics: true,
  showTooltip: true,
  enableZoom: true,
  showAi: true,
  showAnomalies: true,
  anomalySensitivity: 2.5,
  showForecast: true,
  forecastHours: 6,
  forecastModel: 'auto',
  showMovingAverage: true,
  movingAverageWindow: 5,
  showRiskAnalysis: true,
  measurementUnit: 'auto',
  enableCsvExport: true,
};

describe('WeatherChart responsive layout', () => {
  it.each([
    [1200, 'Forecast insights', 'Risk analysis'],
    [700, 'Insights', 'Risk'],
    [320, 'AI', 'Risk'],
  ])('at %ipx shows every action with a fitting label', (width, insightsText, riskText) => {
    render(<WeatherChart series={series} width={width} height={400} options={options} />);

    const insights = screen.getByRole('button', { name: 'Forecast insights' });
    const risk = screen.getByRole('button', { name: 'Risk analysis' });

    expect(insights).toHaveTextContent(insightsText);
    expect(risk).toHaveTextContent(riskText);
    expect(screen.getByRole('button', { name: 'Reset zoom' })).toBeInTheDocument();
    expect(screen.getByLabelText('Export CSV')).toBeInTheDocument();
    expect(screen.getByTestId('weather-chart')).toBeInTheDocument();
    expect(screen.getAllByTestId('weather-line')).toHaveLength(2);
  });

  it('merges legend entries on narrow panels', () => {
    const { rerender } = render(<WeatherChart series={series} width={1200} height={400} options={options} />);
    expect(screen.getByTestId('weather-legend')).toHaveTextContent('Temperature — SMA (5)');

    rerender(<WeatherChart series={series} width={320} height={400} options={options} />);
    expect(screen.getByTestId('weather-legend')).toHaveTextContent('SMA (5)');
    expect(screen.getByTestId('weather-legend')).not.toHaveTextContent('Temperature — SMA');
  });

  it('asks to enlarge very small panels', () => {
    render(<WeatherChart series={series} width={150} height={120} options={options} />);
    expect(screen.getByText('Enlarge the panel to view the chart.')).toBeInTheDocument();
  });

  it('opens forecast insights with the baseline comparison and returns to the chart', () => {
    render(<WeatherChart series={series} width={900} height={500} options={options} />);

    fireEvent.click(screen.getByRole('button', { name: 'Forecast insights' }));
    expect(screen.getAllByTestId('baseline-comparison').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Naive (persistence)').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Back to chart' }));
    expect(screen.getByTestId('weather-chart')).toBeInTheDocument();
  });

  it('opens the risk view', () => {
    render(<WeatherChart series={series} width={900} height={500} options={options} />);
    fireEvent.click(screen.getByRole('button', { name: 'Risk analysis' }));
    expect(screen.getByText('Environmental assessment')).toBeInTheDocument();
  });
});
