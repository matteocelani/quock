import ExpoModulesCore
import UIKit
import UserNotifications

private let chatIdKey = "chatId"
private let messageIdKey = "messageId"
private let textKey = "text"
private let answerCategory = "answer"
private let replyAction = "reply"
// Typed replies wait on disk until JS sends them: a Reply that wakes a suspended or killed Quock must outlive the process.
private let pendingRepliesKey = "quock.answerNotification.pendingReplies"

// Holds a tapped answer until JS takes it: a tap that cold-starts the app lands before any listener exists.
// Main-thread only, which is where the notification center delivers and where the module reads it.
enum AnswerNotificationTaps {
  static var pendingChatId: String?
  static var pendingMessageId: String?
  static var onTap: (() -> Void)?
  static var onReply: (() -> Void)?
  // Keeps a woken app running from the Reply until JS starts the send, which then holds its own assertion.
  static var replyWindow: UIBackgroundTaskIdentifier = .invalid

  static func record(_ chatId: String, messageId: String?) {
    pendingChatId = chatId
    pendingMessageId = messageId
    onTap?()
  }

  static func queueReply(chatId: String, text: String) {
    let defaults = UserDefaults.standard
    var queue = defaults.array(forKey: pendingRepliesKey) as? [[String: String]] ?? []
    queue.append([chatIdKey: chatId, textKey: text])
    defaults.set(queue, forKey: pendingRepliesKey)
    openReplyWindow()
    onReply?()
  }

  static func takeReplies() -> [[String: String]] {
    let defaults = UserDefaults.standard
    let queue = defaults.array(forKey: pendingRepliesKey) as? [[String: String]] ?? []
    defaults.removeObject(forKey: pendingRepliesKey)
    closeReplyWindow()
    return queue
  }

  // Nil forgets every chat's.
  static func forget(_ chatIds: [String]?) {
    let defaults = UserDefaults.standard
    let queue = defaults.array(forKey: pendingRepliesKey) as? [[String: String]] ?? []
    let kept = queue.filter { reply in chatIds.map { !$0.contains(reply[chatIdKey] ?? "") } ?? false }
    if kept.isEmpty { _ = takeReplies() } else { defaults.set(kept, forKey: pendingRepliesKey) }
    guard let pending = pendingChatId, chatIds?.contains(pending) ?? true else { return }
    pendingChatId = nil
    pendingMessageId = nil
  }

  private static func openReplyWindow() {
    guard replyWindow == .invalid else { return }
    replyWindow = UIApplication.shared.beginBackgroundTask(withName: "quock.reply") { closeReplyWindow() }
  }

  private static func closeReplyWindow() {
    guard replyWindow != .invalid else { return }
    UIApplication.shared.endBackgroundTask(replyWindow)
    replyWindow = .invalid
  }
}

// Owns the notification-center delegate from launch, so a tap is caught even before the JS runtime starts.
public class AnswerNotificationAppDelegate: BaseExpoAppDelegateSubscriber, ExpoAppDelegateSubscriberProtocol,
  UNUserNotificationCenterDelegate
{
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let center = UNUserNotificationCenter.current()
    center.delegate = self
    // No .foreground: what is typed is sent from the background, and the answer comes back as its own banner.
    // design: 70-system.html#System · answer notification, Reply
    let reply = UNTextInputNotificationAction(
      identifier: replyAction, title: "Reply", options: [],
      icon: UNNotificationActionIcon(systemImageName: "arrowshape.turn.up.left"),
      textInputButtonTitle: "Send", textInputPlaceholder: "Reply")
    center.setNotificationCategories([
      UNNotificationCategory(
        identifier: answerCategory, actions: [reply], intentIdentifiers: [], options: [])
    ])
    return true
  }

  // The user is already back in the app, where the answer is on screen: a banner over it would only repeat it.
  public func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    #if targetEnvironment(macCatalyst)
      // Posted only when nobody is looking, which UIKit does not see here: to it the app is always in front.
      completionHandler([.banner, .list, .sound])
    #else
      completionHandler([])
    #endif
  }

  public func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    didReceive response: UNNotificationResponse,
    withCompletionHandler completionHandler: @escaping () -> Void
  ) {
    let userInfo = response.notification.request.content.userInfo
    if let chatId = userInfo[chatIdKey] as? String {
      if response.actionIdentifier == replyAction {
        // Queued before the handler returns, so the reply window is open before iOS may suspend the app again.
        if let typed = response as? UNTextInputNotificationResponse,
          !typed.userText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        {
          AnswerNotificationTaps.queueReply(chatId: chatId, text: typed.userText)
        }
      } else if response.actionIdentifier == UNNotificationDefaultActionIdentifier {
        AnswerNotificationTaps.record(chatId, messageId: userInfo[messageIdKey] as? String)
      }
    }
    completionHandler()
  }
}

public class AnswerNotificationModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AnswerNotification")

    Events("onOpenChat", "onReply")

    OnStartObserving {
      DispatchQueue.main.async { [weak self] in
        AnswerNotificationTaps.onTap = { self?.sendEvent("onOpenChat") }
        AnswerNotificationTaps.onReply = { self?.sendEvent("onReply") }
      }
    }

    OnStopObserving {
      DispatchQueue.main.async {
        AnswerNotificationTaps.onTap = nil
        AnswerNotificationTaps.onReply = nil
      }
    }

    // Local notifications only: nothing registers with APNs, so the app carries no push entitlement.
    AsyncFunction("requestPermission") { () async throws -> Bool in
      try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
    }

    // The user can revoke it in iOS Settings at any time, and a request posted without it is dropped silently.
    AsyncFunction("isAuthorized") { () async -> Bool in
      await UNUserNotificationCenter.current().notificationSettings().authorizationStatus == .authorized
    }

    // Kept for JS from before answers were keyed by message: one banner per chat.
    AsyncFunction("post") { (title: String, body: String, chatId: String) async throws in
      try await AnswerNotificationModule.post(title: title, body: body, chatId: chatId, messageId: nil)
    }

    // Resolves once iOS has the request, so the caller can hold the background window open until then.
    AsyncFunction("postAnswer") { (title: String, body: String, chatId: String, messageId: String) async throws in
      try await AnswerNotificationModule.post(title: title, body: body, chatId: chatId, messageId: messageId)
    }

    AsyncFunction("takeOpenedAnswer") { () -> [String: String]? in
      guard let chatId = AnswerNotificationTaps.pendingChatId else { return nil }
      var opened = [chatIdKey: chatId]
      opened[messageIdKey] = AnswerNotificationTaps.pendingMessageId
      AnswerNotificationTaps.pendingChatId = nil
      AnswerNotificationTaps.pendingMessageId = nil
      return opened
    }.runOnQueue(.main)

    AsyncFunction("takeOpenedChatId") { () -> String? in
      let chatId = AnswerNotificationTaps.pendingChatId
      AnswerNotificationTaps.pendingChatId = nil
      AnswerNotificationTaps.pendingMessageId = nil
      return chatId
    }.runOnQueue(.main)

    // Closes the reply window: JS holds its own background assertion before it asks.
    AsyncFunction("takeReplies") { () -> [[String: String]] in
      AnswerNotificationTaps.takeReplies()
    }.runOnQueue(.main)

    // With the chats gone: the banners still listed carry a chat's title and words, and a typed reply waits on disk.
    AsyncFunction("forgetAnswers") { (chatIds: [String]?) async in
      let center = UNUserNotificationCenter.current()
      if let chatIds {
        let gone = await center.deliveredNotifications().map(\.request).filter { request in
          (request.content.userInfo[chatIdKey] as? String).map(chatIds.contains) ?? false
        }
        center.removeDeliveredNotifications(withIdentifiers: gone.map(\.identifier))
      } else {
        center.removeAllDeliveredNotifications()
      }
      await MainActor.run { AnswerNotificationTaps.forget(chatIds) }
    }
  }

  private static func post(title: String, body: String, chatId: String, messageId: String?) async throws {
    let content = UNMutableNotificationContent()
    content.title = title
    content.body = body
    content.sound = .default
    // One stack per chat, with the Reply action.
    content.threadIdentifier = chatId
    content.categoryIdentifier = answerCategory
    var userInfo: [String: String] = [chatIdKey: chatId]
    userInfo[messageIdKey] = messageId
    content.userInfo = userInfo
    // Keyed by reply, so several finished answers in one chat stack under its thread instead of replacing each other.
    let identifier = messageId.map { "answer.\(chatId).\($0)" } ?? "answer.\(chatId)"
    let request = UNNotificationRequest(identifier: identifier, content: content, trigger: nil)
    try await UNUserNotificationCenter.current().add(request)
  }
}
