import React, { useEffect, useRef, useState } from 'react';

import { ChartSeries } from '../../utils/dataProcessor';
import { SimpleOptions } from '../../types';
import { getHoverData, mousePositionToTime } from '../../utils/chartInteraction';
import { ChartMargin } from '../../utils/chartLayout';
import { DragSelection, ZoomRange, clamp, createZoomRange, isValidZoomRange } from '../../utils/chartZoom';

/** Hover, pin, zoom and drag state of the chart; resets itself when the related options are turned off. */
export function useChartInteractionState(options: SimpleOptions) {
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [pinnedTime, setPinnedTime] = useState<number | null>(null);
  const [mouseY, setMouseY] = useState(20);
  const [zoomRange, setZoomRange] = useState<ZoomRange | null>(null);
  const [drag, setDrag] = useState<DragSelection | null>(null);
  const dragRef = useRef<DragSelection | null>(null);

  const [previousZoomEnabled, setPreviousZoomEnabled] = useState(options.enableZoom);
  const [previousTooltipEnabled, setPreviousTooltipEnabled] = useState(options.showTooltip);

  if (previousZoomEnabled !== options.enableZoom) {
    setPreviousZoomEnabled(options.enableZoom);

    if (!options.enableZoom) {
      setZoomRange(null);
      setDrag(null);
    }
  }

  if (previousTooltipEnabled !== options.showTooltip) {
    setPreviousTooltipEnabled(options.showTooltip);

    if (!options.showTooltip) {
      setHoverTime(null);
      setPinnedTime(null);
    }
  }

  useEffect(() => {
    if (!options.enableZoom) {
      dragRef.current = null;
    }
  }, [options.enableZoom]);

  const cancelSelection = () => {
    dragRef.current = null;
    setDrag(null);
  };

  const clearHover = () => {
    setHoverTime(null);
    setPinnedTime(null);
    cancelSelection();
  };

  const resetZoom = () => {
    setZoomRange(null);
    clearHover();
  };

  return {
    hoverTime,
    setHoverTime,
    pinnedTime,
    setPinnedTime,
    mouseY,
    setMouseY,
    zoomRange,
    setZoomRange,
    drag,
    setDrag,
    dragRef,
    cancelSelection,
    clearHover,
    resetZoom,
  };
}

export type ChartInteractionState = ReturnType<typeof useChartInteractionState>;

interface PointerContext {
  state: ChartInteractionState;
  options: SimpleOptions;
  series: ChartSeries[];
  visibleSeries: ChartSeries[];
  width: number;
  svgHeight: number;
  margin: ChartMargin;
  chartWidth: number;
  chartHeight: number;
  minTime: number;
  maxTime: number;
  currentRange: ZoomRange;
}

/** Pointer handlers for hover, click-to-pin and drag-to-zoom on the SVG chart. */
export function createPointerHandlers(ctx: PointerContext) {
  const { state, options, margin, chartWidth, chartHeight, minTime, maxTime, currentRange } = ctx;

  const getMousePosition = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();

    return {
      x: (event.clientX - rect.left) * (ctx.width / Math.max(1, rect.width)),
      y: (event.clientY - rect.top) * (ctx.svgHeight / Math.max(1, rect.height)),
    };
  };

  const isInsideChart = (x: number, y: number) =>
    x >= margin.left && x <= margin.left + chartWidth && y >= margin.top && y <= margin.top + chartHeight;

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const { x, y } = getMousePosition(event);

    if (state.dragRef.current) {
      const selection = {
        ...state.dragRef.current,
        currentX: clamp(x, margin.left, margin.left + chartWidth),
      };

      state.dragRef.current = selection;
      state.setDrag(selection);
      return;
    }

    if (!options.showTooltip || state.pinnedTime !== null) {
      return;
    }

    if (!isInsideChart(x, y)) {
      state.setHoverTime(null);
      return;
    }

    state.setHoverTime(mousePositionToTime(x, margin.left, chartWidth, minTime, maxTime));
    state.setMouseY(y);
  };

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || !event.isPrimary) {
      return;
    }

    if (!options.enableZoom && !options.showTooltip) {
      return;
    }

    const { x, y } = getMousePosition(event);

    if (!isInsideChart(x, y)) {
      return;
    }

    const selection = { startX: x, currentX: x };

    state.dragRef.current = selection;
    state.setDrag(selection);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    const selection = state.dragRef.current;

    state.dragRef.current = null;
    state.setDrag(null);

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (!selection) {
      return;
    }

    const { x, y } = getMousePosition(event);

    // A drag of 8 px or more zooms; a shorter one is a click that pins the tooltip.
    if (Math.abs(x - selection.startX) >= 8) {
      if (options.enableZoom) {
        const selectedRange = createZoomRange(selection.startX, x, margin.left, chartWidth, {
          from: minTime,
          to: maxTime,
        });

        const nextRange = selectedRange
          ? {
              from: Math.max(selectedRange.from, currentRange.from),
              to: Math.min(selectedRange.to, currentRange.to),
            }
          : null;

        if (nextRange && isValidZoomRange(ctx.series, nextRange)) {
          state.setZoomRange(nextRange);
          state.setPinnedTime(null);
          state.setHoverTime(null);
        }
      }

      return;
    }

    if (!options.showTooltip || !isInsideChart(x, y)) {
      return;
    }

    if (state.pinnedTime !== null) {
      state.setPinnedTime(null);
      state.setHoverTime(null);
      return;
    }

    const time = mousePositionToTime(x, margin.left, chartWidth, minTime, maxTime);
    const selected = getHoverData(ctx.visibleSeries, time);

    if (selected && time <= currentRange.to) {
      state.setPinnedTime(selected.time);
      state.setMouseY(y);
    }
  };

  return {
    onPointerMove,
    onPointerDown,
    onPointerUp,
    onPointerCancel: state.cancelSelection,
    onLostPointerCapture: state.cancelSelection,
    onPointerLeave: () => state.setHoverTime(null),
  };
}
