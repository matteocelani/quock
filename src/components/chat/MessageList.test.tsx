import { act, render, screen } from "@testing-library/react-native";
import type { FlashListProps } from "@shopify/flash-list";
import React, { createRef, useContext, useEffect } from "react";
import type { GestureResponderEvent, LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, View } from "react-native";
import { MessageList, type MessageListHandle } from "@/components/chat/MessageList";
import { HoldOpeningContext } from "@/components/chat/useThreadOpening";
import type { DbMessage } from "@/lib/db/types";
import { asChatId, asMessageId } from "@/lib/types/ids";
import { OPENING_MAX_MS, OPENING_QUIET_MS } from "@/modules/chat/constants";

const mockScrollToEnd = jest.fn();
const mockScrollToOffset = jest.fn();
const mockScrollToIndex = jest.fn();
const mockNativeScrollToEnd = jest.fn();
let mockListProps: FlashListProps<DbMessage>;

jest.mock("react-native-keyboard-controller", () => jest.requireActual<object>("react-native-keyboard-controller/jest"));
// The rows are not under test: the list only hands over its handlers and records the scrolls.
jest.mock("@/components/chat/AssistantMessage", () => ({ AssistantMessage: () => null }));
jest.mock("@/components/layout/ReadingColumn", () => ({ ReadingColumn: ({ children }: React.PropsWithChildren) => children }));
jest.mock("@/components/chat/UserMessage", () => ({ UserMessage: () => null }));
jest.mock("@shopify/flash-list", () => {
  const { forwardRef, useImperativeHandle } = jest.requireActual<typeof import("react")>("react");
  return {
    FlashList: forwardRef((props: FlashListProps<DbMessage>, ref: React.Ref<unknown>): React.ReactElement | null => {
      mockListProps = props;
      useImperativeHandle(ref, () => ({
        scrollToEnd: mockScrollToEnd,
        scrollToOffset: mockScrollToOffset,
        scrollToIndex: mockScrollToIndex,
        getNativeScrollRef: () => ({ scrollToEnd: mockNativeScrollToEnd }),
        getLayout: () => ({ x: 0, y: mockRowTop, width: 0, height: 0 }),
        getFirstItemOffset: () => 0,
      }));
      return (props.ListHeaderComponent as React.ReactElement | undefined) ?? null;
    }),
  };
});

const FRAME_MS = 17;
const VIEWPORT = 600;
const mockRowTop = 500;
const CONTENT = 2000;
const END = CONTENT - VIEWPORT;
const MESSAGES: DbMessage[] = [
  {
    id: asMessageId(1), chatId: asChatId("chat"), role: "assistant", content: "Hello", thinking: null, model: null,
    createdAt: 0, updatedAt: 0, thinkingTimeStart: null, thinkingTimeEnd: null, status: "streaming", errorCode: null,
    webSearchFailed: false, sentWithThink: false, sentWithWebSearch: false, hasReadWeb: false, versionIndex: 0, versionCount: 1,
  },
];

function scrollAt(y: number): NativeSyntheticEvent<NativeScrollEvent> {
  const nativeEvent = { contentOffset: { x: 0, y }, contentSize: { width: 0, height: CONTENT }, layoutMeasurement: { width: 0, height: VIEWPORT } };
  return { nativeEvent } as NativeSyntheticEvent<NativeScrollEvent>;
}

function mount() {
  const ref = createRef<MessageListHandle>();
  const anchorSpace = createRef<View>();
  const list = (isStreaming: boolean): React.ReactElement => (
    <MessageList ref={ref} messages={MESSAGES} isStreaming={isStreaming} anchorSpace={anchorSpace} />
  );
  const { rerender } = render(list(true));
  act(() => jest.runOnlyPendingTimers());
  const touch = (): void => act(() => mockListProps.onTouchStart?.({} as GestureResponderEvent));
  const drag = (from: number, to: number): void =>
    act(() => {
      mockListProps.onScrollBeginDrag?.(scrollAt(from));
      mockListProps.onScrollEndDrag?.(scrollAt(to));
    });
  // The scroll the landing itself asks for is let through first, so only the growth after it is counted.
  const landAndGrow = (): void => {
    rerender(list(false));
    act(() => jest.runOnlyPendingTimers());
    mockScrollToEnd.mockClear();
    act(() => mockListProps.onContentSizeChange?.(0, CONTENT));
  };
  const tapStatusBar = (): void =>
    act(() => mockListProps.onScrollToTop?.(scrollAt(0)));
  return { ref, touch, drag, tapStatusBar, landAndGrow };
}

describe("MessageList landing", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("follows the landed reply when the reader has just dragged back to the end", () => {
    const { touch, drag, landAndGrow } = mount();
    touch();
    drag(0, END);
    landAndGrow();
    expect(mockScrollToEnd).toHaveBeenCalledTimes(1);
  });

  it("follows the landed reply when the reader has just tapped the jump to the latest", () => {
    const { ref, touch, drag, landAndGrow } = mount();
    touch();
    drag(END, 0);
    act(() => ref.current?.scrollToLatest());
    landAndGrow();
    expect(mockScrollToEnd).toHaveBeenCalledTimes(1);
  });

  it("leaves the page where a tap or a drag away from the end put it", () => {
    const { touch, drag, landAndGrow } = mount();
    touch();
    landAndGrow();
    expect(mockScrollToEnd).not.toHaveBeenCalled();
    touch();
    drag(END, 0);
    landAndGrow();
    expect(mockScrollToEnd).not.toHaveBeenCalled();
  });
});

describe("MessageList after a tap on the status bar", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("stays at the top when the landed thread changes height", () => {
    const { tapStatusBar, landAndGrow } = mount();
    tapStatusBar();
    landAndGrow();
    expect(mockScrollToEnd).not.toHaveBeenCalled();
  });

  it("climbs again, since the step of a reply in flight cancels the system's own climb", () => {
    const { tapStatusBar } = mount();
    mockScrollToOffset.mockClear();
    tapStatusBar();
    expect(mockScrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: true });
  });
});

describe("MessageList restart", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const CASES: [string, DbMessage["status"], string, number][] = [
    ["stays put when a paused reply without text starts over", "interrupted", "", 0],
    ["stays put when a paused reply goes on from its text", "interrupted", "Half", 0],
    ["jumps to a reply that is written afresh", "complete", "", 1],
  ];
  it.each(CASES)("%s", (_name, before, content, scrolls) => {
    const anchorSpace = createRef<View>();
    const list = (status: DbMessage["status"]): React.ReactElement => (
      <MessageList messages={[{ ...MESSAGES[0], status, content }]} isStreaming={status === "streaming"} anchorSpace={anchorSpace} />
    );
    const { rerender } = render(list(before));
    act(() => jest.runOnlyPendingTimers());
    act(() => {
      mockListProps.onScrollBeginDrag?.(scrollAt(END));
      mockListProps.onScrollEndDrag?.(scrollAt(0));
    });
    mockScrollToEnd.mockClear();
    rerender(list("pending"));
    rerender(list("streaming"));
    act(() => jest.runOnlyPendingTimers());
    expect(mockScrollToEnd).toHaveBeenCalledTimes(scrolls);
  });
});

describe("MessageList search hit", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockScrollToEnd.mockClear();
    mockScrollToOffset.mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([false, true])("opens at the hit and never heads for the end (streaming: %s)", (isStreaming) => {
    const highlight = { messageId: asMessageId(1), query: "hello" };
    render(<MessageList messages={MESSAGES} isStreaming={isStreaming} highlight={highlight} anchorSpace={createRef<View>()} />);
    act(() => jest.runOnlyPendingTimers());
    expect(mockScrollToOffset).toHaveBeenCalledTimes(1);
    expect(mockScrollToEnd).not.toHaveBeenCalled();
  });
});

describe("MessageList opening a finished chat", () => {
  const landed: DbMessage[] = MESSAGES.map((m) => ({ ...m, status: "complete" }));
  let releases: (() => void)[] = [];
  // Stands in for a reply's text view, which learns its height only after it is on screen.
  function LateText(): null {
    const hold = useContext(HoldOpeningContext);
    useEffect(() => {
      if (hold !== null) releases.push(hold());
    }, [hold]);
    return null;
  }
  const isHidden = (): boolean => String(screen.getByTestId("thread").props.className).includes("opacity-0");
  const layOut = (height: number): void =>
    act(() => {
      mockListProps.onLayout?.({ nativeEvent: { layout: { x: 0, y: 0, width: 400, height: VIEWPORT } } } as LayoutChangeEvent);
      mockListProps.onContentSizeChange?.(400, height);
    });
  const wait = (ms: number): void => act(() => jest.advanceTimersByTime(ms));
  const open = (props: Partial<React.ComponentProps<typeof MessageList>> = {}): void => {
    render(<MessageList messages={landed} isStreaming={false} anchorSpace={createRef<View>()} header={<LateText />} {...props} />);
  };
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    releases = [];
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("shows it at its end once every height is known, and glides nowhere", () => {
    open();
    expect(mockListProps.initialScrollIndex).toBe(landed.length - 1);
    layOut(700);
    wait(OPENING_QUIET_MS);
    expect(isHidden()).toBe(true);
    act(() => releases.forEach((release) => release()));
    layOut(CONTENT);
    expect(isHidden()).toBe(true);
    mockNativeScrollToEnd.mockClear();
    let indexAtPin: number | null | undefined = null;
    mockNativeScrollToEnd.mockImplementationOnce(() => {
      indexAtPin = mockListProps.initialScrollIndex;
    });
    wait(OPENING_QUIET_MS);
    // FlashList goes back to the index on every commit, so it is let go before the last pin, never after.
    expect(mockListProps.initialScrollIndex).toBeUndefined();
    expect(isHidden()).toBe(true);
    wait(FRAME_MS);
    expect(mockNativeScrollToEnd).toHaveBeenCalledWith({ animated: false });
    expect(indexAtPin).toBeUndefined();
    expect(isHidden()).toBe(false);
    expect(mockScrollToEnd).not.toHaveBeenCalledWith({ animated: true });
  });

  it.each([
    ["no height yet", null],
    ["a height short of its texts", VIEWPORT - 100],
  ])("is placed at its end when the limit comes with %s, and follows the late one", (_name, height) => {
    open();
    if (height !== null) layOut(height);
    wait(OPENING_MAX_MS - 1);
    expect(isHidden()).toBe(true);
    mockNativeScrollToEnd.mockClear();
    wait(1 + FRAME_MS);
    expect(mockNativeScrollToEnd).toHaveBeenCalledWith({ animated: false });
    expect(mockScrollToIndex).not.toHaveBeenCalled();
    expect(isHidden()).toBe(false);
    layOut(CONTENT);
    expect(mockScrollToEnd).toHaveBeenLastCalledWith({ animated: false });
    expect(mockScrollToEnd).not.toHaveBeenCalledWith({ animated: true });
  });

  it("stays at the top when the whole chat fits", () => {
    open({ header: undefined });
    layOut(VIEWPORT - 100);
    wait(OPENING_QUIET_MS + FRAME_MS);
    expect(isHidden()).toBe(false);
    expect(mockScrollToIndex).toHaveBeenCalledWith({ index: 0, animated: false });
  });

  it.each([
    ["a reply being written", { messages: [...landed.slice(0, -1), { ...landed[landed.length - 1], status: "pending" as const }] }],
    ["a search hit", { highlight: { messageId: asMessageId(1), query: "hello" } }],
    ["a thread kept at its start", { shouldOpenAtStart: true }],
  ])("shows %s at once", (_name, props) => {
    open(props);
    expect(isHidden()).toBe(false);
    expect(mockListProps.initialScrollIndex).toBeUndefined();
  });
});
