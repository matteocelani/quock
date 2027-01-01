import * as Clipboard from "expo-clipboard";
import {
  cameraDeniedToast,
  filesFailedToast,
  linkCopyFailedToast,
  linkFailedToast,
  linkShareFailedToast,
  messageCopyFailedToast,
  messageShareFailedToast,
  replyShareFailedToast,
  noMailAccountToast,
  notificationsDeniedToast,
  notifyAskToast,
  photoShareFailedToast,
  photosFailedToast,
  settingsFailedToast,
  systemSettingsFailedToast,
} from "@/lib/hooks/systemToasts";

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

  it("words the Settings toast without an action", () => {
    const toast = settingsFailedToast();
    expect(toast.title).toBe("Couldn't open Settings.");
    expect(toast.description).toBe("Open Settings from the Home Screen.");
    expect(toast.tone).toBe("error");
    expect(toast.action).toBeUndefined();
  });

  it("words the Mac's System Settings toast without a link to copy", () => {
    const toast = systemSettingsFailedToast();
    expect(toast.title).toBe("Couldn't open System Settings.");
    expect(toast.description).toBe("Open it from the Apple menu.");
    expect(toast.action).toBeUndefined();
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

  it("words each copy, share and picker failure with its object and a Try Again that reruns it", () => {
    const onTryAgain = jest.fn();
    const cases = [
      [photoShareFailedToast(onTryAgain), "Couldn't share the photo.", "The share sheet isn't available right now."],
      [linkCopyFailedToast(onTryAgain), "Couldn't copy the link.", "The clipboard isn't available right now."],
      [linkShareFailedToast(onTryAgain), "Couldn't share the link.", "The share sheet isn't available right now."],
      [messageCopyFailedToast(onTryAgain), "Couldn't copy the message.", "The clipboard isn't available right now."],
      [messageShareFailedToast(onTryAgain), "Couldn't share the message.", "The share sheet isn't available right now."],
      [replyShareFailedToast(onTryAgain), "Couldn't share the reply.", "The share sheet isn't available right now."],
      [photosFailedToast(onTryAgain), "Couldn't open your photos.", "Photos isn't available right now."],
      [filesFailedToast(onTryAgain), "Couldn't open your files.", "Files isn't available right now."],
    ] as const;
    for (const [toast, title, description] of cases) {
      expect(toast.title).toBe(title);
      expect(toast.description).toBe(description);
      expect(toast.tone).toBe("error");
      expect(toast.action?.label).toBe("Try Again");
      toast.action?.onPress();
    }
    expect(onTryAgain).toHaveBeenCalledTimes(cases.length);
  });

  it("copies through the clipboard shim when Copy Link is pressed", () => {
    linkFailedToast("https://example.com").action?.onPress();
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith("https://example.com");
  });
});
