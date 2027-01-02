import { act, render } from "@testing-library/react-native";
import React from "react";
import { ChatHistoryPanel } from "@/components/chat/ChatHistoryPanel";
import { asChatId } from "@/lib/types/ids";

const mockView = jest.fn<null, []>(() => null);
const mockSweep = jest.fn<void, [boolean, string | undefined]>();
let mockSetShown: (isShown: boolean) => void = () => undefined;

jest.mock("@/components/chat/ChatHistoryView", () => ({
  ChatHistoryView: (): null => mockView(),
}));
jest.mock("@/lib/stores/shell.store", () => ({
  useIsSidebarShown: (): boolean => {
    const [isShown, setIsShown] = jest
      .requireActual<typeof React>("react")
      .useState<boolean>(false);
    mockSetShown = setIsShown;
    return isShown;
  },
  useShellStore: (): (() => void) => jest.fn(),
}));
jest.mock("@/lib/device/DeviceProvider", () => ({
  useDevice: (): object => ({ sidebar: { mode: "drawer" } }),
}));
jest.mock("@/modules/chat/hooks/useDeleteEmptyChats", () => ({
  useDeleteEmptyChats: (isShown: boolean, keepId: string | undefined): void =>
    mockSweep(isShown, keepId),
}));
jest.mock("@/modules/auth/hooks/useAuth", () => ({
  useAuth: (): object => ({ user: null }),
}));
jest.mock("@/modules/chat/hooks/useChats", () => ({
  useChats: (): object => ({ data: [], refetch: jest.fn() }),
}));
jest.mock("@/modules/chat/hooks/useDeleteChatWithUndo", () => ({
  useDeleteChatWithUndo: (): (() => void) => jest.fn(),
}));
jest.mock("@/modules/chat/hooks/useListMessageHits", () => ({
  useListMessageHits: (): object => ({ data: [] }),
}));
jest.mock("@/modules/chat/hooks/useChatActions", () => ({
  useChatActions: (): object => ({}),
}));
jest.mock("@/modules/chat/hooks/useChatCommands", () => ({
  useChatCommands: (): object => ({}),
}));

describe("ChatHistoryPanel", () => {
  it("sweeps the empty chats when it comes on screen, without drawing the list again", () => {
    const noop = (): void => undefined;
    render(
      <ChatHistoryPanel
        onClose={noop}
        onSelectChat={noop}
        onNewChat={noop}
        currentChatId={asChatId("chat-7")}
      />,
    );
    expect(mockSweep).toHaveBeenLastCalledWith(false, "chat-7");
    mockView.mockClear();
    act(() => mockSetShown(true));
    expect(mockSweep).toHaveBeenLastCalledWith(true, "chat-7");
    expect(mockView).not.toHaveBeenCalled();
  });
});
