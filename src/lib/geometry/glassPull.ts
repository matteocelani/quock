// Where a held glass goes as the finger drags: through a rubber band, stretched along the pull and thinned across it.
// Pure, so the band and the stretch can be checked without a gesture.

import { componentLayout } from "@/lib/design/tokens";

const PULL = componentLayout.glassOrb.pull;

export interface GlassPull {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
}

export const GLASS_AT_REST: Readonly<GlassPull> = { x: 0, y: 0, scaleX: 1, scaleY: 1 } as const;

// The band a scroll view rubber-bands with: free at first, stiffer the further it goes, never past `limit`.
export function rubberBand(
  offset: number,
  limit: number,
  resistance: number,
): number {
  if (limit <= 0) return 0;
  return (
    Math.sign(offset) *
    limit *
    (1 - 1 / ((Math.abs(offset) * resistance) / limit + 1))
  );
}

// How far past its own edge the finger is along one axis, signed; zero inside.
function pastEdge(point: number, size: number): number {
  if (point < 0) return point;
  if (point > size) return point - size;
  return 0;
}

function isSmallGlass(width: number, height: number): boolean {
  return Math.max(width, height) <= PULL.smallUntil;
}

// `press` is where the finger landed inside the glass, `drag` how far it has gone since.
export function glassPull(
  press: { x: number; y: number },
  drag: { x: number; y: number },
  size: { width: number; height: number },
): GlassPull {
  const { width, height } = size;
  if (width <= 0 || height <= 0) return GLASS_AT_REST;
  const longer = Math.max(width, height);
  const isSmall = isSmallGlass(width, height);
  const limit = isSmall
    ? PULL.smallReach + PULL.smallReachPerPx * longer
    : Math.min(PULL.reachMax, PULL.reach + PULL.reachPerPx * longer);
  const pullX = isSmall ? drag.x : pastEdge(press.x + drag.x, width);
  const pullY = isSmall ? drag.y : pastEdge(press.y + drag.y, height);
  const x = rubberBand(pullX, limit, PULL.resistance);
  const y = rubberBand(pullY, limit, PULL.resistance);
  const stretchMax = isSmall ? PULL.smallStretchMax : PULL.stretchMax;
  const stretchX = Math.min(stretchMax, (PULL.stretch * Math.abs(x)) / width);
  const stretchY = Math.min(stretchMax, (PULL.stretch * Math.abs(y)) / height);
  return {
    x,
    y,
    scaleX: (1 + stretchX) / Math.sqrt(1 + stretchY),
    scaleY: (1 + stretchY) / Math.sqrt(1 + stretchX),
  };
}

// The follow takes longer for larger glass, which is heavier.
export function glassFollowMs(width: number, height: number): number {
  return PULL.followMs + PULL.followPerPxMs * Math.max(width, height);
}

// The press swell, capped so a wide glass grows by a few points, not by a share of its width.
export function glassPressScale(width: number, height: number): number {
  const { scale, maxGrowPx } = componentLayout.glassOrb.press;
  const longer = Math.max(width, height);
  return longer <= 0 ? scale : Math.min(scale, 1 + maxGrowPx / longer);
}
