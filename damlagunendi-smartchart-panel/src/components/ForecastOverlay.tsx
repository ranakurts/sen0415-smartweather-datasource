
import React from 'react';
import { useTheme2 } from '@grafana/ui';
import {
  ForecastResult,
} from '../ai/forecasting';

export interface ForecastSeries {
  id: string;
  name: string;
  seriesIndex: number;
  result: ForecastResult;
}

interface Props {
  forecasts: ForecastSeries[];
  scaleX: (time: number) => number;
  scaleY: (value: number, seriesIndex: number) => number;
  chartTop: number;
  chartHeight: number;
  showUncertainty?: boolean;
}

const FORECAST_COLORS = [
  '#B877D9',
  '#56D2CF',
  '#FADE2A',
  '#FF9830',
  '#E075B2',
  '#8AB8FF',
];

export function getForecastColor(
  index: number
): string {
  return FORECAST_COLORS[
    index % FORECAST_COLORS.length
  ];
}

export const ForecastOverlay: React.FC<Props> = ({
  forecasts,
  scaleX,
  scaleY,
  chartTop,
  chartHeight,
  showUncertainty = true,
}) => {
  const theme = useTheme2();

  if (forecasts.length === 0) {
    return null;
  }

  const validForecasts = forecasts.filter(
    (item) => item.result.points.length > 0
  );

  if (validForecasts.length === 0) {
    return null;
  }

  const lastObservedTime = Math.max(
    ...validForecasts.map(
      (item) => item.result.lastObservedTime
    )
  );

  const forecastEndTime = Math.max(
    ...validForecasts.map((item) => {
      const points = item.result.points;

      return points[points.length - 1].time;
    })
  );

  const boundaryX = scaleX(lastObservedTime);

  const endX = scaleX(forecastEndTime);

  return (
    <g data-testid="weather-forecast" pointerEvents="none">

      {/* FUTURE FORECAST REGION */}

      <rect
        x={boundaryX}
        y={chartTop}
        width={Math.max(0, endX - boundaryX)}
        height={chartHeight}
        fill="#B877D9"
        fillOpacity={0.06}
      />

      {/* UNCERTAINTY BANDS */}

      {showUncertainty &&
        validForecasts.map((item) => {
          const { result, seriesIndex } = item;

          const color = getForecastColor(
            seriesIndex
          );

          const upperPath = result.points
            .map(
              (point, index) =>
                `${index === 0 ? 'M' : 'L'} ` +
                `${scaleX(point.time)} ` +
                `${scaleY(point.upper, seriesIndex)}`
            )
            .join(' ');

          const lowerPath = [...result.points]
            .reverse()
            .map(
              (point) =>
                `L ${scaleX(point.time)} ` +
                `${scaleY(point.lower, seriesIndex)}`
            )
            .join(' ');

          const bandPath =
            `${upperPath} ${lowerPath} Z`;

          return (
            <path
              data-testid="weather-forecast-band"
              key={`forecast-band-${item.id}`}
              d={bandPath}
              fill={color}
              fillOpacity={0.14}
              stroke="none"
            />
          );
        })}

      {/* FORECAST LINES */}

      {validForecasts.map((item) => {
        const { result, seriesIndex } = item;

        const color = getForecastColor(
          seriesIndex
        );

        const startX = scaleX(
          result.lastObservedTime
        );

        const startY = scaleY(result.latestValue, seriesIndex);

        const connectionPath =
          `M ${startX} ${startY} ` +
          `L ${scaleX(result.points[0].time)} ` +
          `${scaleY(result.points[0].value, seriesIndex)}`;

        const forecastPath = result.points
          .map(
            (point, index) =>
              `${index === 0 ? 'M' : 'L'} ` +
              `${scaleX(point.time)} ` +
              `${scaleY(point.value, seriesIndex)}`
          )
          .join(' ');

        const finalPoint =
          result.points[result.points.length - 1];

        return (
          <g key={`forecast-line-${item.id}`}>

            {/* CONNECT HISTORY TO FORECAST */}

            <path
              d={connectionPath}
              fill="none"
              stroke={color}
              strokeWidth={1.5}
              strokeDasharray="3 5"
              strokeOpacity={0.6}
            />

            {/* PREDICTION LINE */}

            <path
              data-testid="weather-forecast-line"
              d={forecastPath}
              fill="none"
              stroke={color}
              strokeWidth={2.5}
              strokeDasharray="7 4"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {/* FORECAST MEASUREMENT POINTS */}

            {result.points.map((point, index) => (
              <circle
                data-testid="weather-forecast-point"
                key={`${item.id}-forecast-${index}`}
                cx={scaleX(point.time)}
                cy={scaleY(point.value, seriesIndex)}
                r={2.5}
                fill={color}
              />
            ))}

            {/* FINAL FORECAST VALUE */}

            <circle
              cx={scaleX(finalPoint.time)}
              cy={scaleY(finalPoint.value, seriesIndex)}
              r={5}
              fill={color}
              stroke={theme.colors.text.primary}
              strokeWidth={1.5}
            />

          </g>
        );
      })}

      {/* HISTORY / FORECAST BOUNDARY */}

      <line
        x1={boundaryX}
        x2={boundaryX}
        y1={chartTop}
        y2={chartTop + chartHeight}
        stroke={theme.colors.text.secondary}
        strokeWidth={1}
        strokeDasharray="4 4"
      />

      {/* FORECAST REGION LABEL */}

      {endX - boundaryX > 90 && (
        <text
          x={(boundaryX + endX) / 2}
          y={chartTop + 12}
          fontSize={10}
          fontWeight={600}
          textAnchor="middle"
          fill="#B877D9"
        >
          Forecast
        </text>
      )}

    </g>
  );
};
