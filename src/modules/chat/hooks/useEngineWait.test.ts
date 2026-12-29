import { act, renderHook } from "@testing-library/react-native";
import { asChatId } from "@/lib/types/ids";
import { useEngineWait } from "@/modules/chat/hooks/useEngineWait";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

const FIRST = asChatId("chat-1");
const SECOND = asChatId("chat-2");

describe("useEngineWait", () => {
  it("names the chat being served until this chat's turn comes", () => {
    const { joinEngine, leaveEngine } = useStreamingStore.getState();
    const running = new AbortController();
    const { result } = renderHook(() => useEngineWait(SECOND));
    act(() => joinEngine(FIRST, running));
    // This chat has asked nothing of the engine yet.
    expect(result.current).toBeNull();
    act(() => joinEngine(SECOND, new AbortController()));
    expect(result.current).toBe(FIRST);
    act(() => leaveEngine(running));
    expect(result.current).toBeNull();
  });
});
