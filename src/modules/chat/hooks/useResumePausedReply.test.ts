import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import type { DbMessage } from "@/lib/db/types";
import { asChatId, asMessageId } from "@/lib/types/ids";
import { useResumePausedReply } from "@/modules/chat/hooks/useResumePausedReply";
import { usePausedReplyStore } from "@/modules/chat/stores/pausedReply.store";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

const original = AppState.currentState;
const chat = asChatId("chat-1");
const reply = { id: asMessageId(7), hasText: true };
const row = { id: reply.id, status: "interrupted" } as DbMessage;
let change: (state: AppStateStatus) => void = () => undefined;

function setState(state: AppStateStatus): void {
  AppState.currentState = state;
  act(() => change(state));
}

beforeEach(() => {
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    change = listener as typeof change;
    return { remove: (): void => undefined } as ReturnType<typeof AppState.addEventListener>;
  });
});

afterEach(() => {
  AppState.currentState = original;
  jest.restoreAllMocks();
  usePausedReplyStore.setState(usePausedReplyStore.getInitialState());
});

describe("useResumePausedReply", () => {
  it("goes on once, when the person is back", () => {
    const resume = jest.fn();
    renderHook(() => useResumePausedReply(chat, row, true, resume));
    AppState.currentState = "background";
    act(() => usePausedReplyStore.getState().set(chat, reply));
    setState("inactive");
    expect(resume).not.toHaveBeenCalled();
    setState("active");
    setState("active");
    expect(resume.mock.calls).toEqual([[reply]]);
  });

  it("waits for its own chat to be on screen", () => {
    AppState.currentState = "active";
    const other = jest.fn();
    renderHook(() => useResumePausedReply(asChatId("chat-2"), row, true, other));
    act(() => usePausedReplyStore.getState().set(chat, reply));
    expect(other).not.toHaveBeenCalled();
    const own = jest.fn();
    renderHook(() => useResumePausedReply(chat, row, true, own));
    expect(own).toHaveBeenCalledTimes(1);
  });

  it("waits for the thread to show the pause, and only as its last message", () => {
    AppState.currentState = "active";
    const resume = jest.fn();
    const { rerender } = renderHook((last: DbMessage) => useResumePausedReply(chat, last, true, resume), {
      initialProps: { ...row, status: "streaming" },
    });
    act(() => usePausedReplyStore.getState().set(chat, reply));
    rerender({ ...row, id: asMessageId(9) });
    expect(resume).not.toHaveBeenCalled();
    rerender(row);
    expect(resume.mock.calls).toEqual([[reply]]);
  });

  it("forgets the pause once another run starts, so a reply the person stopped stays stopped", () => {
    AppState.currentState = "active";
    const resume = jest.fn();
    const { rerender } = renderHook((canResume: boolean) => useResumePausedReply(chat, row, canResume, resume), {
      initialProps: false,
    });
    act(() => usePausedReplyStore.getState().set(chat, reply));
    const controller = new AbortController();
    act(() => useStreamingStore.getState().startStream(chat, controller));
    act(() => useStreamingStore.getState().endStream(chat, controller));
    rerender(true);
    expect(resume).not.toHaveBeenCalled();
  });
});
