import {
  attachLimitToast,
  cameraDeniedToast,
  mailUnavailableToast,
  modelReadyToast,
  sendFailedToast,
  linkFailedToast,
  notificationsDeniedToast,
  notifyAskToast,
} from "@/lib/hooks/toastCatalog";

jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));

describe("toast catalog", () => {
  it("words the camera toast with one Open Settings action", () => {
    const toast = cameraDeniedToast();
    expect(toast.title).toBe("Camera access is off");
    expect(toast.description).toBe("Allow it in Settings to take photos.");
    expect(toast.action?.label).toBe("Open Settings");
    expect(toast.tone).toBe("info");
  });

  it("words the notifications toast", () => {
    const toast = notificationsDeniedToast();
    expect(toast.title).toBe("Notifications are off for Quock");
    expect(toast.action?.label).toBe("Open Settings");
  });

  it("offers Copy Link when a link will not open", () => {
    const toast = linkFailedToast("https://example.com");
    expect(toast.title).toBe("Couldn't open the link.");
    expect(toast.action?.label).toBe("Copy Link");
    expect(toast.tone).toBe("error");
  });

  it("names the chat in the notify ask with curly quotes", () => {
    const onNotify = jest.fn();
    const toast = notifyAskToast("Cherry blossoms in Kyoto", onNotify);
    expect(toast.description).toBe("“Cherry blossoms in Kyoto” is still replying.");
    toast.action?.onPress();
    expect(onNotify).toHaveBeenCalledTimes(1);
  });

  it("gives a failed send its reason and Try Again", () => {
    const onTryAgain = jest.fn();
    const toast = sendFailedToast(onTryAgain);
    expect(toast.title).toBe("Couldn't send.");
    expect(toast.description).toBe("Check your connection. Your text is back in the composer.");
    expect(toast.action?.label).toBe("Try Again");
    toast.action?.onPress();
    expect(onTryAgain).toHaveBeenCalledTimes(1);
  });

  it("makes a full attachment strip a refused tap with a Warning haptic", () => {
    const toast = attachLimitToast("files", 8);
    expect(toast.title).toBe("You can attach up to 8 files");
    expect(toast.tone).toBe("info");
    expect(toast.haptic).toBe("warning");
  });

  it("words the mail and model-ready toasts as the catalogue does", () => {
    expect(mailUnavailableToast("hello@ollama.com").description).toBe("Write to hello@ollama.com.");
    const ready = modelReadyToast("qwen3.5:2b", "1.6 GB", () => undefined);
    expect(ready.title).toBe("qwen3.5:2b is ready");
    expect(ready.description).toBe("1.6 GB · works offline");
    expect(ready.action?.label).toBe("Use");
  });
});
