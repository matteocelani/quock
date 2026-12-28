import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import { asMessageId } from "@/lib/types/ids";
import { useResumePausedReply } from "@/modules/chat/hooks/useResumePausedReply";

const original = AppState.currentState;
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

const reply = { id: asMessageId(7), hasText: true };

describe("useResumePausedReply", () => {
  it("goes on once, when the person is back", () => {
    const resume = jest.fn(() => Promise.resolve());
    const { result } = renderHook(() => useResumePausedReply(resume));
    AppState.currentState = "background";
    act(() => result.current(reply));
    setState("inactive");
    expect(resume).not.toHaveBeenCalled();
    setState("active");
    setState("active");
    expect(resume.mock.calls).toEqual([[reply]]);
  });

  it("goes on at once when the pause is reported after the person is back", () => {
    const resume = jest.fn(() => Promise.resolve());
    const { result } = renderHook(() => useResumePausedReply(resume));
    AppState.currentState = "active";
    act(() => result.current(reply));
    expect(resume).toHaveBeenCalledTimes(1);
  });
});
