import React from 'react';
import { useTheme2 } from '@grafana/ui';

import { ChartSeries } from '../../utils/dataProcessor';
import { ChartMode } from '../../types';
import { createAreaPath, createLinePath } from '../../utils/chartGeometry';

interface Props {
  mode: ChartMode;
  series: ChartSeries[];
  movingAverageSeries: ChartSeries[];
  lineWidth: number;
  showPoints: boolean;
  barWidth: number;
  baseline: number;
  threshold: number | null;
  thresholdLabel: string;
  thresholdX1: number;
  thresholdX2: number;
  chartTop: number;
  scaleX: (time: number) => number;
  scaleY: (value: number, seriesIndex?: number) => number;
  getPointX: (time: number, seriesIndex: number) => number;
  getColor: (index: number) => string;
}

/** Data layers: area, line, bars, moving average, threshold line and measurement points. */
export const SeriesLayers: React.FC<Props> = (props) => {
  const theme = useTheme2();
  const { mode, scaleX, scaleY, getColor, threshold } = props;

  const exceedsThreshold = (value: number) => threshold !== null && value > threshold;

  const linePath = (item: ChartSeries, index: number) =>
    createLinePath(item.points, scaleX, (value) => scaleY(value, index));

  return (
    <>
      {/* AREA GRAPH */}

      {mode === 'area' &&
        props.series.map((item, index) => (
          <path
            data-testid="weather-area"
            key={`area-${item.id}`}
            d={createAreaPath(item.points, scaleX, (value) => scaleY(value, index), props.baseline)}
            fill={getColor(index)}
            fillOpacity={0.18}
          />
        ))}

      {/* LINE GRAPH */}

      {mode !== 'bar' &&
        props.series.map((item, index) => (
          <path
            data-testid="weather-line"
            key={item.id}
            d={linePath(item, index)}
            fill="none"
            stroke={getColor(index)}
            strokeWidth={props.lineWidth}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}

      {/* BAR GRAPH */}

      {mode === 'bar' &&
        props.series.map((item, index) =>
          item.points.map((point, pointIndex) => {
            if (point.value === null) {
              return null;
            }

            const y = scaleY(point.value, index);

            return (
              <rect
                data-testid="weather-bar"
                key={`${item.id}-bar-${pointIndex}`}
                x={props.getPointX(point.time, index) - props.barWidth / 2}
                y={Math.min(y, props.baseline)}
                width={props.barWidth}
                height={Math.abs(props.baseline - y)}
                fill={exceedsThreshold(point.value) ? '#F2495C' : getColor(index)}
                fillOpacity={0.85}
                rx={1}
              />
            );
          })
        )}

      {/* MOVING AVERAGE */}

      {props.movingAverageSeries.map((item, index) => (
        <g data-testid="weather-moving-average" key={`moving-average-${item.id}`}>
          <path
            d={linePath(item, index)}
            fill="none"
            stroke={theme.colors.background.primary}
            strokeWidth={4}
            strokeDasharray="7 4"
            pointerEvents="none"
          />

          <path
            d={linePath(item, index)}
            fill="none"
            stroke={getColor(index)}
            strokeWidth={2.5}
            strokeDasharray="7 4"
            strokeOpacity={0.95}
            strokeLinejoin="round"
            pointerEvents="none"
          />
        </g>
      ))}

      {/* THRESHOLD */}

      {threshold !== null && (
        <g>
          <line
            data-testid="weather-threshold"
            x1={props.thresholdX1}
            x2={props.thresholdX2}
            y1={scaleY(threshold)}
            y2={scaleY(threshold)}
            stroke="#F2495C"
            strokeWidth={1.5}
            strokeDasharray="6 4"
          />

          <text
            x={props.thresholdX2 - 5}
            y={Math.max(props.chartTop + 12, scaleY(threshold) - 7)}
            fill="#F2495C"
            fontSize={11}
            textAnchor="end"
          >
            {props.thresholdLabel}
          </text>
        </g>
      )}

      {/* MEASUREMENT POINTS */}

      {mode !== 'bar' &&
        props.series.map((item, index) =>
          item.points.map((point, pointIndex) => {
            if (point.value === null) {
              return null;
            }

            const above = exceedsThreshold(point.value);
            const previous = item.points[pointIndex - 1];
            const next = item.points[pointIndex + 1];
            const isolated = (!previous || previous.value === null) && (!next || next.value === null);

            // Single points between gaps are always drawn, otherwise they would be invisible.
            if (!props.showPoints && !above && !isolated) {
              return null;
            }

            return (
              <circle
                data-testid="weather-point"
                key={`${item.id}-point-${pointIndex}`}
                cx={scaleX(point.time)}
                cy={scaleY(point.value, index)}
                r={above ? 3.5 : 2.5}
                fill={above ? '#F2495C' : getColor(index)}
              />
            );
          })
        )}
    </>
  );
};
