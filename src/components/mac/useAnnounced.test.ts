import { act, renderHook } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { LINES_SETTLE_MS, REPLY_TELLS_MS } from "@/components/mac/constants";
import { noteReplyFailure, useAnnounced } from "@/components/mac/useAnnounced";
import type { SendBlockReason } from "@/modules/chat/hooks/useSendBlock";

const ROW = "Ollama isn't running";
const NOTICE = "Ollama isn't running. gemma4:27b needs it.";

interface Lines {
  row: string | null;
  notice: string | null;
  noticeReason?: SendBlockReason;
}

function useLines({ row, notice, noticeReason = "ollamaNotRunning" }: Lines): void {
  useAnnounced("ollama", row, "ollamaNotRunning");
  useAnnounced("composer", notice, noticeReason);
}

describe("what VoiceOver hears of the lines in the window", () => {
  const say = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
  const settle = (ms: number = LINES_SETTLE_MS): void => act(() => void jest.advanceTimersByTime(ms));
  // What was said since the last time it was asked.
  const heard = (): unknown[] => {
    settle();
    const words = say.mock.calls.map(([line]) => line);
    say.mockClear();
    return words;
  };
  const show = (initialProps: Lines): ReturnType<typeof renderHook<void, Lines>> => renderHook(useLines, { initialProps });

  beforeEach(() => void jest.useFakeTimers());
  afterEach(() => {
    show({ row: null, notice: null });
    settle(REPLY_TELLS_MS);
    say.mockClear();
    jest.useRealTimers();
  });

  it("says a line once per change of words, wherever it stands", () => {
    const sidebar = show({ row: ROW, notice: null });
    // The sidebar slides out while the same line comes up over the composer.
    const floating = show({ row: ROW, notice: null });
    sidebar.unmount();
    expect(heard()).toEqual([ROW]);
    floating.rerender({ row: "Starting Ollama…", notice: null });
    expect(heard()).toEqual(["Starting Ollama…"]);
    floating.rerender({ row: null, notice: null });
    expect(heard()).toEqual([]);
    floating.rerender({ row: ROW, notice: null });
    expect(heard()).toEqual([ROW]);
  });

  it("says the composer's words alone when one change shows in both, whichever comes first", () => {
    const window = show({ row: ROW, notice: null });
    settle(LINES_SETTLE_MS / 2);
    window.rerender({ row: ROW, notice: NOTICE });
    expect(heard()).toEqual([NOTICE]);
    // A chat that does not need Ollama: the line that stays was covered already.
    window.rerender({ row: ROW, notice: null });
    expect(heard()).toEqual([]);
  });

  it("says both when they turn up together for different reasons", () => {
    show({ row: ROW, notice: "Choose a model to start.", noticeReason: "noModel" });
    expect(heard()).toEqual([`Choose a model to start. ${ROW}`]);
  });

  it("leaves it to the reply that failed for the same reason", () => {
    const window = show({ row: null, notice: null });
    noteReplyFailure("ollamaNotRunning");
    window.rerender({ row: ROW, notice: NOTICE });
    expect(heard()).toEqual([]);
    window.rerender({ row: null, notice: null });
    settle(REPLY_TELLS_MS);
    // The next time Ollama stops is another matter.
    window.rerender({ row: ROW, notice: NOTICE });
    expect(heard()).toEqual([NOTICE]);
  });

  it("still speaks after a reply that failed for another reason", () => {
    const window = show({ row: null, notice: null });
    noteReplyFailure("signedOut");
    window.rerender({ row: ROW, notice: NOTICE });
    expect(heard()).toEqual([NOTICE]);
  });
});
