import { act, render } from "@testing-library/react-native";
import React from "react";
import type { DbMessage } from "@/lib/db/types";
import { WindowStoresProvider } from "@/lib/stores/windowStores";
import { asChatId, asMessageId } from "@/lib/types/ids";
import type { MessageActionProps } from "@/components/chat/ReplyActions";
import { UserMessage } from "@/components/chat/UserMessage";
import type { UserMessageMenuProps } from "@/components/chat/UserMessageMenu";
import { useChatBusyStore } from "@/modules/chat/stores/chatBusy.store";

jest.mock("lucide-react-native/icons/check", () => (): null => null);
jest.mock("lucide-react-native/icons/copy", () => (): null => null);
jest.mock("lucide-react-native/icons/file-text", () => (): null => null);
jest.mock("lucide-react-native/icons/file-x", () => (): null => null);
jest.mock("lucide-react-native/icons/pencil", () => (): null => null);
jest.mock("lucide-react-native/icons/x", () => (): null => null);
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual<typeof import("react-native-reanimated")>("react-native-reanimated/mock"),
  useReducedMotion: (): boolean => false,
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): object => ({ resolved: "light" }),
  useThemeColors: (): Record<string, string> => new Proxy({}, { get: (): string => "#000000" }),
}));
jest.mock("@/lib/device/DeviceProvider", () => ({
  useDevice: (): object => ({ fontScale: 1 }),
  useLayoutMetrics: (): object => ({ bubbleMax: 300 }),
}));
const mockAction = jest.fn();
jest.mock("@/components/chat/ReplyActions", () => ({
  MessageAction: (props: MessageActionProps): null => {
    mockAction(props);
    return null;
  },
}));
const mockMenu = jest.fn();
jest.mock("@/components/chat/UserMessageMenu", () => ({
  UserMessageMenu: ({ children, ...props }: UserMessageMenuProps): React.ReactNode => {
    mockMenu(props);
    return children;
  },
}));

const CHAT = asChatId("chat-1");
const message = {
  id: asMessageId(1),
  chatId: CHAT,
  role: "user",
  content: "Sum it up",
  createdAt: 0,
} as DbMessage;

// Whether the pencil under the bubble and the long-press menu each offer Edit now.
function editOffers(): [boolean, boolean] {
  const pencil = mockAction.mock.calls.map(([props]) => props as MessageActionProps).findLast((props) => props.label === "Edit message");
  return [pencil?.isDisabled !== true, mockMenu.mock.lastCall?.[0].onEdit !== undefined];
}

describe("Edit on a sent message", () => {
  it("waits while a turn is starting or being taken back, since its rows may be about to go", () => {
    act(() => useChatBusyStore.getState().begin("start", CHAT));
    render(<UserMessage message={message} onEdit={jest.fn()} />, { wrapper: WindowStoresProvider });
    expect(editOffers()).toEqual([false, false]);

    act(() => useChatBusyStore.getState().end("start", CHAT));
    expect(editOffers()).toEqual([true, true]);
  });
});
