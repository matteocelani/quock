import { act, renderHook } from "@testing-library/react-native";
import { asChatId } from "@/lib/types/ids";
import { useStopRepliesOnSignOut } from "@/modules/chat/hooks/useStopRepliesOnSignOut";
import type { AuthStatus } from "@/modules/auth/context/AuthContext";
import { noteCloudReply, useStreamingStore } from "@/modules/chat/stores/streaming.store";

const CHAT = asChatId("chat-1");

// Returns whether a reply under way survived the move from one account to the next.
function goesOn(from: string | undefined, to: string | undefined): boolean {
  const controller = new AbortController();
  act(() => useStreamingStore.getState().startStream(CHAT, controller));
  const { rerender } = renderHook(
    ({ accountId }: { accountId: string | undefined }) => useStopRepliesOnSignOut(accountId, "authenticated"),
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

  it("stops only what the cloud writes where the last account stays on screen", () => {
    const cloud = new AbortController();
    const local = new AbortController();
    noteCloudReply(cloud);
    act(() => {
      useStreamingStore.getState().startStream(CHAT, cloud);
      useStreamingStore.getState().startStream(asChatId("chat-2"), local);
    });
    const initialProps: { status: AuthStatus } = { status: "authenticated" };
    const { rerender } = renderHook(({ status }: { status: AuthStatus }) => useStopRepliesOnSignOut("a", status), { initialProps });
    rerender({ status: "checking" });
    expect(cloud.signal.aborted).toBe(false);
    rerender({ status: "unauthenticated" });
    expect(cloud.signal.aborted).toBe(true);
    expect(local.signal.aborted).toBe(false);
  });
});
