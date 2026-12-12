import React, { useState } from 'react';
import { useTheme2 } from '@grafana/ui';

import { LayoutTier } from '../../utils/chartLayout';

export type ExportCategory = 'measurements' | 'forecasts' | 'anomalies';

interface Props {
  tier: LayoutTier;
  height: number;

  mixedUnits: boolean;

  zoomEnabled: boolean;
  zoomActive: boolean;
  zoomLabel: string;
  zoomTitle: string;
  onResetZoom: () => void;

  anomalyEnabled: boolean;
  anomalyLabel: string;
  anomalyShortLabel: string;
  anomalyTitle: string;
  anomalyHighlighted: boolean;

  forecastEnabled: boolean;
  forecastLabel: string;
  forecastTitle: string;
  onOpenForecastInsights: () => void;

  riskEnabled: boolean;
  onOpenRisk: () => void;

  csvEnabled: boolean;
  canExportMeasurements: boolean;
  canExportForecasts: boolean;
  canExportAnomalies: boolean;
  onExport: (category: ExportCategory) => void;
}

/**
 * Chart toolbar. Labels shorten with the panel width so that every control
 * stays visible: full text on wide panels, short text on medium panels and
 * compact labels on narrow panels. Full names stay available as tooltip and
 * accessible name.
 */
export const ChartToolbar: React.FC<Props> = (props) => {
  const theme = useTheme2();
  const [exportCategory, setExportCategory] = useState('');
  const { tier } = props;

  const wide = tier === 'wide';
  const narrow = tier === 'narrow';

  const buttonStyle = (color: string, enabled = true): React.CSSProperties => ({
    border: `1px solid ${color}`,
    background: theme.colors.background.secondary,
    color: color === theme.colors.border.medium ? theme.colors.text.primary : color,
    borderRadius: 4,
    padding: narrow ? '3px 6px' : '3px 10px',
    cursor: enabled ? 'pointer' : 'default',
    opacity: enabled ? 1 : 0.45,
    fontSize: 10,
    fontWeight: 600,
    flexShrink: 0,
    whiteSpace: 'nowrap',
  });

  const statusStyle: React.CSSProperties = {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    minWidth: 0,
  };

  const csvWidth = wide ? 145 : narrow ? 64 : 100;

  return (
    <div
      data-testid="weather-toolbar"
      style={{
        height: props.height,
        display: 'flex',
        alignItems: 'center',
        gap: narrow ? 4 : 8,
        padding: narrow ? '0 4px' : '0 8px',
        boxSizing: 'border-box',
        fontSize: 10,
        color: theme.colors.text.secondary,
        overflowX: 'auto',
        overflowY: 'hidden',
        scrollbarWidth: 'thin',
      }}
    >
      {/* STATUS TEXT (shrinks first) */}

      <div style={{ display: 'flex', alignItems: 'center', gap: narrow ? 6 : 10, flex: 1, minWidth: 0 }}>
        {props.mixedUnits && (
          <span
            title="Each series uses its own historical and forecast range. Original values are preserved."
            style={{ ...statusStyle, color: '#56D2CF', fontWeight: 600, flexShrink: 0 }}
          >
            {wide ? 'Normalized (0–100)' : '0–100'}
          </span>
        )}

        {props.zoomEnabled && (wide || props.zoomActive) && (
          <span title={props.zoomTitle} style={statusStyle}>
            {props.zoomLabel}
          </span>
        )}

        {props.anomalyEnabled && (
          <span
            title={props.anomalyTitle}
            style={{
              ...statusStyle,
              color: props.anomalyHighlighted ? '#F2495C' : theme.colors.text.secondary,
              fontWeight: 600,
              flexShrink: narrow ? 0 : 1,
            }}
          >
            {narrow ? props.anomalyShortLabel : props.anomalyLabel}
          </span>
        )}

        {props.forecastEnabled && !narrow && (
          <span title={props.forecastTitle} style={{ ...statusStyle, color: '#B877D9', fontWeight: 600 }}>
            {props.forecastLabel}
          </span>
        )}
      </div>

      {/* ACTIONS (never shrink) */}

      {props.csvEnabled && (
        <select
          aria-label="Export CSV"
          title="Export all query data as CSV"
          value={exportCategory}
          onChange={(event) => {
            const category = event.target.value as ExportCategory | '';
            setExportCategory('');

            if (category) {
              props.onExport(category);
            }
          }}
          style={{
            border: '1px solid #73BF69',
            background: theme.colors.background.secondary,
            color: '#73BF69',
            borderRadius: 4,
            padding: narrow ? '3px 4px' : '3px 8px',
            cursor: 'pointer',
            fontSize: 10,
            fontWeight: 600,
            flexShrink: 0,
            width: csvWidth,
            minWidth: csvWidth,
            maxWidth: csvWidth,
            height: 26,
          }}
        >
          <option value="">{wide ? 'Export CSV' : 'CSV'}</option>
          <option value="measurements" disabled={!props.canExportMeasurements}>
            Measurements
          </option>
          <option value="forecasts" disabled={!props.canExportForecasts}>
            Forecasts
          </option>
          <option value="anomalies" disabled={!props.canExportAnomalies}>
            Anomalies
          </option>
        </select>
      )}

      {props.riskEnabled && (
        <button
          type="button"
          aria-label="Risk analysis"
          title="Open environmental risk analysis"
          onClick={props.onOpenRisk}
          style={buttonStyle('#FF9830')}
        >
          {wide ? 'Risk analysis' : 'Risk'}
        </button>
      )}

      {props.forecastEnabled && (
        <button
          type="button"
          aria-label="Forecast insights"
          title={`Forecast insights — ${props.forecastTitle || props.forecastLabel}`}
          onClick={props.onOpenForecastInsights}
          style={buttonStyle('#B877D9')}
        >
          {wide ? 'Forecast insights' : narrow ? 'AI' : 'Insights'}
        </button>
      )}

      {props.zoomEnabled && (
        <button
          type="button"
          aria-label="Reset zoom"
          title="Reset zoom"
          onClick={props.onResetZoom}
          disabled={!props.zoomActive}
          style={buttonStyle(theme.colors.border.medium, props.zoomActive)}
        >
          {narrow ? '⟲' : wide ? 'Reset zoom' : 'Reset'}
        </button>
      )}
    </div>
  );
};
