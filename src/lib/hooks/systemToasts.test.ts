import {
  cameraDeniedToast,
  linkFailedToast,
  noMailAccountToast,
  notificationsDeniedToast,
  notifyAskToast,
} from "@/lib/hooks/systemToasts";

jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));

describe("system toasts", () => {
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


  it("words the mail toast as the catalogue does", () => {
    expect(noMailAccountToast("hello@ollama.com").description).toBe("Write to hello@ollama.com.");
  });
});
