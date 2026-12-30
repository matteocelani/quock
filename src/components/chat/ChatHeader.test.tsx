import { render } from "@testing-library/react-native";
import React from "react";
import { ChatHeader } from "@/components/chat/ChatHeader";
import type { FloatingHeaderViewProps } from "@/components/layout/FloatingHeader";
import type { CloudModel } from "@/modules/models/api/models";
import { APPLE_INTELLIGENCE_CLOUD_MODEL } from "@/modules/models/lib/appleIntelligenceModel";

let mockModel: CloudModel | null = null;
const mockHeader = jest.fn<void, [FloatingHeaderViewProps]>();
const mockNoop = (): void => undefined;
jest.mock("@/components/layout/FloatingHeader", () => ({
  FloatingHeaderView: (props: FloatingHeaderViewProps): null => {
    mockHeader(props);
    return null;
  },
}));
jest.mock("@/components/chat/chatItemMenu", () => ({ chatItemMenuItems: (): [] => [] }));
jest.mock("@/lib/device/DeviceProvider", () => ({ useDevice: (): object => ({ sidebar: { mode: "drawer" } }) }));
jest.mock("@/lib/stores/overlay.store", () => ({ useOverlayStore: (): (() => void) => mockNoop }));
jest.mock("@/lib/stores/shell.store", () => ({
  useIsSidebarOver: (): boolean => false,
  useShellStore: (): (() => void) => mockNoop,
}));
jest.mock("@/modules/auth/hooks/useAuth", () => ({ useAuth: (): object => ({ user: null }) }));
jest.mock("@/modules/chat/hooks/useChatCommands", () => ({ useChatCommands: (): object => ({ openSettings: mockNoop }) }));
jest.mock("@/modules/chat/hooks/useChats", () => ({ useChats: (): object => ({ data: [] }) }));
jest.mock("@/modules/chat/hooks/useIsNewChat", () => ({ useIsNewChat: (): boolean => true }));
jest.mock("@/modules/models/hooks/useChatModel", () => ({ useChatModel: (): object => ({ model: mockModel }) }));

describe("ChatHeader's model pill", () => {
  it.each<[string, CloudModel | null, string | null, boolean, boolean]>([
    ["no model", null, null, false, false],
    ["a cloud model", { name: "gpt-oss:120b-cloud" }, "gpt-oss:120b", false, false],
    ["a downloaded model", { name: "qwen3.5:2b-mlx-bf16", isOnDevice: true }, "qwen3.5:2b", true, false],
    ["Apple Intelligence", APPLE_INTELLIGENCE_CLOUD_MODEL, "Apple Intelligence", true, true],
  ])("names %s and where it runs", (_name, model, modelName, isOnDevice, isAppleIntelligence) => {
    mockModel = model;
    render(<ChatHeader chatId={null} onNewChat={mockNoop} />);
    expect(mockHeader).toHaveBeenLastCalledWith(expect.objectContaining({ modelName, isOnDevice, isAppleIntelligence }));
  });
});
