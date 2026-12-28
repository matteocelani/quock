import { act, render } from "@testing-library/react-native";
import type { FlashListProps } from "@shopify/flash-list";
import React, { createRef } from "react";
import type { GestureResponderEvent, NativeScrollEvent, NativeSyntheticEvent, View } from "react-native";
import { MessageList, type MessageListHandle } from "@/components/chat/MessageList";
import type { DbMessage } from "@/lib/db/types";
import { asChatId, asMessageId } from "@/lib/types/ids";

const mockScrollToEnd = jest.fn();
const mockScrollToOffset = jest.fn();
let mockListProps: FlashListProps<DbMessage>;

jest.mock("react-native-keyboard-controller", () => jest.requireActual<object>("react-native-keyboard-controller/jest"));
// The rows are not under test: the list only hands over its handlers and records the scrolls.
jest.mock("@/components/chat/AssistantMessage", () => ({ AssistantMessage: () => null }));
jest.mock("@/components/chat/UserMessage", () => ({ UserMessage: () => null }));
jest.mock("@shopify/flash-list", () => {
  const { forwardRef, useImperativeHandle } = jest.requireActual<typeof import("react")>("react");
  return {
    FlashList: forwardRef((props: FlashListProps<DbMessage>, ref: React.Ref<unknown>): null => {
      mockListProps = props;
      useImperativeHandle(ref, () => ({
        scrollToEnd: mockScrollToEnd,
        scrollToOffset: mockScrollToOffset,
        getLayout: () => ({ x: 0, y: mockRowTop, width: 0, height: 0 }),
        getFirstItemOffset: () => 0,
      }));
      return null;
    }),
  };
});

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
  return { ref, touch, drag, landAndGrow };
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
