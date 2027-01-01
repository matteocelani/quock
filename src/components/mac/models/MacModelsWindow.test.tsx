import { act, render } from "@testing-library/react-native";
import React from "react";
import type { MacModelsViewProps } from "@/components/mac/models/MacModelsView";
import { MacModelsWindow } from "@/components/mac/models/MacModelsWindow";
import { pretendMac } from "@/lib/device/testMac";
import { macShell } from "@/lib/mac/macShell";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { askMacConsent, useMacConsentStore } from "@/modules/auth/stores/macConsent.store";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

let mockView: MacModelsViewProps | null = null;
const mockStartChatWith = jest.fn();
const mockCancelSignIn = jest.fn();
jest.mock("@/components/mac/models/MacModelsView", () => ({
  MacModelsView: (props: MacModelsViewProps): null => {
    mockView = props;
    return null;
  },
}));
jest.mock("@/components/mac/MacSideWindow", () => ({
  MacSideWindow: ({ children }: { children: React.ReactNode }): React.ReactNode => children,
}));
jest.mock("@/components/mac/models/MacDownloadSheet", () => ({ MacDownloadSheet: (): null => null }));
jest.mock("@/components/mac/onboarding/MacAccountQuestions", () => ({ askAboutOtherAccount: jest.fn() }));
jest.mock("@/components/mac/onboarding/MacConsentSheet", () => ({ MacConsentSheet: (): null => null }));
jest.mock("@/components/mac/onboarding/MacSignInSheet", () => ({ MacSignInSheet: (): null => null }));
jest.mock("@/modules/auth/hooks/useSignInFromMac", () => ({ useSignInFromMac: (): jest.Mock => jest.fn() }));
jest.mock("@/modules/auth/lib/ollamaAccount", () => ({ cancelOllamaSignIn: (): void => mockCancelSignIn() }));
jest.mock("@/modules/chat/hooks/useStartChatWith", () => ({ useStartChatWith: (): jest.Mock => mockStartChatWith }));

describe("the Models window", () => {
  let restore: () => void;
  let closeModels: jest.SpyInstance;
  beforeEach(() => {
    restore = pretendMac();
    jest.clearAllMocks();
    mockView = null;
    closeModels = jest.spyOn(macShell, "closeModels");
    useSettingsStore.setState({ isOnDeviceOnly: true });
    useMacWindowStore.setState({ askedIn: "main" });
  });
  afterEach(() => {
    restore();
    jest.restoreAllMocks();
  });

  it("starts a chat in the main window, brought forward first", () => {
    const order: string[] = [];
    jest.spyOn(macShell, "openMain").mockImplementation(() => void order.push("openMain"));
    mockStartChatWith.mockImplementation(() => void order.push("startChat"));
    render(<MacModelsWindow />);
    const model = { name: "qwen3:4b", isOnDevice: true };
    mockView?.onUseInNewChat(model);
    expect(order).toEqual(["openMain", "startChat"]);
    expect(mockStartChatWith).toHaveBeenCalledWith(model);
  });

  it("holds its whole toolbar while a sheet waits for an answer", () => {
    const setToolbar = jest.spyOn(macShell, "setModelsToolbar");
    render(<MacModelsWindow />);
    expect(setToolbar.mock.lastCall?.[0].segments?.isDisabled).toBeUndefined();
    let letGo = (): void => undefined;
    act(() => void (letGo = useMacWindowStore.getState().holdSheet("models")));
    expect(setToolbar.mock.lastCall?.[0]).toMatchObject({ segments: { isDisabled: true }, buttons: [{ isDisabled: true }] });
    act(() => letGo());
    expect(setToolbar.mock.lastCall?.[0].segments?.isDisabled).toBeUndefined();
  });

  it("closes, with nothing in it, once the first run is back", () => {
    render(<MacModelsWindow />);
    expect(closeModels).not.toHaveBeenCalled();
    mockView = null;
    act(() => useSettingsStore.setState({ isOnDeviceOnly: false, aiConsentAcceptedAt: null }));
    expect(closeModels).toHaveBeenCalledTimes(1);
    expect(mockView).toBeNull();
  });

  it("takes its own sheets with it, and leaves the main window's alone", async () => {
    const { openDownload } = useMacModelsStore.getState();
    const { unmount } = render(<MacModelsWindow />);
    const answer = askMacConsent("models");
    act(() => {
      openDownload("main");
      openDownload("models");
    });
    unmount();
    const { main, models } = useMacModelsStore.getState().downloads;
    expect([main.isOpen, models.isOpen]).toEqual([true, false]);
    await expect(answer).resolves.toBe(false);
    expect(useMacConsentStore.getState().isAsking).toBe(false);
    expect(mockCancelSignIn).toHaveBeenCalledTimes(1);
    expect(useMacWindowStore.getState().askedIn).toBe("main");
  });

  it("leaves a question of the main window open, and lets a sign-in in the browser go on", () => {
    const first = render(<MacModelsWindow />);
    void askMacConsent("main");
    first.unmount();
    expect(useMacConsentStore.getState().isAsking).toBe(true);
    act(() => useMacConsentStore.setState({ isAsking: false }));
    const second = render(<MacModelsWindow />);
    useMacWindowStore.getState().setAskedIn("models");
    second.unmount();
    expect(mockCancelSignIn).not.toHaveBeenCalled();
    expect(useMacWindowStore.getState().askedIn).toBe("main");
  });
});
