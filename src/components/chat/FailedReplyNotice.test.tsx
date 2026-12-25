import React from "react";
import { render } from "@testing-library/react-native";
import { FailedReplyNotice } from "@/components/chat/FailedReplyNotice";
import type { ReplyNoticeProps } from "@/components/chat/ReplyNotice";
import type { DbMessage } from "@/lib/db/types";

const mockOpenPicker = jest.fn();
let mockCard: ReplyNoticeProps | null = null;
jest.mock("@/components/chat/ReplyNotice", () => ({
  ReplyNotice: (props: ReplyNoticeProps): null => {
    mockCard = props;
    return null;
  },
}));
jest.mock("@/lib/stores/overlay.store", () => ({
  useOverlayStore: (pick: (s: unknown) => unknown): unknown =>
    pick({ openModelPicker: mockOpenPicker }),
}));
jest.mock("@/modules/models/hooks/useSwitchToOnDevice", () => ({
  useSwitchToOnDevice: (): (() => string) => (): string => "choose",
}));

describe("FailedReplyNotice", () => {
  it("opens the models on this device for damaged files", () => {
    const message = {
      chatId: 1,
      errorCode: "modelDamaged",
      model: "qwen3.5:2b-mlx",
    } as unknown as DbMessage;
    render(
      <FailedReplyNotice message={message} resetAt={null} handlers={{}} />,
    );
    mockCard?.handlers.manageModels?.();
    expect(mockOpenPicker).toHaveBeenCalledWith("current", "local");
  });
});
