// Pure pan/zoom math. No DOM, no imports, so it can be unit-tested in Node.
//
// All numbers are in SVG user units (the viewBox coordinate system), because
// d3-zoom is attached to the root <svg> and the transform is applied to the
// inner <g>. A transform maps a point p to (p * k + [x, y]).

export type ZoomTransform = { k: number; x: number; y: number };
export type Rect = { x0: number; y0: number; x1: number; y1: number };

export const ZOOM_MIN = 1; // 1 = the whole country fits the viewport
export const ZOOM_MAX = 8;
export const PAN_PADDING = 24; // user units of sea allowed around the country

/** The country's bounding box grown by the padding: the pan limit. */
export function padBounds(content: Rect, padding = PAN_PADDING): Rect {
  return {
    x0: content.x0 - padding,
    y0: content.y0 - padding,
    x1: content.x1 + padding,
    y1: content.y1 + padding,
  };
}

/**
 * The part of the SVG coordinate space currently visible at zoom 1, for an
 * <svg viewBox> drawn with preserveAspectRatio="xMidYMid meet" into a
 * width x height box. When the box is wider (or taller) than the viewBox,
 * this is larger than the viewBox on that axis.
 */
export function visibleExtent(
  width: number,
  height: number,
  viewBox: { width: number; height: number },
): { extent: Rect; scale: number } {
  const scale = Math.min(width / viewBox.width, height / viewBox.height);
  const w = width / scale;
  const h = height / scale;
  const x0 = (viewBox.width - w) / 2;
  const y0 = (viewBox.height - h) / 2;
  return { extent: { x0, y0, x1: x0 + w, y1: y0 + h }, scale };
}

/**
 * Clamp any transform to the allowed scale range and keep the visible area
 * inside `bounds`. Mirrors d3-zoom's internal `constrain`: when the visible
 * area is larger than the bounds on an axis, the content is centered on it.
 */
export function clampTransform(
  t: ZoomTransform,
  extent: Rect,
  bounds: Rect,
  min = ZOOM_MIN,
  max = ZOOM_MAX,
): ZoomTransform {
  const k = Math.min(max, Math.max(min, Number.isFinite(t.k) ? t.k : min));
  const x = Number.isFinite(t.x) ? t.x : 0;
  const y = Number.isFinite(t.y) ? t.y : 0;

  const dx0 = (extent.x0 - x) / k - bounds.x0;
  const dx1 = (extent.x1 - x) / k - bounds.x1;
  const dy0 = (extent.y0 - y) / k - bounds.y0;
  const dy1 = (extent.y1 - y) / k - bounds.y1;

  const tx = dx1 > dx0 ? (dx0 + dx1) / 2 : Math.min(0, dx0) || Math.max(0, dx1);
  const ty = dy1 > dy0 ? (dy0 + dy1) / 2 : Math.min(0, dy0) || Math.max(0, dy1);

  return { k, x: x + k * tx, y: y + k * ty };
}

export const sameTransform = (a: ZoomTransform, b: ZoomTransform) =>
  Math.abs(a.k - b.k) < 1e-9 && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;
