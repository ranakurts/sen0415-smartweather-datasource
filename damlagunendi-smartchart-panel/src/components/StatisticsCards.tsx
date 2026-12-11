
import React from 'react';
import {
  getDisplayProcessor,
  formattedValueToString,
} from '@grafana/data';
import { useTheme2 } from '@grafana/ui';
import {
  ChartSeries,
  calculateStatistics,
} from '../utils/dataProcessor';

interface Props {
  series: ChartSeries[];
  compact?: boolean;
}

export const StatisticsCards: React.FC<Props> = ({
  series,
  compact = false,
}) => {
  const theme = useTheme2();

  return (
    <div
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: 6,
        boxSizing: 'border-box',
      }}
    >
      {series.map((item) => {
        const stats = calculateStatistics(item.points);

        const display = getDisplayProcessor({
          field: item.field,
          theme,
        });

        const format = (value: number | null) =>
          value === null
            ? 'N/A'
            : formattedValueToString(display(value));

        const cards = [
          {
            label: 'Latest value',
            value: stats.latest,
            color: '#5794F2',
          },
          {
            label: 'Average',
            value: stats.average,
            color: '#B877D9',
          },
          {
            label: 'Minimum',
            value: stats.min,
            color: '#73BF69',
          },
          {
            label: 'Maximum',
            value: stats.max,
            color: '#FF9830',
          },
        ];

        return (
          <div key={item.id}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                marginBottom: 5,
                color: theme.colors.text.secondary,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {item.name}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns:
                  compact
                    ? 'repeat(2, minmax(0, 1fr))'
                    : 'repeat(auto-fit, minmax(100px, 1fr))',
                gap: 6,
              }}
            >
              {cards.map((card) => (
                <div
                  key={card.label}
                  style={{
                    background:
                      theme.colors.background.secondary,
                    border:
                      `1px solid ${theme.colors.border.weak}`,
                    borderLeft:
                      `3px solid ${card.color}`,
                    borderRadius: 6,
                    padding: compact ? '4px 6px' : '7px 10px',
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      fontSize: 10,
                      color: theme.colors.text.secondary,
                    }}
                  >
                    {card.label}
                  </div>

                  <div
                    style={{
                      fontSize: compact ? 14 : 18,
                      fontWeight: 600,
                      color: card.color,
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {format(card.value)}
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 4,
                fontSize: 10,
                marginTop: 5,
                color: theme.colors.text.secondary,
              }}
            >
              <span>
                Measurements: {stats.count}
              </span>

              <span>
                Missing: {stats.missingCount}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
