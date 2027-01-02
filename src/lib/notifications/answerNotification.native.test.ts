// The JS side of the native module, against a fake of it: what a tap and a banner Reply hand over, and how a binary
// built before them degrades.

import { asChatId, asMessageId } from "@/lib/types/ids";

const mockNative = {
  requestPermission: jest.fn(),
  isAuthorized: jest.fn(),
  post: jest.fn(async () => undefined),
  postAnswer: jest.fn(async () => undefined) as jest.Mock | undefined,
  takeOpenedAnswer: jest.fn() as jest.Mock | undefined,
  takeOpenedChatId: jest.fn(),
  takeReplies: jest.fn() as jest.Mock | undefined,
  forgetAnswers: jest.fn(async () => undefined) as jest.Mock | undefined,
  addListener: jest.fn(() => ({ remove: jest.fn() })),
};

jest.mock("expo", () => ({
  requireOptionalNativeModule: (): typeof mockNative => mockNative,
}));

// Required, not imported: the module reads its native side on load, and an import would run before the fake exists.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const notifications = require("@/lib/notifications/answerNotification") as typeof import("@/lib/notifications/answerNotification");
const { forgetAnswers, notifyAnswerReady, takeNotificationReplies, takeOpenedChat } = notifications;

const CHAT = asChatId("chat-1");

beforeEach(() => {
  jest.clearAllMocks();
  mockNative.postAnswer = jest.fn(async () => undefined);
  mockNative.takeOpenedAnswer = jest.fn();
  mockNative.takeReplies = jest.fn();
});

describe("notifyAnswerReady", () => {
  it("posts one banner per reply, titled by its chat", async () => {
    await notifyAnswerReady(CHAT, asMessageId(42), "Cherry blossoms in Kyoto", "Peak bloom lands in April.\n\nMore.");
    expect(mockNative.postAnswer).toHaveBeenCalledWith(
      "Cherry blossoms in Kyoto",
      "Peak bloom lands in April.",
      CHAT,
      "42",
    );
  });

  it("falls back to the per-chat banner on a binary without per-reply posting", async () => {
    mockNative.postAnswer = undefined;
    await notifyAnswerReady(CHAT, asMessageId(42), "Chat", "Hi");
    expect(mockNative.post).toHaveBeenCalledWith("Chat", "Hi", CHAT);
  });
});

describe("takeOpenedChat", () => {
  it("opens the chat at the reply the banner announced", async () => {
    mockNative.takeOpenedAnswer?.mockResolvedValue({ chatId: "chat-1", messageId: "42" });
    await expect(takeOpenedChat()).resolves.toEqual({ chatId: CHAT, messageId: asMessageId(42) });
  });

  it("opens the chat alone when the banner names no reply", async () => {
    mockNative.takeOpenedAnswer?.mockResolvedValue({ chatId: "chat-1" });
    await expect(takeOpenedChat()).resolves.toEqual({ chatId: CHAT, messageId: null });
  });

  it("reads the old call on a binary built before it", async () => {
    mockNative.takeOpenedAnswer = undefined;
    mockNative.takeOpenedChatId.mockResolvedValue("chat-1");
    await expect(takeOpenedChat()).resolves.toEqual({ chatId: CHAT, messageId: null });
  });
});

describe("takeNotificationReplies", () => {
  it("hands over the typed replies, skipping blank ones", async () => {
    mockNative.takeReplies?.mockResolvedValue([
      { chatId: "chat-1", text: "And in 2028?" },
      { chatId: "chat-1", text: "   " },
    ]);
    await expect(takeNotificationReplies()).resolves.toEqual([{ chatId: CHAT, text: "And in 2028?" }]);
  });

  it("has nothing to send on a binary without background replies, and never throws", async () => {
    mockNative.takeReplies = undefined;
    await expect(takeNotificationReplies()).resolves.toEqual([]);
    mockNative.takeReplies = jest.fn().mockRejectedValue(new Error("gone"));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(takeNotificationReplies()).resolves.toEqual([]);
    warn.mockRestore();
  });
});

describe("forgetAnswers", () => {
  it("asks the system to drop the banners, and does nothing on a binary that cannot", async () => {
    await forgetAnswers();
    await forgetAnswers([CHAT]);
    expect(mockNative.forgetAnswers?.mock.calls).toEqual([[null], [[CHAT]]]);
    mockNative.forgetAnswers = undefined;
    await expect(forgetAnswers()).resolves.toBeUndefined();
  });
});
