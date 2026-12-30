import { act, renderHook } from "@testing-library/react-native";
import { asChatId } from "@/lib/types/ids";
import { useStopRepliesOnSignOut } from "@/modules/chat/hooks/useStopRepliesOnSignOut";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

const CHAT = asChatId("chat-1");

// Returns whether a reply under way survived the move from one account to the next.
function goesOn(from: string | undefined, to: string | undefined): boolean {
  const controller = new AbortController();
  act(() => useStreamingStore.getState().startStream(CHAT, controller));
  const { rerender } = renderHook(
    ({ accountId }: { accountId: string | undefined }) => useStopRepliesOnSignOut(accountId),
    { initialProps: { accountId: from } },
  );
  rerender({ accountId: to });
  return !controller.signal.aborted;
}

describe("useStopRepliesOnSignOut", () => {
  it("stops the replies under way on a sign-out or a change of account", () => {
    expect(goesOn("a", undefined)).toBe(false);
    expect(goesOn("a", "b")).toBe(false);
    expect(useStreamingStore.getState().streamingChatIds.size).toBe(0);
  });

  it("lets them go on through a sign-in, or when nothing changed", () => {
    expect(goesOn(undefined, "a")).toBe(true);
    expect(goesOn("a", "a")).toBe(true);
  });
});
