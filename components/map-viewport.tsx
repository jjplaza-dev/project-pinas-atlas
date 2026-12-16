"use client";

import { select } from "d3-selection";
import { zoom as createZoom, zoomIdentity, zoomTransform, type D3ZoomEvent } from "d3-zoom";
import "d3-transition";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { computeAppearZoom } from "./map/label-visibility";
import {
  ZOOM_MAX,
  ZOOM_MIN,
  clampTransform,
  padBounds,
  sameTransform,
  visibleExtent,
  type Rect,
  type ZoomTransform,
} from "./map/zoom-math";
import { ZoomControls } from "./zoom-controls";

type MapViewportProps = {
  /** the server-rendered <PhilippinesMap /> */
  children: ReactNode;
  viewBox: { width: number; height: number };
  /** bounding box of the country, in SVG user units (padding is added here) */
  bounds: Rect;
};

type Api = { zoomBy: (factor: number) => void; reset: () => void };

const BUTTON_ZOOM_STEP = 1.5;
const BUTTON_ZOOM_MS = 220;
const EPS = 1e-6;

/**
 * Pan/zoom controller. d3-zoom is attached to the root <svg> and is the ONLY
 * writer of the `transform` on <g data-map-layer>. GSAP (Phase 5) must only
 * animate individual province paths and UI, never that group.
 *
 * Every transform that reaches the screen passes through clampTransform(), so the
 * 1x to 8x scale range and the pan limits hold for wheel, pinch, drag, double-click,
 * buttons, resize and rotation alike, including d3's in-between animation frames.
 */
export function MapViewport({ children, viewBox, bounds }: MapViewportProps) {
  const { width: vbWidth, height: vbHeight } = viewBox;
  const { x0: bx0, y0: by0, x1: bx1, y1: by1 } = bounds;
  const rootRef = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const [atMin, setAtMin] = useState(true);
  const [atMax, setAtMax] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    const svg = root?.querySelector<SVGSVGElement>("svg[data-map-svg]");
    const layer = svg?.querySelector<SVGGElement>("[data-map-layer]");
    const labelLayer = svg?.querySelector<SVGGElement>("[data-label-layer]");
    if (!root || !svg || !layer || !labelLayer) return;

    const padded = padBounds({ x0: bx0, y0: by0, x1: bx1, y1: by1 });
    const viewBox = { width: vbWidth, height: vbHeight };
    const labels = Array.from(labelLayer.querySelectorAll<SVGTextElement>("text[data-id]"));
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let scale = 1; // screen px per SVG unit at zoom 1
    let extent: Rect = { x0: 0, y0: 0, x1: viewBox.width, y1: viewBox.height };
    let appearAt: number[] = labels.map(() => Infinity);
    const shown: boolean[] = labels.map(() => false);
    let lastK = 1;
    let limits = { atMin: true, atMax: false };

    const clamp = (t: ZoomTransform) => clampTransform(t, extent, padded, ZOOM_MIN, ZOOM_MAX);

    const updateLabels = (k: number) => {
      // The size variable only matters while labels can be visible (or just were).
      if (k >= ZOOM_MIN && (k >= 2 || lastK >= 2)) {
        labelLayer.style.setProperty("--map-inv", String(1 / (scale * k)));
      }
      for (let i = 0; i < labels.length; i++) {
        const want = k >= appearAt[i];
        if (want !== shown[i]) {
          shown[i] = want;
          labels[i].dataset.visible = want ? "true" : "false";
        }
      }
      lastK = k;
    };

    const render = (t: ZoomTransform) => {
      layer.setAttribute("transform", `translate(${t.x} ${t.y}) scale(${t.k})`);
      updateLabels(t.k);
      const next = { atMin: t.k <= ZOOM_MIN + EPS, atMax: t.k >= ZOOM_MAX - EPS };
      if (next.atMin !== limits.atMin) setAtMin(next.atMin);
      if (next.atMax !== limits.atMax) setAtMax(next.atMax);
      limits = next;
    };

    const toD3 = (t: ZoomTransform) => zoomIdentity.translate(t.x, t.y).scale(t.k);

    const behavior = createZoom<SVGSVGElement, unknown>()
      .scaleExtent([ZOOM_MIN, ZOOM_MAX])
      .translateExtent([
        [padded.x0, padded.y0],
        [padded.x1, padded.y1],
      ])
      .extent(() => [
        [extent.x0, extent.y0],
        [extent.x1, extent.y1],
      ])
      .clickDistance(5)
      .on("zoom", (event: D3ZoomEvent<SVGSVGElement, unknown>) => render(clamp(event.transform)))
      // d3's internal state can drift from what we drew during animated moves; re-sync once they finish.
      .on("end", () => {
        const raw = zoomTransform(svg);
        const clamped = clamp(raw);
        if (!sameTransform(raw, clamped)) select(svg).call(behavior.transform, toD3(clamped));
      });

    const selection = select(svg);
    selection.call(behavior);

    /** Recompute everything that depends on the viewport size. */
    const measure = () => {
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const v = visibleExtent(rect.width, rect.height, viewBox);
      extent = v.extent;
      scale = v.scale;

      // Measure label widths at their on-screen size (zoom-1 sizing), then derive when each may appear.
      labelLayer.style.setProperty("--map-inv", String(1 / scale));
      appearAt = computeAppearZoom(
        labels.map((el) => ({
          x: Number(el.getAttribute("x")),
          y: Number(el.getAttribute("y")),
          widthPx: el.getComputedTextLength() * scale,
          priority: Number(el.dataset.area),
          id: el.dataset.id ?? "",
        })),
        scale,
      );

      // New viewport, new limits: re-clamp wherever the map currently is.
      const current = zoomTransform(svg);
      const clamped = clamp(current);
      lastK = Infinity; // force a label refresh
      if (sameTransform(current, clamped)) render(clamped);
      else selection.call(behavior.transform, toD3(clamped));
    };

    let frame = 0;
    const scheduleMeasure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(svg);
    window.addEventListener("orientationchange", scheduleMeasure);
    measure();
    // Label widths depend on the web font: measure again once it has loaded.
    void document.fonts?.ready.then(scheduleMeasure);

    api.current = {
      zoomBy: (factor) => {
        if (reduceMotion.matches) selection.call(behavior.scaleBy, factor);
        else selection.transition().duration(BUTTON_ZOOM_MS).call(behavior.scaleBy, factor);
      },
      reset: () => {
        const home = toD3(clamp({ k: 1, x: 0, y: 0 }));
        if (reduceMotion.matches) selection.call(behavior.transform, home);
        else selection.transition().duration(BUTTON_ZOOM_MS).call(behavior.transform, home);
      },
    };

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("orientationchange", scheduleMeasure);
      selection.interrupt();
      selection.on(".zoom", null);
      api.current = null;
    };
  }, [vbWidth, vbHeight, bx0, by0, bx1, by1]);

  return (
    <div ref={rootRef} className="relative h-full w-full">
      {children}
      <ZoomControls
        atMin={atMin}
        atMax={atMax}
        onZoomIn={() => api.current?.zoomBy(BUTTON_ZOOM_STEP)}
        onZoomOut={() => api.current?.zoomBy(1 / BUTTON_ZOOM_STEP)}
        onReset={() => api.current?.reset()}
        className="absolute right-2 top-2 sm:right-3 sm:top-3"
      />
    </div>
  );
}
