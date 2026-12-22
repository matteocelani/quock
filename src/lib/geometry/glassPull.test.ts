import { describe, expect, it } from "@jest/globals";
import { componentLayout } from "@/lib/design/tokens";
import {
  glassPressScale,
  glassPull,
  rubberBand,
} from "@/lib/geometry/glassPull";

const PULL = componentLayout.glassOrb.pull;
const ORB = { width: 44, height: 44 };
const PILL = { width: 160, height: 44 };

describe("rubberBand", () => {
  it("never passes its limit, whatever the drag", () => {
    expect(Math.abs(rubberBand(10_000, 8, PULL.resistance))).toBeLessThan(8);
    expect(rubberBand(-10_000, 8, PULL.resistance)).toBeLessThan(0);
  });

  it("grows with the drag and keeps its sign", () => {
    expect(rubberBand(20, 8, PULL.resistance)).toBeGreaterThan(
      rubberBand(10, 8, PULL.resistance),
    );
    expect(rubberBand(0, 8, PULL.resistance)).toBe(0);
  });
});

describe("glassPull", () => {
  it("moves a small glass from the pressed point, within its reach", () => {
    const pulled = glassPull({ x: 22, y: 22 }, { x: 40, y: 0 }, ORB);
    expect(pulled.x).toBeGreaterThan(0);
    expect(pulled.x).toBeLessThan(
      PULL.smallReach + PULL.smallReachPerPx * ORB.width,
    );
    expect(pulled.y).toBe(0);
  });

  it("stretches along the pull and thins across it", () => {
    const pulled = glassPull({ x: 22, y: 22 }, { x: 40, y: 0 }, ORB);
    expect(pulled.scaleX).toBeGreaterThan(1);
    expect(pulled.scaleY).toBeLessThan(1);
  });

  it("keeps a larger glass still until the finger is past its edge", () => {
    expect(glassPull({ x: 80, y: 22 }, { x: 60, y: 0 }, PILL).x).toBe(0);
    expect(
      glassPull({ x: 80, y: 22 }, { x: 120, y: 0 }, PILL).x,
    ).toBeGreaterThan(0);
  });

  it("never moves a larger glass further than its cap", () => {
    expect(glassPull({ x: 80, y: 22 }, { x: 5000, y: 0 }, PILL).x).toBeLessThan(
      PULL.reachMax,
    );
  });
});

describe("glassPressScale", () => {
  it("swells a small orb fully and a wide glass by a few points", () => {
    expect(glassPressScale(44, 44)).toBe(componentLayout.glassOrb.press.scale);
    expect(glassPressScale(400, 44)).toBeCloseTo(
      1 + componentLayout.glassOrb.press.maxGrowPx / 400,
    );
  });
});
