import React from 'react';
import { useTheme2 } from '@grafana/ui';

import { ChartMargin } from '../../utils/chartLayout';

interface Props {
  width: number;
  margin: ChartMargin;
  chartHeight: number;
  minTime: number;
  maxTime: number;
  minValue: number;
  maxValue: number;
  xTicks: number;
  yTicks: number;
  fontSize: number;
  showGrid: boolean;
  scaleX: (time: number) => number;
  scaleY: (value: number) => number;
  formatValue: (value: number) => string;
  formatTime: (time: number) => string;
}

/** Y/X axis labels, optional grid lines and the axis borders. */
export const ChartAxes: React.FC<Props> = (props) => {
  const theme = useTheme2();
  const { margin, chartHeight } = props;

  return (
    <>
      {/* Y AXIS */}

      {Array.from({ length: props.yTicks + 1 }, (_, i) => {
        const value = props.minValue + ((props.maxValue - props.minValue) * i) / props.yTicks;
        const y = props.scaleY(value);

        return (
          <g key={`y-${i}`}>
            {props.showGrid && (
              <line
                x1={margin.left}
                x2={props.width - margin.right}
                y1={y}
                y2={y}
                stroke={theme.colors.border.weak}
                strokeDasharray="4 4"
              />
            )}

            <text
              x={margin.left - 6}
              y={y + 4}
              textAnchor="end"
              fontSize={props.fontSize}
              fill={theme.colors.text.secondary}
            >
              {props.formatValue(value)}
            </text>
          </g>
        );
      })}

      {/* X AXIS */}

      {Array.from({ length: props.xTicks + 1 }, (_, i) => {
        const time = props.minTime + ((props.maxTime - props.minTime) * i) / props.xTicks;
        const x = props.scaleX(time);

        return (
          <g key={`x-${i}`}>
            {props.showGrid && (
              <line
                x1={x}
                x2={x}
                y1={margin.top}
                y2={margin.top + chartHeight}
                stroke={theme.colors.border.weak}
                strokeDasharray="4 4"
              />
            )}

            <text
              x={x}
              y={margin.top + chartHeight + 20}
              textAnchor={i === 0 ? 'start' : i === props.xTicks ? 'end' : 'middle'}
              fontSize={Math.min(10, props.fontSize)}
              fill={theme.colors.text.secondary}
            >
              {props.formatTime(time)}
            </text>
          </g>
        );
      })}

      {/* AXIS BORDERS */}

      <line
        x1={margin.left}
        x2={margin.left}
        y1={margin.top}
        y2={margin.top + chartHeight}
        stroke={theme.colors.border.medium}
      />

      <line
        x1={margin.left}
        x2={props.width - margin.right}
        y1={margin.top + chartHeight}
        y2={margin.top + chartHeight}
        stroke={theme.colors.border.medium}
      />
    </>
  );
};
