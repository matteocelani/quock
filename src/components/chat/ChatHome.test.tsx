import { act, render } from "@testing-library/react-native";
import React from "react";
import type { ActionSheetPresenterProps } from "@/components/layout/ActionSheetPresenter";
import { ChatHome } from "@/components/chat/ChatHome";
import type { ComposerView } from "@/components/chat/ComposerView";
import type { MenuBarAction } from "@/components/patterns/Menu";
import type { DbMessage } from "@/lib/db/types";
import { useOverlayStoreApi } from "@/lib/stores/overlay.store";
import { WindowStoresProvider } from "@/lib/stores/windowStores";
import { asChatId, asMessageId } from "@/lib/types/ids";

type ComposerViewProps = React.ComponentProps<typeof ComposerView>;

const CHAT = asChatId("chat");
const mockRenders = { composer: 0, laterTurns: 0, excerptMenu: 0 };
const mockSend = jest.fn((_input: { text: string }) => Promise.resolve());
const mockRetry = jest.fn((_id: unknown, _options: unknown) =>
  Promise.resolve(),
);
const mockScrollToLatest = jest.fn();
let mockMessages: DbMessage[] = [];
let mockComposer: ComposerViewProps;
let mockMenu: readonly MenuBarAction[] = [];
let mockList: { onRetry: (id: DbMessage["id"]) => void };
let mockSheet: ActionSheetPresenterProps;

jest.mock("@/lib/contexts/DbContext", () => ({
  useDb: (): object => ({ attachments: { listFiles: (): Promise<never[]> => Promise.resolve([]) } }),
}));
jest.mock("expo-router", () => {
  const router = { replace: jest.fn(), push: jest.fn() };
  return { useRouter: () => router, useFocusEffect: jest.fn(), useIsFocused: () => true };
});
jest.mock("@/components/chat/ComposerView", () => ({
  ComposerView: (props: ComposerViewProps): null => {
    mockRenders.composer += 1;
    mockComposer = props;
    return null;
  },
}));
// Mac build only; these are never drawn here.
jest.mock("@/components/mac/MacComposerView", () => ({ MacComposerView: () => null }));
jest.mock("@/components/mac/MacEmptyChat", () => ({ MacEmptyChat: () => null }));
jest.mock("@/modules/chat/hooks/useSendBlock", () => ({ useCanSearchWeb: () => true, useSendBlock: () => null }));
jest.mock("@/components/layout/ActionSheetPresenter", () => ({
  ActionSheetPresenter: (props: ActionSheetPresenterProps): null => {
    mockRenders.laterTurns += 1;
    mockSheet = props;
    return null;
  },
}));
jest.mock("@/components/patterns/Menu", () => ({
  MENU_BAR_HEIGHT: 44,
  MenuBar: ({ actions }: { actions: readonly MenuBarAction[] }): null => {
    mockRenders.excerptMenu += 1;
    mockMenu = actions;
    return null;
  },
}));
jest.mock("@/components/chat/MessageList", () => {
  const { forwardRef, useImperativeHandle } =
    jest.requireActual<typeof React>("react");
  return {
    MessageList: forwardRef(
      (props: typeof mockList, ref: React.Ref<unknown>): null => {
        mockList = props;
        useImperativeHandle(ref, () => ({
          scrollToLatest: mockScrollToLatest,
        }));
        return null;
      },
    ),
  };
});
jest.mock("@/components/chat/chatStates", () => ({
  chatFailedState: jest.fn(),
  chatUnavailableState: jest.fn(),
}));
jest.mock("@/components/chat/EmptyState", () => ({ EmptyState: () => null }));
jest.mock("@/components/chat/BranchBanner", () => ({
  BranchBanner: () => null,
}));
jest.mock("@/components/chat/AttachSheet", () => ({ AttachPanel: () => null }));
jest.mock("@/components/chat/SpotlightGlow", () => ({
  SpotlightGlow: () => null,
}));
jest.mock("@/components/ui/Backdrop", () => ({ Backdrop: () => null }));
jest.mock("@/components/chat/keyboardDismissal", () => ({
  dismissKeyboardOnFlick: jest.fn(),
}));
jest.mock("@/components/chat/useReplyAnnouncements", () => ({
  useReplyAnnouncements: jest.fn(),
}));
jest.mock("@/components/chat/useFieldReturnAfterOverlay", () => {
  const note = jest.fn();
  return { useFieldReturnAfterOverlay: () => note };
});
jest.mock("@/components/patterns/AsyncContent", () => ({
  AsyncContent: ({
    data,
    children,
  }: {
    data: unknown;
    children: (data: unknown) => React.ReactNode;
  }) => children(data),
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: () => ({ resolved: "light" }),
  useThemeColors: () => ({}),
}));
jest.mock("@/lib/device/DeviceProvider", () => {
  const rect = { x: 0, y: 0, width: 400, height: 800 };
  const device = {
    window: rect,
    pane: rect,
    regions: { reading: rect, composer: rect, display: rect },
  };
  return { useDevice: () => device };
});
jest.mock("@/lib/device/settledKeyboard", () => ({
  useSettledKeyboard: <T,>(
    select: (s: { isVisible: boolean; height: number }) => T,
  ): T => select({ isVisible: false, height: 0 }),
}));
jest.mock("@/modules/chat/hooks/useTrackOpenChat", () => ({
  useTrackOpenChat: jest.fn(),
}));
jest.mock("@/modules/chat/hooks/useGetMessageExtras", () => ({
  useGetMessageExtras: () => undefined,
}));
jest.mock("@/modules/chat/hooks/useGetBranchParent", () => ({
  useGetBranchParent: () => null,
}));
jest.mock("@/modules/chat/hooks/useUpdateMessageVersion", () => ({
  useUpdateMessageVersion: () => undefined,
}));
jest.mock("@/modules/chat/hooks/useEditTray", () => ({
  useEditTray: ({ attachments, onAttach }: { attachments: object[]; onAttach: () => boolean }) => ({ tray: attachments, keptBytes: 0, count: 0, attach: onAttach, remove: () => undefined, take: () => [] }),
}));
jest.mock("@/modules/chat/hooks/useReadChatAhead", () => ({
  useReadChatAhead: jest.fn(),
}));
jest.mock("@/modules/models/hooks/usePrepareOnDeviceModel", () => ({
  usePrepareOnDeviceModel: jest.fn(),
}));
jest.mock("@/modules/chat/hooks/useResumePausedReply", () => ({
  useResumePausedReply: jest.fn(),
}));
jest.mock("@/modules/chat/hooks/useCreateFork", () => {
  const fork = { mutateAsync: jest.fn() };
  return { useCreateFork: () => fork };
});
jest.mock("@/modules/chat/hooks/useChat", () => ({
  isChatNotFoundError: () => false,
  useChat: () => ({
    data: { chat: { parentChatId: null }, messages: mockMessages },
    isLoading: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
  }),
}));
jest.mock("@/modules/chat/hooks/useSendMessage", () => {
  // Read when called: the mocks above are not there yet while this file's imports load.
  const actions = {
    send: (input: { text: string }) => mockSend(input),
    retry: (id: unknown, options: unknown) => mockRetry(id, options),
    continueTurn: jest.fn(),
    editAndResend: jest.fn(),
    abort: jest.fn(),
  };
  return { useSendMessage: () => actions };
});
jest.mock("@/modules/chat/hooks/useChatComposerModes", () => {
  const modes = {
    thinkEnabled: false,
    webSearchEnabled: false,
    setThinkEnabled: jest.fn(),
    setWebSearchEnabled: jest.fn(),
  };
  return { useChatComposerModes: () => modes };
});
jest.mock("@/modules/models/hooks/useChatModel", () => {
  const model = { name: "glm-5.3" };
  const result = { model, sendModel: model, removedName: null };
  return { useChatModel: () => result };
});
jest.mock("@/modules/models/hooks/useModelCapabilities", () => ({
  useHasThinkingCapability: () => true,
  useHasToolsCapability: () => true,
  useHasVisionCapability: () => true,
}));

function turn(id: number, role: DbMessage["role"], content: string): DbMessage {
  return {
    id: asMessageId(id),
    chatId: CHAT,
    role,
    content,
    thinking: null,
    model: null,
    createdAt: 0,
    updatedAt: 0,
    thinkingTimeStart: null,
    thinkingTimeEnd: null,
    status: "complete",
    errorCode: null,
    webSearchFailed: false,
    sentWithThink: false,
    sentWithWebSearch: false,
    hasReadWeb: false,
    versionIndex: 0,
    versionCount: 1,
  };
}

let overlay: ReturnType<typeof useOverlayStoreApi>;
function Screen(): React.ReactElement {
  overlay = useOverlayStoreApi();
  return <ChatHome chatId={CHAT} />;
}
const screen = (): React.ReactElement => (
  <WindowStoresProvider>
    <Screen />
  </WindowStoresProvider>
);

// The screen with its excerpt menu up, then the last reply growing by one flush.
function mountAndFlush(content: string): void {
  mockMessages = [
    turn(1, "user", "Q1"),
    turn(2, "assistant", "A1"),
    turn(3, "user", "Q2"),
    turn(4, "assistant", "Hel"),
  ];
  const { rerender } = render(screen());
  act(() =>
    overlay
      .getState()
      .openExcerptMenu("4:b0", { top: 100, bottom: 140, left: 0, width: 300 }),
  );
  Object.assign(mockRenders, { composer: 0, laterTurns: 0, excerptMenu: 0 });
  mockMessages = [...mockMessages.slice(0, 3), turn(4, "assistant", content)];
  rerender(screen());
}

describe("ChatHome while a reply is written", () => {
  beforeEach(() => jest.clearAllMocks());

  it("leaves the composer and the two overlays alone", () => {
    mountAndFlush("Hello there");
    expect(mockRenders).toEqual({ composer: 0, laterTurns: 0, excerptMenu: 0 });
  });

  it("still acts on the text and the turns as they are now", () => {
    mountAndFlush("Hello there");
    act(() => mockMenu[0].onPress());
    expect(mockSend.mock.calls[0][0].text).toContain("Hello there");
    act(() => mockComposer.onJumpToLatest?.());
    expect(mockScrollToLatest).toHaveBeenCalledTimes(1);
    act(() => mockList.onRetry(asMessageId(2)));
    expect(mockSheet.isOpen).toBe(true);
    act(() => mockSheet.actions[0].onPress());
    expect(mockRetry).toHaveBeenCalledWith(2, { shouldDeleteLater: true });
  });
});
