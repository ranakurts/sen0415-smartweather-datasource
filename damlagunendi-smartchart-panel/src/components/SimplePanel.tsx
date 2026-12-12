
import React, { useMemo, useState, useLayoutEffect, useRef } from 'react';
import { PanelProps } from '@grafana/data';
import { useTheme2 } from '@grafana/ui';
import { SimpleOptions } from 'types';
import {
  processData,
  applySeriesUnits,
} from '../utils/dataProcessor';
import { WeatherChart } from './WeatherChart';
import { StatisticsCards } from './StatisticsCards';

interface Props extends PanelProps<SimpleOptions> {}

export const SimplePanel: React.FC<Props> = ({
  data,
  width,
  height,
  options,
}) => {
  const theme = useTheme2();

  const statsRef = useRef<HTMLDivElement>(null);
  const [statsHeight, setStatsHeight] = useState(0);

  const series = useMemo(
    () => applySeriesUnits(
      processData(data.series),
      options.seriesUnitMapping,
      options.measurementUnit
    ),
    [
      data.series,
      options.seriesUnitMapping,
      options.measurementUnit,
    ]
  );

  const showStatistics =
    options.showStatistics && series.length > 0;

  const compact = width < 500;
  const footerHeight = compact ? 24 : 28;
  const availableHeight = Math.max(0, height - footerHeight);

  // On short panels the statistics collapse to one line per series so the chart keeps enough room.
  const denseStatistics = availableHeight < 420 || series.length > 2;

  const maxStatsHeight = Math.floor(
    Math.min(
      availableHeight * 0.4,
      Math.max(0, availableHeight - 190)
    )
  );

  useLayoutEffect(() => {
    const element = statsRef.current;

    if (!showStatistics || !element) {
      setStatsHeight(0);
      return;
    }

    const updateHeight = () => {
      setStatsHeight(element.offsetHeight);
    };

    updateHeight();

    const observer = new ResizeObserver(updateHeight);

    observer.observe(element);

    return () => observer.disconnect();
  }, [showStatistics, width, height, series]);

  const chartHeight = Math.max(
    0,
    height - footerHeight -
      (showStatistics ? statsHeight : 0)
  );

  return (
    <div
      style={{
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        fontFamily: 'Open Sans, sans-serif',
      }}
    >
      {showStatistics && (
        <div
          ref={statsRef}
          style={{
            maxHeight: maxStatsHeight,
            overflowY: 'auto',
            overflowX: 'hidden',
            flexShrink: 0,
          }}
        >
          <StatisticsCards series={series} compact={compact} dense={denseStatistics} />
        </div>
      )}

      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        {series.length > 0 ? (
          <WeatherChart
            series={series}
            width={width}
            height={chartHeight}
            options={options}
          />
        ) : (
          <div
            style={{
              padding: 20,
              textAlign: 'center',
              color: theme.colors.text.secondary,
            }}
          >
            No data — Select a time series query.
          </div>
        )}
      </div>

      <div
        style={{
          height: footerHeight,
          flexShrink: 0,
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          fontSize: compact ? 9 : 11,
          padding: '0 4px',
          lineHeight: 1.2,
          overflow: 'hidden',
          fontWeight: 600,
          borderTop: `1px solid ${theme.colors.border.weak}`,
          color: theme.colors.text.secondary,
        }}
      >
        {width < 360
          ? 'Developed by Damla Günendi'
          : 'Developed by Damla Günendi — SEN0415, Fall 2026'}
      </div>
    </div>
  );
};
