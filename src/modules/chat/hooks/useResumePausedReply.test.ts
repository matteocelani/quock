import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import { asChatId, asMessageId } from "@/lib/types/ids";
import { useResumePausedReply } from "@/modules/chat/hooks/useResumePausedReply";
import { usePausedReplyStore } from "@/modules/chat/stores/pausedReply.store";

const original = AppState.currentState;
const chat = asChatId("chat-1");
const reply = { id: asMessageId(7), hasText: true };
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
});

describe("useResumePausedReply", () => {
  it("goes on once, when the person is back", () => {
    const resume = jest.fn();
    renderHook(() => useResumePausedReply(chat, true, resume));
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
    renderHook(() => useResumePausedReply(asChatId("chat-2"), true, other));
    act(() => usePausedReplyStore.getState().set(chat, reply));
    expect(other).not.toHaveBeenCalled();
    const own = jest.fn();
    renderHook(() => useResumePausedReply(chat, true, own));
    expect(own).toHaveBeenCalledTimes(1);
  });
});
