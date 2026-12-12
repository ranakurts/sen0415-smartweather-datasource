import React from 'react';
import { useTheme2 } from '@grafana/ui';

import { Anomaly } from '../../ai/anomalyDetection';
import { HoverData } from '../../utils/chartInteraction';
import { DragSelection } from '../../utils/chartZoom';
import { ANOMALY_COLORS } from './constants';

export interface VisibleAnomaly extends Anomaly {
  seriesId: string;
  seriesName: string;
  seriesIndex: number;
}

interface AnomalyProps {
  anomalies: VisibleAnomaly[];
  getPointX: (time: number, seriesIndex: number) => number;
  scaleY: (value: number, seriesIndex?: number) => number;
}

/** AI anomaly markers ("!" circles coloured by severity). */
export const AnomalyMarkers: React.FC<AnomalyProps> = ({ anomalies, getPointX, scaleY }) => {
  const theme = useTheme2();

  return (
    <>
      {anomalies.map((anomaly, index) => {
        const x = getPointX(anomaly.time, anomaly.seriesIndex);
        const y = scaleY(anomaly.value, anomaly.seriesIndex);
        const color = ANOMALY_COLORS[anomaly.severity];
        const radius = anomaly.severity === 'critical' ? 6 : anomaly.severity === 'high' ? 5 : 4;

        return (
          <g data-testid="weather-anomaly" key={`${anomaly.seriesId}-${anomaly.time}-${index}`} pointerEvents="none">
            <circle cx={x} cy={y} r={radius + 4} fill={color} fillOpacity={0.2} />
            <circle cx={x} cy={y} r={radius} fill={color} stroke={theme.colors.text.primary} strokeWidth={1} />
            <text x={x} y={y + 2.5} textAnchor="middle" fontSize={8} fontWeight="bold" fill="#FFFFFF">
              !
            </text>
          </g>
        );
      })}
    </>
  );
};

interface ZoomSelectionProps {
  drag: DragSelection;
  top: number;
  height: number;
}

/** Rectangle shown while dragging to zoom. */
export const ZoomSelection: React.FC<ZoomSelectionProps> = ({ drag, top, height }) => (
  <rect
    data-testid="weather-zoom-selection"
    x={Math.min(drag.startX, drag.currentX)}
    y={top}
    width={Math.abs(drag.currentX - drag.startX)}
    height={height}
    fill="#5794F2"
    fillOpacity={0.2}
    stroke="#5794F2"
    strokeDasharray="5 4"
    pointerEvents="none"
  />
);

interface CrosshairProps {
  hoverData: HoverData;
  x: number;
  top: number;
  height: number;
  selectedAnomalies: VisibleAnomaly[];
  getPointX: (time: number, seriesIndex: number) => number;
  scaleY: (value: number, seriesIndex?: number) => number;
  getColor: (index: number) => string;
}

/** Vertical hover line with highlighted values of every series. */
export const Crosshair: React.FC<CrosshairProps> = (props) => {
  const theme = useTheme2();

  return (
    <g data-testid="weather-crosshair" pointerEvents="none">
      <line
        x1={props.x}
        x2={props.x}
        y1={props.top}
        y2={props.top + props.height}
        stroke={theme.colors.text.secondary}
        strokeDasharray="5 4"
      />

      {props.hoverData.series.map((item) => {
        if (item.point.value === null) {
          return null;
        }

        const anomaly = props.selectedAnomalies.find((entry) => entry.seriesIndex === item.seriesIndex);

        return (
          <circle
            key={`highlight-${item.id}`}
            cx={props.getPointX(item.point.time, item.seriesIndex)}
            cy={props.scaleY(item.point.value, item.seriesIndex)}
            r={5}
            fill={anomaly ? ANOMALY_COLORS[anomaly.severity] : props.getColor(item.seriesIndex)}
            stroke={theme.colors.text.primary}
            strokeWidth={2}
          />
        );
      })}
    </g>
  );
};
