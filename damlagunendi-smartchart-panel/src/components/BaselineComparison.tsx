import React from 'react';
import { useTheme2 } from '@grafana/ui';

import { BacktestResult } from '../ai/backtest';

interface Props {
  backtest: BacktestResult | null;
  formatValue: (value: number) => string;
}

const formatSkill = (skill: number | null) =>
  skill === null || !Number.isFinite(skill) ? '—' : `${skill >= 0 ? '+' : ''}${(skill * 100).toFixed(0)}%`;

/**
 * Rolling-origin backtest table: the panel's models against naive baselines.
 */
export const BaselineComparison: React.FC<Props> = ({ backtest, formatValue }) => {
  const theme = useTheme2();

  if (!backtest) {
    return (
      <div data-testid="baseline-comparison" style={{ fontSize: 11, color: theme.colors.text.secondary }}>
        Baseline comparison needs at least one day of history.
      </div>
    );
  }

  const cell: React.CSSProperties = {
    padding: '4px 6px',
    textAlign: 'right',
    whiteSpace: 'nowrap',
  };

  return (
    <div data-testid="baseline-comparison" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ fontSize: 12, fontWeight: 600 }}>
        Baseline comparison — rolling backtest ({backtest.horizonHours}h horizon, {backtest.origins} forecast origins)
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: 11,
            minWidth: 320,
          }}
        >
          <thead>
            <tr style={{ color: theme.colors.text.secondary, borderBottom: `1px solid ${theme.colors.border.weak}` }}>
              <th style={{ ...cell, textAlign: 'left' }}>Model</th>
              <th style={cell}>MAE</th>
              <th style={cell}>RMSE</th>
              <th style={cell} title="1 − MAE / MAE(naive). Positive = better than persistence.">
                Skill vs naive
              </th>
            </tr>
          </thead>

          <tbody>
            {backtest.rows.map((row) => {
              const isBest = row.model === backtest.best;
              const skillColor =
                row.skill === null || row.baseline
                  ? theme.colors.text.secondary
                  : row.skill > 0
                    ? '#73BF69'
                    : '#F2495C';

              return (
                <tr key={row.model} style={{ borderBottom: `1px solid ${theme.colors.border.weak}` }}>
                  <td style={{ ...cell, textAlign: 'left', whiteSpace: 'normal' }}>
                    {row.label}
                    {row.baseline && (
                      <span style={{ marginLeft: 6, fontSize: 10, color: theme.colors.text.secondary }}>baseline</span>
                    )}
                    {isBest && <span style={{ marginLeft: 6, fontSize: 10, color: '#73BF69' }}>lowest MAE</span>}
                  </td>
                  <td style={{ ...cell, fontWeight: isBest ? 700 : 400 }}>{formatValue(row.mae)}</td>
                  <td style={cell}>{formatValue(row.rmse)}</td>
                  <td style={{ ...cell, color: skillColor }}>{formatSkill(row.skill)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div style={{ fontSize: 10, lineHeight: 1.5, color: theme.colors.text.secondary }}>
        {backtest.beatsNaive
          ? 'The best statistical model beats the persistence baseline on this data.'
          : 'No statistical model beats the persistence baseline on this data — short-term weather is often best predicted by its last value.'}{' '}
        All models are scored on the same {backtest.rows[0]?.forecasts ?? 0} past forecasts; no future data is used.
      </div>
    </div>
  );
};
