import React from 'react';
import { useTheme2 } from '@grafana/ui';

interface Props {
  width: number;
  height: number;
  title: string;
  onBack: () => void;
  children: React.ReactNode;
}

/** Full-panel view (risk analysis, forecast insights) with a header and a "Back to chart" button. */
export const SubView: React.FC<Props> = ({ width, height, title, onBack, children }) => {
  const theme = useTheme2();

  return (
    <div
      style={{
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '4px 8px',
          gap: 8,
          flexShrink: 0,
        }}
      >
        <span
          style={{
            fontSize: 11,
            color: theme.colors.text.secondary,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            minWidth: 0,
          }}
        >
          {title}
        </span>

        <button
          type="button"
          onClick={onBack}
          style={{
            border: `1px solid ${theme.colors.border.medium}`,
            background: theme.colors.background.secondary,
            color: theme.colors.text.primary,
            padding: '5px 12px',
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: 11,
            flexShrink: 0,
            whiteSpace: 'nowrap',
          }}
        >
          Back to chart
        </button>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden' }}>{children}</div>
    </div>
  );
};
