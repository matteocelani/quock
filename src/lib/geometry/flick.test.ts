import { describe, expect, it } from "@jest/globals";
import { componentLayout } from "@/lib/design/tokens";
import { flickSpeed, isReleasedOn, trimTrail } from "@/lib/geometry/flick";

const LENS = componentLayout.controlLens;

describe("flick", () => {
  it("reads the speed over the trail", () => {
    expect(
      flickSpeed([
        { x: 0, t: 0 },
        { x: 20, t: 40 },
      ]),
    ).toBeCloseTo(0.5);
    expect(flickSpeed([{ x: 0, t: 0 }])).toBe(0);
  });

  it("ignores a trail too old to say how the finger left", () => {
    expect(
      flickSpeed([
        { x: 0, t: 0 },
        { x: 20, t: LENS.flickMaxSpanMs * 2 },
      ]),
    ).toBe(0);
  });

  it("reads a pause before the release as a slow release", () => {
    const trail = [
      { x: 0, t: 0 },
      { x: 40, t: 40 },
      { x: 40, t: 400 },
    ];
    expect(flickSpeed(trimTrail(trail, 400))).toBe(0);
  });

  it("keeps only the recent end of a long drag", () => {
    const trail = [
      { x: 0, t: 0 },
      { x: 5, t: 100 },
      { x: 10, t: 180 },
      { x: 30, t: 200 },
    ];
    expect(trimTrail(trail, 200).map((p) => p.t)).toEqual([180, 200]);
  });

  it("goes the way it was flicked, against where it was let go", () => {
    expect(isReleasedOn(0.2, LENS.flickSpeed * 2)).toBe(true);
    expect(isReleasedOn(0.8, -LENS.flickSpeed * 2)).toBe(false);
  });

  it("without a flick, rests on the nearer side", () => {
    expect(isReleasedOn(0.6, 0)).toBe(true);
    expect(isReleasedOn(0.4, 0)).toBe(false);
  });
});
