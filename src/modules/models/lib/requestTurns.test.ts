import { REQUEST_TURN_MS } from "@/modules/models/constants";
import { nextRequestTurn } from "@/modules/models/lib/requestTurns";

const QUIET_SPELL_MS = REQUEST_TURN_MS * 100;

describe("nextRequestTurn", () => {
  let left: string[] = [];
  const ask = (
    name: string,
    signal: AbortSignal = new AbortController().signal,
  ): Promise<void> => nextRequestTurn(signal).then(() => void left.push(name));

  beforeEach(() => {
    jest.useFakeTimers();
    left = [];
  });
  // The queue outlives a test, so each one leaves it empty.
  afterEach(async () => {
    await jest.advanceTimersByTimeAsync(QUIET_SPELL_MS);
    jest.useRealTimers();
  });

  it("lets the first request leave at once and spaces the ones behind it, in order", async () => {
    ["a", "b", "c"].forEach((name) => void ask(name));
    await jest.advanceTimersByTimeAsync(0);
    expect(left).toEqual(["a"]);
    await jest.advanceTimersByTimeAsync(REQUEST_TURN_MS);
    expect(left).toEqual(["a", "b"]);
    await jest.advanceTimersByTimeAsync(REQUEST_TURN_MS);
    expect(left).toEqual(["a", "b", "c"]);
  });

  it("lets a request leave at once again after a quiet spell", async () => {
    void ask("a");
    void ask("b");
    await jest.advanceTimersByTimeAsync(QUIET_SPELL_MS);
    expect(left).toEqual(["a", "b"]);
    void ask("c");
    void ask("d");
    await jest.advanceTimersByTimeAsync(0);
    expect(left).toEqual(["a", "b", "c"]);
    await jest.advanceTimersByTimeAsync(REQUEST_TURN_MS);
    expect(left).toEqual(["a", "b", "c", "d"]);
  });

  it("spaces a request that comes just after a lone one", async () => {
    void ask("a");
    await jest.advanceTimersByTimeAsync(REQUEST_TURN_MS - 1);
    void ask("b");
    await jest.advanceTimersByTimeAsync(0);
    expect(left).toEqual(["a"]);
    await jest.advanceTimersByTimeAsync(1);
    expect(left).toEqual(["a", "b"]);
  });

  it("gives an aborted request's turn to the one behind it", async () => {
    const controller = new AbortController();
    void ask("a");
    const dropped = expect(ask("b", controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    void ask("c");
    controller.abort();
    await dropped;
    await jest.advanceTimersByTimeAsync(REQUEST_TURN_MS);
    expect(left).toEqual(["a", "c"]);
  });

  it("takes no turn for a request aborted before it asked", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(ask("a", controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    void ask("b");
    await jest.advanceTimersByTimeAsync(0);
    expect(left).toEqual(["b"]);
  });
});
