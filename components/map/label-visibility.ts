// Decides when each province label may appear. Pure and DOM-free.
//
// Labels keep a constant size on screen, so two labels that overlap at one
// zoom level are always clear of each other at some higher zoom level, because
// the gap between their anchors grows with zoom while the boxes do not.
//
// For each label we find the lowest zoom at which it clears EVERY label of
// higher priority (larger province). Using all higher-priority labels, rather
// than only the ones currently shown, makes the answer depend on zoom alone:
// labels never flicker while panning, and each only ever appears as you zoom in.

export const LABEL_MIN_ZOOM = 2.5;
export const LABEL_FONT_PX = 12;
export const LABEL_HEIGHT_PX = 15; // line box for a 12px label
export const LABEL_PAD_X_PX = 8;
export const LABEL_PAD_Y_PX = 3;

export type LabelInput = {
  /** anchor in SVG user units */
  x: number;
  y: number;
  /** rendered text width in screen px at LABEL_FONT_PX */
  widthPx: number;
  /** larger = more important (province area) */
  priority: number;
  /** stable tie-breaker */
  id: string;
};

/**
 * @param baseScale screen px per user unit at zoom 1 (the fit scale)
 * @returns for each input (same order), the minimum zoom at which its label may show
 */
export function computeAppearZoom(labels: readonly LabelInput[], baseScale: number): number[] {
  const order = labels
    .map((_, i) => i)
    .sort((a, b) => labels[b].priority - labels[a].priority || labels[a].id.localeCompare(labels[b].id));

  const appear = labels.map(() => LABEL_MIN_ZOOM);

  for (let rank = 1; rank < order.length; rank++) {
    const i = order[rank];
    const a = labels[i];
    for (let r = 0; r < rank; r++) {
      const b = labels[order[r]];
      const dx = Math.abs(a.x - b.x) * baseScale; // screen px at zoom 1
      const dy = Math.abs(a.y - b.y) * baseScale;
      const needX = (a.widthPx + b.widthPx) / 2 + LABEL_PAD_X_PX;
      const needY = LABEL_HEIGHT_PX + LABEL_PAD_Y_PX;
      // Clear once separated on either axis.
      const kx = dx > 0 ? needX / dx : Infinity;
      const ky = dy > 0 ? needY / dy : Infinity;
      const k = Math.min(kx, ky);
      if (k > appear[i]) appear[i] = k;
    }
  }
  return appear;
}
