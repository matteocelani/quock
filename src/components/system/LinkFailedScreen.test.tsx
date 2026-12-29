import { render } from "@testing-library/react-native";
import React from "react";
import type { FloatingHeaderViewProps } from "@/components/layout/FloatingHeader";
import { LinkFailedScreen } from "@/components/system/LinkFailedScreen";
import type { CloudModel } from "@/modules/models/api/models";

let mockModel: CloudModel | null = null;
let mockHeader: FloatingHeaderViewProps | null = null;

jest.mock("lucide-react-native/icons/link-2-off", () => "Link2Off");
jest.mock("expo-router", () => ({ useRouter: (): object => ({ replace: jest.fn() }) }));
jest.mock("@/components/layout/NoticeScreen", () => ({
  NoticeScreen: ({ header }: { header: React.ReactElement }): React.ReactElement => header,
}));
jest.mock("@/components/layout/FloatingHeader", () => ({
  FloatingHeaderView: (props: FloatingHeaderViewProps): null => {
    mockHeader = props;
    return null;
  },
}));
jest.mock("@/lib/stores/overlay.store", () => ({ useOverlayStore: (): (() => void) => () => undefined }));
jest.mock("@/lib/stores/shell.store", () => ({ useShellStore: (): (() => void) => () => undefined }));
jest.mock("@/modules/models/hooks/useChatModel", () => ({ useChatModel: (): object => ({ model: mockModel }) }));

describe("LinkFailedScreen", () => {
  it("shows Apple Intelligence with its own name and mark", () => {
    mockModel = { name: "apple-intelligence", isOnDevice: true };
    render(<LinkFailedScreen />);
    expect(mockHeader).toMatchObject({ modelName: "Apple Intelligence", isAppleIntelligence: true });
  });

  it("leaves the mark off any other model on the device", () => {
    mockModel = { name: "qwen3.5:2b-mlx", isOnDevice: true };
    render(<LinkFailedScreen />);
    expect(mockHeader).toMatchObject({ modelName: "qwen3.5:2b", isAppleIntelligence: false });
  });
});
