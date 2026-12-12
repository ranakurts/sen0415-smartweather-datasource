
import React from 'react';
import {
  getDisplayProcessor,
  formattedValueToString,
} from '@grafana/data';
import { useTheme2 } from '@grafana/ui';

import { ChartSeries } from '../utils/dataProcessor';
import {
  ForecastModel,
} from '../types';

import {
  generateForecastInsight,
  prepareForecastData,
} from '../ai/forecasting';
import { runBacktest } from '../ai/backtest';
import { BaselineComparison } from './BaselineComparison';

import {
  ForecastSeries,
  getForecastColor,
} from './ForecastOverlay';

interface Props {
  forecasts: ForecastSeries[];
  series: ChartSeries[];
  requestedModel: ForecastModel;
}

interface MetricCardProps {
  label: string;
  value: string;
  color?: string;
  description?: string;
}

const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  color,
  description,
}) => {
  const theme = useTheme2();

  return (
    <div
      title={description}
      style={{
        background: theme.colors.background.secondary,
        border: `1px solid ${theme.colors.border.weak}`,
        borderLeft: `3px solid ${
          color ?? theme.colors.border.medium
        }`,
        borderRadius: 6,
        padding: '8px 10px',
        minWidth: 0,
      }}
    >
      <div
        style={{
          fontSize: 10,
          marginBottom: 4,
          color: theme.colors.text.secondary,
        }}
      >
        {label}
      </div>

      <div
        style={{
          fontSize: 18,
          fontWeight: 600,
          overflowWrap: 'anywhere',
          color: color ?? theme.colors.text.primary,
        }}
      >
        {value}
      </div>
    </div>
  );
};

const formatMetric = (
  value: number | null
): string =>
  value === null || !Number.isFinite(value)
    ? 'N/A'
    : value.toFixed(3);

export const ForecastInsights: React.FC<Props> = ({
  forecasts,
  series,
  requestedModel,
}) => {
  const theme = useTheme2();

  if (forecasts.length === 0) {
    return (
      <div
        style={{
          padding: 12,
          fontSize: 12,
          color: theme.colors.text.secondary,
        }}
      >
        At least 10 valid historical measurements
        are required for forecasting.
      </div>
    );
  }

  return (
    <div
      style={{
        width: '100%',
        padding: 8,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <span
          style={{
            color: '#B877D9',
            fontWeight: 700,
            fontSize: 14,
          }}
        >
          AI Forecast Insights
        </span>

        <span
          style={{
            fontSize: 10,
            color: theme.colors.text.secondary,
          }}
        >
          Statistical time series analysis
        </span>
      </div>

      {forecasts.map((item) => {
        const { result } = item;

        const source = series[item.seriesIndex];

        if (!source) {
          return null;
        }

        const color = getForecastColor(
          item.seriesIndex
        );

        const display = getDisplayProcessor({
          field: source.field,
          theme,
        });

        const formatValue = (value: number) =>
          formattedValueToString(display(value));

        const comparison = [
          {
            id: 'linear',
            label: 'Linear Regression',
            metrics: result.comparison.linear,
          },
          {
            id: 'exponential',
            label: 'Exponential Smoothing',
            metrics: result.comparison.exponential,
          },
        ];

        const maxMae = Math.max(
          0.000001,
          ...comparison
            .map((model) => model.metrics.mae)
            .filter(Number.isFinite)
        );

        const bestModel =
          result.comparison.linear.mae <=
          result.comparison.exponential.mae
            ? 'linear'
            : 'exponential';

        const trendLabel =
          result.trend === 'increasing'
            ? 'Increasing'
            : result.trend === 'decreasing'
              ? 'Decreasing'
              : 'Stable';

        const trendColor =
          result.trend === 'stable'
            ? '#73BF69'
            : '#FFB357';

        const finalPoint =
          result.points[result.points.length - 1];

        const changeText =
          `${result.change > 0 ? '+' : ''}` +
          result.change.toFixed(2);

        return (
          <section
            key={item.id}
            style={{
              border: `1px solid ${theme.colors.border.medium}`,
              borderRadius: 8,
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            {/* SERIES HEADER */}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                }}
              >
                <span
                  style={{
                    width: 9,
                    height: 9,
                    background: color,
                    borderRadius: '50%',
                  }}
                />

                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  {item.name}
                </span>
              </div>

              <span
                style={{
                  color,
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                {result.forecastHours}h Forecast
              </span>
            </div>

            {/* SELECTED MODEL */}

            <div
              style={{
                padding: 10,
                background: theme.colors.background.secondary,
                borderRadius: 6,
              }}
            >
              <div
                style={{
                  fontSize: 10,
                  color: theme.colors.text.secondary,
                }}
              >
                Selected model
              </div>

              <div
                style={{
                  fontSize: 17,
                  color,
                  fontWeight: 600,
                  marginTop: 3,
                  marginBottom: 5,
                }}
              >
                {result.modelLabel}
              </div>

              <div
                style={{
                  fontSize: 10,
                  color: theme.colors.text.secondary,
                }}
              >
                {requestedModel === 'auto'
                  ? 'Automatically selected using the lowest validation MAE.'
                  : 'Manually selected by the user.'}
              </div>
            </div>

            {/* MODEL PERFORMANCE */}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns:
                  'repeat(auto-fit, minmax(95px, 1fr))',
                gap: 6,
              }}
            >
              <MetricCard
                label="MAE"
                value={formatMetric(result.metrics.mae)}
                color="#5794F2"
                description="Mean Absolute Error. Lower values are better."
              />

              <MetricCard
                label="RMSE"
                value={formatMetric(result.metrics.rmse)}
                color="#56D2CF"
                description="Root Mean Squared Error. Lower values are better."
              />

              <MetricCard
                label="R²"
                value={formatMetric(result.metrics.r2)}
                color="#B877D9"
                description="Coefficient of determination on validation data."
              />

              <MetricCard
                label="Validation samples"
                value={String(result.metrics.samples)}
                color="#FF9830"
              />
            </div>

            {/* MODEL COMPARISON */}

            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              Model comparison — Validation MAE
            </div>

            {comparison.map((model) => {
              const isSelected =
                model.id === result.model;

              const isBest =
                model.id === bestModel;

              const valid = Number.isFinite(
                model.metrics.mae
              );

              const percentage = valid
                ? Math.max(
                    0,
                    Math.min(
                      100,
                      model.metrics.mae / maxMae * 100
                    )
                  )
                : 0;

              return (
                <div key={model.id}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      fontSize: 11,
                      marginBottom: 5,
                      gap: 6,
                    }}
                  >
                    <span>
                      {model.label}

                      {isSelected && (
                        <span
                          style={{
                            color,
                            fontSize: 10,
                            marginLeft: 6,
                          }}
                        >
                          Selected
                        </span>
                      )}

                      {isBest && (
                        <span
                          style={{
                            color: '#73BF69',
                            fontSize: 10,
                            marginLeft: 6,
                          }}
                        >
                          Lowest MAE
                        </span>
                      )}
                    </span>

                    <strong>
                      {formatMetric(model.metrics.mae)}
                    </strong>
                  </div>

                  <div
                    style={{
                      height: 7,
                      background: theme.colors.border.weak,
                      borderRadius: 4,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${percentage}%`,
                        height: '100%',
                        borderRadius: 4,
                        background: isBest
                          ? '#73BF69'
                          : '#5794F2',
                      }}
                    />
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      gap: 12,
                      marginTop: 4,
                      fontSize: 10,
                      color: theme.colors.text.secondary,
                    }}
                  >
                    <span>
                      RMSE: {formatMetric(model.metrics.rmse)}
                    </span>

                    <span>
                      R²: {formatMetric(model.metrics.r2)}
                    </span>
                  </div>
                </div>
              );
            })}

            <div
              style={{
                fontSize: 10,
                color: theme.colors.text.secondary,
              }}
            >
              Lower MAE indicates better historical
              validation performance.
            </div>

            {/* BASELINE COMPARISON (rolling backtest) */}

            <BaselineComparison
              backtest={runBacktest(
                prepareForecastData(source.points),
                { horizonHours: result.forecastHours }
              )}
              formatValue={formatValue}
            />

            {/* FORECAST SUMMARY */}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns:
                  'repeat(auto-fit, minmax(120px, 1fr))',
                gap: 6,
              }}
            >
              <MetricCard
                label="Current value"
                value={formatValue(result.latestValue)}
                color="#5794F2"
              />

              <MetricCard
                label="Predicted value"
                value={formatValue(result.predictedValue)}
                color={color}
              />

              <MetricCard
                label="Expected change"
                value={changeText}
                color={trendColor}
              />

              <MetricCard
                label="Expected trend"
                value={trendLabel}
                color={trendColor}
              />

              <MetricCard
                label="Training samples"
                value={String(result.trainingSamples)}
              />

              <MetricCard
                label="Forecast duration"
                value={`${result.forecastHours} hours`}
              />
            </div>

            {/* ESTIMATED ERROR BAND */}

            {finalPoint && (
              <div
                style={{
                  padding: 10,
                  borderRadius: 6,
                  background:
                    theme.colors.background.secondary,
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color,
                    marginBottom: 6,
                  }}
                >
                  Estimated final-value range
                </div>

                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 600,
                  }}
                >
                  {formatValue(finalPoint.lower)}
                  {' — '}
                  {formatValue(finalPoint.upper)}
                </div>

                <div
                  style={{
                    fontSize: 10,
                    marginTop: 5,
                    color: theme.colors.text.secondary,
                  }}
                >
                  Approximate error band based on
                  validation RMSE. Not a calibrated
                  confidence interval.
                </div>
              </div>
            )}

            {/* AUTOMATIC INSIGHT */}

            <div
              style={{
                borderLeft: `3px solid ${color}`,
                padding: 10,
                background: theme.colors.background.secondary,
                borderRadius: 5,
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  color,
                  fontWeight: 600,
                  marginBottom: 6,
                }}
              >
                Automatic insight
              </div>

              <div
                style={{
                  fontSize: 11,
                  lineHeight: 1.6,
                  color: theme.colors.text.primary,
                }}
              >
                {generateForecastInsight(result)}
              </div>
            </div>

            {/* VALIDATION METHODOLOGY */}

            <div
              style={{
                fontSize: 10,
                lineHeight: 1.5,
                color: theme.colors.text.secondary,
                borderTop:
                  `1px solid ${theme.colors.border.weak}`,
                paddingTop: 8,
              }}
            >
              Methodology: model selection uses a
              chronological 80/20 train-validation split
              (MAE); the final model is fitted on all valid
              measurements. The baseline comparison repeats
              train-then-forecast at several past origins
              (rolling-origin backtest) and compares the
              models with naive and seasonal-naive baselines.
            </div>
          </section>
        );
      })}
    </div>
  );
};
