import { createPendingDeletes } from "@/modules/chat/lib/pendingDeletes";
import { asChatId, type ChatId } from "@/lib/types/ids";

const A = asChatId("a");
const B = asChatId("b");

const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("pendingDeletes", () => {
  it("hides the id at once and commits after the window", async () => {
    const seen: ChatId[][] = [];
    const commit = jest.fn(() => Promise.resolve());
    const p = createPendingDeletes(1000, (ids) => seen.push([...ids]));
    p.schedule(A, commit);
    expect(seen.at(-1)).toEqual([A]);
    jest.advanceTimersByTime(999);
    expect(commit).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(commit).toHaveBeenCalledTimes(1);
    await settle();
    expect(seen.at(-1)).toEqual([]);
  });

  it("undo restores the id and never commits", () => {
    const seen: ChatId[][] = [];
    const commit = jest.fn(() => Promise.resolve());
    const p = createPendingDeletes(1000, (ids) => seen.push([...ids]));
    p.schedule(A, commit);
    expect(p.undo(A)).toBe(true);
    expect(seen.at(-1)).toEqual([]);
    jest.advanceTimersByTime(5000);
    expect(commit).not.toHaveBeenCalled();
    expect(p.undo(A)).toBe(false);
  });

  it("commits the older delete when a newer one is scheduled", () => {
    const first = jest.fn(() => Promise.resolve());
    const second = jest.fn(() => Promise.resolve());
    const p = createPendingDeletes(1000, () => undefined);
    p.schedule(A, first);
    p.schedule(B, second);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it("flush commits everything pending once", () => {
    const commit = jest.fn(() => Promise.resolve());
    const p = createPendingDeletes(1000, () => undefined);
    p.schedule(A, commit);
    p.flush();
    jest.advanceTimersByTime(5000);
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("releases the id even when the commit fails", async () => {
    const seen: ChatId[][] = [];
    const p = createPendingDeletes(10, (ids) => seen.push([...ids]));
    p.schedule(A, () => Promise.reject(new Error("boom")));
    jest.advanceTimersByTime(10);
    await settle();
    expect(seen.at(-1)).toEqual([]);
  });
});
