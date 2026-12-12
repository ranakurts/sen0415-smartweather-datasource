import React from 'react';

import { ChartSeries } from '../../utils/dataProcessor';
import { LayoutTier } from '../../utils/chartLayout';
import { ForecastSeries, getForecastColor } from '../ForecastOverlay';

interface Props {
  tier: LayoutTier;
  height: number;
  series: ChartSeries[];
  movingAverageSeries: ChartSeries[];
  movingAverageWindow: number;
  forecasts: ForecastSeries[];
  anomalyCount: number | null;
  getColor: (index: number) => string;
}

const itemStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  flexShrink: 0,
};

const DashedSwatch: React.FC<{ color: string; dash: string }> = ({ color, dash }) => (
  <svg width={20} height={8}>
    <line x1={0} x2={20} y1={4} y2={4} stroke={color} strokeWidth={2} strokeDasharray={dash} />
  </svg>
);

/**
 * Legend under the chart. On narrow panels the moving-average and forecast
 * entries are merged into one item each so the series names stay readable.
 */
export const ChartLegend: React.FC<Props> = (props) => {
  const narrow = props.tier === 'narrow';

  return (
    <div
      data-testid="weather-legend"
      style={{
        height: props.height,
        display: 'flex',
        alignItems: 'center',
        gap: narrow ? 10 : 18,
        padding: narrow ? '0 4px' : '0 8px',
        boxSizing: 'border-box',
        overflowX: 'auto',
        whiteSpace: 'nowrap',
        fontSize: narrow ? 10 : 11,
      }}
    >
      {props.series.map((item, index) => (
        <div key={item.id} style={itemStyle} title={item.name}>
          <span style={{ width: 12, height: 4, borderRadius: 2, background: props.getColor(index) }} />
          <span>{item.name}</span>
        </div>
      ))}

      {narrow ? (
        <>
          {props.movingAverageSeries.length > 0 && (
            <div style={itemStyle} title={`Simple moving average (${props.movingAverageWindow})`}>
              <DashedSwatch color={props.getColor(0)} dash="5 3" />
              <span>SMA ({props.movingAverageWindow})</span>
            </div>
          )}

          {props.forecasts.length > 0 && (
            <div style={itemStyle} title={props.forecasts.map((item) => item.result.modelLabel).join(', ')}>
              <DashedSwatch color={getForecastColor(props.forecasts[0].seriesIndex)} dash="7 4" />
              <span>Forecast ({props.forecasts[0].result.forecastHours}h)</span>
            </div>
          )}
        </>
      ) : (
        <>
          {props.movingAverageSeries.map((item, index) => (
            <div key={`legend-${item.id}`} style={itemStyle}>
              <DashedSwatch color={props.getColor(index)} dash="5 3" />
              <span>
                {props.series[index]?.name} — SMA ({props.movingAverageWindow})
              </span>
            </div>
          ))}

          {props.forecasts.map((item) => (
            <div key={`forecast-legend-${item.id}`} title={item.result.modelLabel} style={itemStyle}>
              <DashedSwatch color={getForecastColor(item.seriesIndex)} dash="7 4" />
              <span>
                {item.name} — Forecast ({item.result.forecastHours}h)
              </span>
            </div>
          ))}
        </>
      )}

      {props.anomalyCount !== null && (
        <div style={itemStyle}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#F2495C' }} />
          <span>AI Anomaly ({props.anomalyCount})</span>
        </div>
      )}
    </div>
  );
};
