import { cn } from "@/lib/utils";
import { en } from "@/messages/en";
import { MAP_VIEWBOX, PROVINCE_PATHS } from "./provinces-geometry.generated";

type PhilippinesMapProps = {
  className?: string;
};

/**
 * The map, inlined as real <path> elements (not <img>) so each province can be
 * styled and animated individually.
 *
 * Geometry only: no colors or data here. Fill and stroke come from the
 * `.map-province` rule in globals.css, and later phases swap fills per dataset.
 *
 * The single <g data-map-layer> is reserved as the one element that d3-zoom
 * will transform in Phase 2. Nothing else may write to its transform.
 *
 * Rendered on the server: no hooks, no client JS needed for a static map.
 */
export function PhilippinesMap({ className }: PhilippinesMapProps) {
  return (
    <svg
      viewBox={MAP_VIEWBOX}
      preserveAspectRatio="xMidYMid meet"
      role="group"
      aria-label={en.map.label}
      className={cn("block select-none", className)}
    >
      <g data-map-layer>
        {PROVINCE_PATHS.map((p) => (
          <path
            key={p.id}
            id={p.id}
            data-name={p.name}
            d={p.d}
            className="map-province"
          />
        ))}
      </g>
    </svg>
  );
}
