
import React from 'react';
import {
  getDisplayProcessor,
  formattedValueToString,
} from '@grafana/data';
import { useTheme2 } from '@grafana/ui';
import { ChartSeries } from '../utils/dataProcessor';
import {
  HoverData,
  formatTooltipTime,
} from '../utils/chartInteraction';

interface Props {
  hoverData: HoverData;
  series: ChartSeries[];
  x: number;
  y: number;
  width: number;
  height: number;
  pinned: boolean;
  getColor: (index: number) => string;
}

export const ChartTooltip: React.FC<Props> = ({
  hoverData,
  series,
  x,
  y,
  width,
  height,
  pinned,
  getColor,
}) => {
  const theme = useTheme2();

  const tooltipWidth = Math.min(
    280,
    Math.max(0, width - 16)
  );

  const tooltipHeight = Math.min(
    88 + hoverData.series.length * 26,
    Math.max(0, height - 16)
  );

  const left = Math.max(
    8,
    Math.min(
      width - tooltipWidth - 8,
      x + tooltipWidth + 16 > width
        ? x - tooltipWidth - 12
        : x + 12
    )
  );

  const top = Math.max(
    8,
    Math.min(
      y,
      height - tooltipHeight - 8
    )
  );

  return (
    <div
      data-testid="weather-tooltip"
      style={{
        position: 'absolute',
        left,
        top,
        width: tooltipWidth,
        maxHeight: tooltipHeight,
        padding: 12,
        boxSizing: 'border-box',
        background:
          theme.colors.background.primary,
        border:
          `1px solid ${theme.colors.border.medium}`,
        borderRadius: 8,
        boxShadow: '0 4px 18px rgba(0,0,0,0.25)',
        pointerEvents: 'none',
        overflow: 'hidden',
        zIndex: 20,
        fontSize: 12,
      }}
    >
      <div
        style={{
          fontWeight: 600,
          marginBottom: 8,
          color: theme.colors.text.primary,
        }}
      >
        {formatTooltipTime(hoverData.time)}
      </div>

      <div
        style={{
          height: 1,
          background: theme.colors.border.weak,
          marginBottom: 8,
        }}
      />

      {hoverData.series.map((item) => {
        const source = series[item.seriesIndex];

        if (!source) {
          return null;
        }

        const display = getDisplayProcessor({
          field: source.field,
          theme,
        });

        const value =
          item.point.value === null
            ? 'N/A'
            : formattedValueToString(
                display(item.point.value)
              );

        const color = getColor(
          item.seriesIndex
        );

        return (
          <div
            key={item.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              marginBottom: 8,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                minWidth: 0,
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: color,
                  flexShrink: 0,
                }}
              />

              <span
                style={{
                  color:
                    theme.colors.text.secondary,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {item.name}
              </span>
            </div>

            <span
              style={{
                fontWeight: 600,
                color,
                whiteSpace: 'nowrap',
              }}
            >
              {value}
            </span>
          </div>
        );
      })}

      <div
        style={{
          borderTop:
            `1px solid ${theme.colors.border.weak}`,
          paddingTop: 7,
          marginTop: 4,
          fontSize: 10,
          color: pinned
            ? theme.colors.success.text
            : theme.colors.text.secondary,
        }}
      >
        {pinned
          ? 'Pinned — Click chart to release'
          : 'Click chart to pin this measurement'}
      </div>
    </div>
  );
};
