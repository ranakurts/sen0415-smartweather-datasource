/**
 * Responsive layout rules for the weather chart.
 *
 * The panel is used from full-width dashboards down to small tiles, so the
 * toolbar, legend, axis margins and tick counts adapt to the available size
 * instead of overflowing or cutting labels.
 */

export type LayoutTier = 'wide' | 'medium' | 'narrow';

export interface ChartMargin {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ChartLayout {
  tier: LayoutTier;
  toolbarHeight: number;
  legendHeight: number;
  svgHeight: number;
  margin: ChartMargin;
  chartWidth: number;
  chartHeight: number;
  xTicks: number;
  yTicks: number;
  axisFontSize: number;
}

export const WIDE_MIN_WIDTH = 850;
export const MEDIUM_MIN_WIDTH = 520;

export function getLayoutTier(width: number): LayoutTier {
  if (width >= WIDE_MIN_WIDTH) {
    return 'wide';
  }

  return width >= MEDIUM_MIN_WIDTH ? 'medium' : 'narrow';
}

export function getChartLayout(
  width: number,
  height: number,
  hasToolbar: boolean,
  showLegend: boolean
): ChartLayout {
  const tier = getLayoutTier(width);

  const toolbarHeight = hasToolbar ? (tier === 'wide' ? 30 : 32) : 0;
  const legendHeight = showLegend ? (tier === 'narrow' ? 24 : 30) : 0;
  const svgHeight = Math.max(0, height - legendHeight - toolbarHeight);

  const margin: ChartMargin = {
    top: 15,
    right: tier === 'narrow' ? 12 : 24,
    bottom: tier === 'narrow' ? 30 : 36,
    left: tier === 'wide' ? 65 : tier === 'medium' ? 58 : 46,
  };

  return {
    tier,
    toolbarHeight,
    legendHeight,
    svgHeight,
    margin,
    chartWidth: Math.max(1, width - margin.left - margin.right),
    chartHeight: Math.max(1, svgHeight - margin.top - margin.bottom),
    xTicks: width < 400 ? 2 : width < 650 ? 4 : 6,
    yTicks: svgHeight < 220 ? 3 : 5,
    axisFontSize: tier === 'narrow' ? 9 : tier === 'medium' ? 10 : 11,
  };
}
