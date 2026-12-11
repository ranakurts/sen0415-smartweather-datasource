
import React from 'react';
import { useTheme2 } from '@grafana/ui';

import {
  RiskReport,
  RiskLevel,
  MetricRisk,
  RISK_COLORS,
} from '../ai/riskAnalysis';

interface Props {
  report: RiskReport;
  forecastHours?: number;
}

interface GaugeProps {
  title: string;
  score: number | null;
  level: RiskLevel | null;
}

const formatLevel = (level: RiskLevel | null) =>
  level
    ? level.charAt(0).toUpperCase() + level.slice(1)
    : 'Unavailable';

const RiskGauge: React.FC<GaugeProps> = ({
  title,
  score,
  level,
}) => {
  const theme = useTheme2();

  const color = level
    ? RISK_COLORS[level]
    : theme.colors.text.secondary;

  const safeScore =
    score === null
      ? 0
      : Math.max(0, Math.min(100, score));

  return (
    <div
      style={{
        background: theme.colors.background.secondary,
        border: `1px solid ${theme.colors.border.weak}`,
        borderRadius: 8,
        padding: 12,
        textAlign: 'center',
        minWidth: 0,
      }}
    >
      <div
        style={{
          fontSize: 12,
          fontWeight: 600,
          color: theme.colors.text.secondary,
        }}
      >
        {title}
      </div>

      <svg
        viewBox="0 0 260 165"
        width="100%"
        style={{
          maxWidth: 240,
          display: 'block',
          margin: '0 auto',
        }}
        role="img"
        aria-label={`${title}: ${score ?? 'N/A'}`}
      >
        <path
          d="M 25 130 A 105 105 0 0 1 235 130"
          fill="none"
          stroke={theme.colors.border.medium}
          strokeWidth={16}
          strokeLinecap="round"
        />

        {score !== null && (
          <path
            d="M 25 130 A 105 105 0 0 1 235 130"
            fill="none"
            stroke={color}
            strokeWidth={16}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${safeScore} 100`}
          />
        )}

        <text
          x={130}
          y={103}
          fontSize={42}
          fontWeight={700}
          textAnchor="middle"
          fill={color}
        >
          {score ?? 'N/A'}
        </text>

        <text
          x={130}
          y={122}
          fontSize={12}
          textAnchor="middle"
          fill={theme.colors.text.secondary}
        >
          out of 100
        </text>

        <text
          x={25}
          y={155}
          fontSize={10}
          textAnchor="middle"
          fill={theme.colors.text.secondary}
        >
          0
        </text>

        <text
          x={235}
          y={155}
          fontSize={10}
          textAnchor="middle"
          fill={theme.colors.text.secondary}
        >
          100
        </text>
      </svg>

      <div
        style={{
          fontSize: 17,
          fontWeight: 700,
          color,
        }}
      >
        {level
          ? `${formatLevel(level)} Risk`
          : 'No valid data'}
      </div>
    </div>
  );
};

const METRIC_LABELS: Record<string, string> = {
  temperature: 'Temperature',
  humidity: 'Humidity',
  wind: 'Wind speed',
  precipitation: 'Precipitation',
  unknown: 'Unknown',
};

const RiskMetricCard: React.FC<{
  risk: MetricRisk;
}> = ({ risk }) => {
  const theme = useTheme2();

  const color = RISK_COLORS[risk.level];

  return (
    <div
      style={{
        padding: 12,
        background: theme.colors.background.secondary,
        border: `1px solid ${theme.colors.border.weak}`,
        borderLeft: `3px solid ${color}`,
        borderRadius: 6,
        minWidth: 0,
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
        <div>
          <div
            style={{
              fontSize: 11,
              color: theme.colors.text.secondary,
            }}
          >
            {METRIC_LABELS[risk.metric]}
          </div>

          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              overflowWrap: 'anywhere',
            }}
          >
            {risk.name}
          </div>
        </div>

        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            color,
            border: `1px solid ${color}`,
            borderRadius: 4,
            padding: '3px 7px',
          }}
        >
          {formatLevel(risk.level)}
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: 10,
          marginBottom: 8,
          gap: 8,
        }}
      >
        <span
          style={{
            fontSize: 21,
            fontWeight: 600,
          }}
        >
          {risk.value.toFixed(1)} {risk.unit}
        </span>

        <span
          style={{
            fontSize: 15,
            color,
            fontWeight: 600,
          }}
        >
          {risk.score}/100
        </span>
      </div>

      <div
        style={{
          height: 7,
          borderRadius: 4,
          background: theme.colors.border.medium,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${risk.score}%`,
            height: '100%',
            background: color,
            borderRadius: 4,
          }}
        />
      </div>

      <div
        style={{
          fontSize: 11,
          lineHeight: 1.5,
          marginTop: 8,
          color: theme.colors.text.secondary,
        }}
      >
        {risk.explanation}
      </div>
    </div>
  );
};

export const RiskAnalysis: React.FC<Props> = ({
  report,
  forecastHours,
}) => {
  const theme = useTheme2();

  const change = report.riskChange;

  const changeColor =
    change === null || change === 0
      ? theme.colors.text.secondary
      : change > 0
        ? '#F2495C'
        : '#73BF69';

  const changeLabel =
    change === null
      ? 'Not available'
      : change > 0
        ? `+${change} points`
        : `${change} points`;

  return (
    <div
      style={{
        width: '100%',
        padding: 10,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      {/* HEADER */}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <span
          style={{
            fontSize: 15,
            fontWeight: 700,
            color: '#FF9830',
          }}
        >
          Environmental Risk Analysis
        </span>

        <span
          style={{
            fontSize: 10,
            color: theme.colors.text.secondary,
          }}
        >
          Rule-based environmental assessment
        </span>
      </div>

      {/* DISCLAIMER */}

      <div
        style={{
          background: theme.colors.background.secondary,
          borderLeft: '3px solid #FFB357',
          padding: 10,
          fontSize: 11,
          lineHeight: 1.5,
          borderRadius: 4,
        }}
      >
        Educational risk indicators only.
        Scores are not official weather warnings
        or safety recommendations.
      </div>

      {/* NO VALID DATA */}

      {report.evaluatedMetrics === 0 ? (
        <div
          style={{
            padding: 18,
            textAlign: 'center',
            border: `1px solid ${theme.colors.border.weak}`,
            borderRadius: 8,
          }}
        >
          <div
            style={{
              fontSize: 15,
              fontWeight: 600,
              marginBottom: 8,
            }}
          >
            No supported environmental data
          </div>

          <div
            style={{
              fontSize: 12,
              lineHeight: 1.6,
              color: theme.colors.text.secondary,
            }}
          >
            Connect temperature, humidity, wind speed
            or precipitation data with valid measurement
            units to enable environmental risk analysis.
          </div>
        </div>
      ) : (
        <>
          {/* CURRENT AND FORECAST GAUGES */}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(auto-fit, minmax(160px, 1fr))',
              gap: 10,
            }}
          >
            <RiskGauge
              title="Current risk"
              score={report.currentScore}
              level={report.currentLevel}
            />

            <RiskGauge
              title={
                forecastHours
                  ? `Forecast risk (${forecastHours}h)`
                  : 'Forecast risk'
              }
              score={report.predictedScore}
              level={report.predictedLevel}
            />
          </div>

          {/* RISK CHANGE */}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(auto-fit, minmax(130px, 1fr))',
              gap: 8,
            }}
          >
            {[
              {
                label: 'Expected risk change',
                value: changeLabel,
                color: changeColor,
              },
              {
                label: 'Evaluated measurements',
                value: String(report.evaluatedMetrics),
                color: '#5794F2',
              },
              {
                label: 'Forecasted measurements',
                value: String(report.predicted.length),
                color: '#B877D9',
              },
              {
                label: 'Ignored measurements',
                value: String(report.ignoredMetrics.length),
                color: theme.colors.text.secondary,
              },
            ].map((item) => (
              <div
                key={item.label}
                style={{
                  background:
                    theme.colors.background.secondary,
                  border: `1px solid ${theme.colors.border.weak}`,
                  borderRadius: 6,
                  padding: 10,
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    color: theme.colors.text.secondary,
                    marginBottom: 5,
                  }}
                >
                  {item.label}
                </div>

                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    color: item.color,
                  }}
                >
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          {/* CURRENT METRIC RISKS */}

          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            Current environmental conditions
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 8,
            }}
          >
            {report.current.map((risk, index) => (
              <RiskMetricCard
                key={`current-${risk.name}-${index}`}
                risk={risk}
              />
            ))}
          </div>

          {/* FORECAST METRIC RISKS */}

          {report.predicted.length > 0 && (
            <>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: '#B877D9',
                }}
              >
                Forecast environmental conditions
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns:
                    'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 8,
                }}
              >
                {report.predicted.map((risk, index) => (
                  <RiskMetricCard
                    key={`predicted-${risk.name}-${index}`}
                    risk={risk}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* IGNORED MEASUREMENTS */}

      {report.ignoredMetrics.length > 0 && (
        <div
          style={{
            padding: 10,
            background: theme.colors.background.secondary,
            borderRadius: 6,
            fontSize: 11,
            lineHeight: 1.6,
          }}
        >
          <strong>
            Unsupported or invalid measurements
          </strong>

          <div
            style={{
              marginTop: 5,
              color: theme.colors.text.secondary,
              overflowWrap: 'anywhere',
            }}
          >
            {report.ignoredMetrics.join(', ')}
          </div>

          <div
            style={{
              marginTop: 5,
              color: theme.colors.text.secondary,
            }}
          >
            These measurements are excluded from
            the environmental risk score.
          </div>
        </div>
      )}

      {/* AUTOMATIC INSIGHTS */}

      <div
        style={{
          border: `1px solid ${theme.colors.border.weak}`,
          borderLeft: '3px solid #FF9830',
          borderRadius: 6,
          padding: 12,
          background: theme.colors.background.secondary,
        }}
      >
        <div
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: '#FF9830',
            marginBottom: 8,
          }}
        >
          Automatic Risk Insights
        </div>

        {report.insights.map((insight, index) => (
          <div
            key={index}
            style={{
              fontSize: 11,
              lineHeight: 1.6,
              marginBottom: 5,
            }}
          >
            {insight}
          </div>
        ))}
      </div>

      {/* RISK LEVEL LEGEND */}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: 14,
          fontSize: 10,
        }}
      >
        {(
          [
            ['low', '0–34'],
            ['moderate', '35–64'],
            ['high', '65–84'],
            ['critical', '85–100'],
          ] as const
        ).map(([level, range]) => (
          <div
            key={level}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: '50%',
                background: RISK_COLORS[level],
              }}
            />

            <span>
              {formatLevel(level)} ({range})
            </span>
          </div>
        ))}
      </div>

      {/* METHODOLOGY */}

      <div
        style={{
          borderTop:
            `1px solid ${theme.colors.border.weak}`,
          paddingTop: 8,
          fontSize: 10,
          lineHeight: 1.6,
          color: theme.colors.text.secondary,
        }}
      >
        Methodology: unit normalization,
        metric-specific heuristic thresholds,
        and maximum individual risk aggregation.
        Forecast risk is evaluated using predicted
        endpoint values. Risk changes compare only
        measurements with available predictions.
      </div>
    </div>
  );
};
