import { REQUEST_TURN_MS } from "@/modules/models/constants";
import { nextRequestTurn } from "@/modules/models/lib/requestTurns";

describe("nextRequestTurn", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("lets one request leave per turn, in the order they asked", async () => {
    const left: number[] = [];
    [0, 1, 2].forEach((i) => void nextRequestTurn().then(() => left.push(i)));
    await jest.advanceTimersByTimeAsync(0);
    expect(left).toEqual([]);
    await jest.advanceTimersByTimeAsync(REQUEST_TURN_MS);
    expect(left).toEqual([0]);
    await jest.advanceTimersByTimeAsync(REQUEST_TURN_MS * 2);
    expect(left).toEqual([0, 1, 2]);
  });

  it("starts again after a quiet spell", async () => {
    let hasLeft = false;
    void nextRequestTurn().then(() => {
      hasLeft = true;
    });
    await jest.advanceTimersByTimeAsync(REQUEST_TURN_MS);
    expect(hasLeft).toBe(true);
  });
});
