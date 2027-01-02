import ExpoModulesCore
import ObjectiveC
import UIKit
import UniformTypeIdentifiers

// Images pasted, dropped or tapped on the keyboard for the composer, Shift-Return and the window's ⌘ shortcuts: they
// share the composer's key handling.
// Images go to the cache as JPEG or PNG and reach JS shaped like a library pick.
private let pastedJpegQuality: CGFloat = 0.9
// Seconds: far more than macOS takes to build a menu, about a tenth of one.
private let otherMenuOpening: CFTimeInterval = 1

public class ComposerIntakeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ComposerIntake")

    Events("onPasteImage", "onDropImage", "onDropFiles", "onDropHover", "onKeyCommand")

    OnCreate {
      PasteInterceptor.shared.install()
      SelectionKeeper.shared.install()
      PasteInterceptor.shared.onImage = { [weak self] image in
        self?.sendEvent("onPasteImage", image)
      }
      DropReceiver.shared.onHover = { [weak self] isOver in
        self?.sendEvent("onDropHover", ["isOver": isOver])
      }
      DropReceiver.shared.onImage = { [weak self] image in
        self?.sendEvent("onDropImage", image)
      }
      DropReceiver.shared.onFiles = { [weak self] files in
        self?.sendEvent("onDropFiles", ["files": files])
      }
      KeyCommandRouter.shared.install()
      KeyCommandRouter.shared.onCommand = { [weak self] command in
        self?.sendEvent("onKeyCommand", ["command": command])
      }
    }

    Function("setPasteActive") { (isActive: Bool) in
      PasteInterceptor.shared.isActive = isActive
    }

    Function("setDropRegion") { (x: Double, y: Double, width: Double, height: Double) in
      DispatchQueue.main.async {
        DropReceiver.shared.region = CGRect(x: x, y: y, width: width, height: height)
        DropReceiver.shared.installIfNeeded()
      }
    }

    OnDestroy {
      PasteInterceptor.shared.onImage = nil
      DropReceiver.shared.onHover = nil
      DropReceiver.shared.onImage = nil
      DropReceiver.shared.onFiles = nil
      KeyCommandRouter.shared.onCommand = nil
    }
  }
}

// Writes an image to a cache file and describes it for JS. JPEG stays JPEG and everything else (screenshots, copied
// graphics) goes out as PNG, so the extension and the bytes always agree.
private func describe(_ image: UIImage, shouldPreferPng: Bool) -> [String: Any]? {
  let data: Data?
  let ext: String
  let mime: String
  if shouldPreferPng {
    data = image.pngData()
    ext = "png"
    mime = "image/png"
  } else {
    data = image.jpegData(compressionQuality: pastedJpegQuality)
    ext = "jpg"
    mime = "image/jpeg"
  }
  guard let bytes = data else { return nil }
  let name = "pasted-\(Int(Date().timeIntervalSince1970 * 1000)).\(ext)"
  let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
  do {
    try bytes.write(to: url)
  } catch {
    NSLog("ComposerIntake: writing %@ failed: %@", name, String(describing: error))
    return nil
  }
  return [
    "uri": url.absoluteString,
    "fileName": name,
    "mimeType": mime,
    "width": Int(image.size.width * image.scale),
    "height": Int(image.size.height * image.scale),
    "sizeBytes": bytes.count,
  ]
}

// A plain field cannot hold an image. This has the composer's take one as an attachment and every other field leave it,
// and answers the keyboard's own question about it (addingImages); a paste of text is the system's.
final class PasteInterceptor {
  static let shared = PasteInterceptor()
  var isActive = false
  var onImage: (([String: Any]) -> Void)?
  private(set) var isListingImages = true
  // A context menu that is not the field's own (mac-shell's MacControlView), where the Mac would offer a camera.
  // macOS asks what a field takes only as it builds the menu, so the answer runs out by itself: a menu asked for and
  // never shown has no end to wait for.
  private var otherMenuAskedAt: CFTimeInterval = -.infinity
  var isOtherMenuOpening: Bool { CACurrentMediaTime() - otherMenuAskedAt < otherMenuOpening }
  private var isInstalled = false

  func install() {
    guard !isInstalled else { return }
    isInstalled = true
    #if targetEnvironment(macCatalyst)
      NotificationCenter.default.addObserver(forName: Notification.Name("quock.contextMenu"), object: nil, queue: nil) {
        [weak self] _ in self?.otherMenuAskedAt = CACurrentMediaTime()
      }
    #endif
    swizzleMethod(
      UITextView.self,
      #selector(UITextView.paste(_:)),
      #selector(UITextView.quock_paste(_:))
    )
    swizzleMethod(
      UITextView.self,
      #selector(UITextView.canPerformAction(_:withSender:)),
      #selector(UITextView.quock_canPerformAction(_:withSender:))
    )
    swizzleMethod(
      UITextView.self,
      #selector(getter: UIResponder.keyCommands),
      #selector(getter: UITextView.quock_keyCommands)
    )
    swizzleMethod(
      UITextField.self,
      #selector(UITextField.canPerformAction(_:withSender:)),
      #selector(UITextField.quock_canPerformAction(_:withSender:))
    )
    if #available(iOS 26.0, *) { listImages() }
  }

  // Tried on iOS 26 and 27 only; an earlier system keeps its own answers.
  @available(iOS 26.0, *)
  private func listImages() {
    let configuration = #selector(getter: UIResponder.pasteConfiguration)
    let canPaste = #selector(UIPasteConfigurationSupporting.canPaste(_:))
    let glyph = #selector(getter: UITextView.supportsAdaptiveImageGlyph)
    swizzleMethod(UITextView.self, configuration, #selector(getter: UITextView.quock_pasteConfiguration))
    swizzleMethod(UITextView.self, canPaste, #selector(UITextView.quock_canPaste(_:)))
    swizzleMethod(UITextView.self, glyph, #selector(getter: UITextView.quock_supportsAdaptiveImageGlyph))
    swizzleMethod(UITextField.self, configuration, #selector(getter: UITextField.quock_pasteConfiguration))
    swizzleMethod(UITextField.self, canPaste, #selector(UITextField.quock_canPaste(_:)))
    swizzleMethod(UITextField.self, glyph, #selector(getter: UITextField.quock_supportsAdaptiveImageGlyph))
    swizzleMethod(UITextField.self, #selector(UITextField.paste(_:)), #selector(UITextField.quock_paste(_:)))
    // React Native's view around a field answers for it once its keyboard is down.
    guard let container = NSClassFromString("RCTTextInputComponentView") else { return }
    swizzleMethod(container, configuration, #selector(getter: UIView.quock_containerPasteConfiguration))
    swizzleMethod(container, canPaste, #selector(UIView.quock_containerCanPaste(_:)))
    swizzleMethod(
      container,
      #selector(UIPasteConfigurationSupporting.paste(itemProviders:)),
      #selector(UIView.quock_containerPasteItemProviders(_:))
    )
    swizzleMethod(
      container,
      #selector(UIResponder.canPerformAction(_:withSender:)),
      #selector(UIView.quock_containerCanPerformAction(_:withSender:))
    )
  }

  // Whether a field can take what is dragged onto it is asked of the same list. The image is not on it then: text goes in
  // as the system has it, and a picture passes on to the window's DropReceiver.
  func withoutImages(_ ask: () -> Bool) -> Bool {
    isListingImages = false
    defer { isListingImages = true }
    return ask()
  }

  // Pasted text still goes to the field. An image with no text on the pasteboard is taken here: the composer attaches
  // it, and any other field drops it, where the system would leave an invisible character in the text.
  func takesPaste() -> Bool {
    guard hasOnlyImage() else { return false }
    guard isActive else { return true }
    let isPng = UIPasteboard.general.contains(pasteboardTypes: [UTType.png.identifier])
    send(UIPasteboard.general.image, shouldPreferPng: isPng)
    return true
  }

  // A sticker or a Genmoji from the keyboard: cut out on a clear background, so it stays PNG.
  func take(_ itemProviders: [NSItemProvider]) {
    guard isActive, let provider = itemProviders.first(where: { $0.canLoadObject(ofClass: UIImage.self) }) else { return }
    provider.loadObject(ofClass: UIImage.self) { [weak self] item, _ in
      self?.send(item as? UIImage, shouldPreferPng: true)
    }
  }

  func hasOnlyImage() -> Bool {
    UIPasteboard.general.hasImages && !UIPasteboard.general.hasStrings
  }

  private func send(_ image: UIImage?, shouldPreferPng: Bool) {
    guard let image, let described = describe(image, shouldPreferPng: shouldPreferPng) else {
      NSLog("ComposerIntake: an image from the keyboard or the pasteboard could not be read")
      return
    }
    DispatchQueue.main.async { self.onImage?(described) }
  }
}

// React Native writes a multi-line field's text back after each change, even when only its own marks differ, and leaves a
// bare caret where a selection started: what is typed after Command-A then landed in front of the old text.
final class SelectionKeeper {
  static let shared = SelectionKeeper()
  private var isInstalled = false
  // The selection to give back once the same text has been written over itself.
  fileprivate var kept: NSRange?
  // What the field held at Select All, which React Native selects once more a moment later.
  fileprivate var selectedAllText: String?

  func install() {
    guard !isInstalled, let field = NSClassFromString("RCTUITextView") else { return }
    let caret = NSSelectorFromString("setSelectedTextRange:notifyDelegate:")
    guard field.instancesRespond(to: caret) else { return }
    isInstalled = true
    swizzleMethod(field, #selector(setter: UITextView.attributedText), #selector(UITextView.quock_setAttributedText(_:)))
    swizzleMethod(field, #selector(UITextView.selectAll(_:)), #selector(UITextView.quock_selectAll(_:)))
    swizzleMethod(field, caret, #selector(UITextView.quock_setSelectedTextRange(_:notifyDelegate:)))
  }
}

extension UITextView {
  // After the swap these names call the ORIGINAL implementations.
  @objc func quock_setAttributedText(_ text: NSAttributedString?) {
    let isSameText = text?.string == self.text
    SelectionKeeper.shared.kept = isSameText && selectedRange.length > 0 ? selectedRange : nil
    quock_setAttributedText(text)
  }

  @objc func quock_selectAll(_ sender: Any?) {
    SelectionKeeper.shared.selectedAllText = text
    quock_selectAll(sender)
  }

  @objc func quock_setSelectedTextRange(_ range: UITextRange?, notifyDelegate isNotifying: Bool) {
    let keeper = SelectionKeeper.shared
    if !isNotifying, let before = keeper.selectedAllText {
      keeper.selectedAllText = nil
      // Typing came first: selecting again would mark the new text, and the next key would replace it.
      if before != text { return }
    }
    let kept = keeper.kept
    keeper.kept = nil
    if isNotifying, let kept, let range, range.isEmpty,
      offset(from: beginningOfDocument, to: range.start) == kept.location,
      let start = position(from: beginningOfDocument, offset: kept.location),
      let end = position(from: start, offset: kept.length)
    {
      quock_setSelectedTextRange(textRange(from: start, to: end), notifyDelegate: isNotifying)
      return
    }
    quock_setSelectedTextRange(range, notifyDelegate: isNotifying)
  }
}

private func swizzleMethod(_ cls: AnyClass, _ original: Selector, _ replacement: Selector) {
  guard
    let originalMethod = class_getInstanceMethod(cls, original),
    let replacementMethod = class_getInstanceMethod(cls, replacement)
  else { return }
  // Added first so an inherited implementation is swapped on this class only, never on the superclass for everyone.
  if class_addMethod(
    cls, original, method_getImplementation(replacementMethod), method_getTypeEncoding(replacementMethod))
  {
    class_replaceMethod(
      cls, replacement, method_getImplementation(originalMethod), method_getTypeEncoding(originalMethod))
  } else {
    method_exchangeImplementations(originalMethod, replacementMethod)
  }
}

// Accessibility also asks with no sender, to list Paste among a field's actions (VoiceOver's rotor), and needs the real
// answer. Voice Control and Full Keyboard Access can be told only from iOS 27 on.
private func isAssistiveTechnologyRunning() -> Bool {
  #if compiler(>=6.4)
    if #available(iOS 27.0, *), AccessibilitySettings.isApplicationAccessibilityEnabled { return true }
  #endif
  return UIAccessibility.isVoiceOverRunning || UIAccessibility.isSwitchControlRunning
}

// The keyboard asks with no sender each time it comes up, and any answer from the pasteboard waits for its server on the
// main thread, seconds at worst (a shared Mac clipboard). The edit menu names a sender and still gets a real one.
private func isKeyboardPasteProbe(_ action: Selector, _ sender: Any?) -> Bool {
  action == #selector(UIResponderStandardEditActions.paste(_:)) && sender == nil && !isAssistiveTechnologyRunning()
}

// With no image type here, UIKit finds out whether a field takes one by putting an image on a pasteboard of its own, on
// the main thread, each time the keyboard comes up: seconds frozen when the pasteboard's server is slow.
private func addingImages(to configuration: UIPasteConfiguration?) -> UIPasteConfiguration? {
  guard PasteInterceptor.shared.isListingImages, !PasteInterceptor.shared.isOtherMenuOpening else { return configuration }
  let widened = configuration?.copy() as? UIPasteConfiguration ?? UIPasteConfiguration()
  widened.addAcceptableTypeIdentifiers([UTType.png.identifier])
  return widened
}

extension UIView {
  // After the swap this name calls the ORIGINAL implementation.
  @objc var quock_containerPasteConfiguration: UIPasteConfiguration? {
    addingImages(to: self.quock_containerPasteConfiguration)
  }

  // A view that lists an image has to take one: UIKit stops the app at a tap on a sticker otherwise. The original does
  // only that, so it is never called.
  @objc func quock_containerPasteItemProviders(_ itemProviders: [NSItemProvider]) {
    PasteInterceptor.shared.take(itemProviders)
  }

  // A drag is the field's or the window's.
  @objc func quock_containerCanPaste(_ itemProviders: [NSItemProvider]) -> Bool { false }

  // Asked with no sender, UIKit is looking for who takes a sticker: the composer's. The menu names a sender, and its Paste
  // is the field's to offer.
  @objc func quock_containerCanPerformAction(_ action: Selector, withSender sender: Any?) -> Bool {
    if action == #selector(UIResponderStandardEditActions.paste(_:)) {
      return sender == nil && PasteInterceptor.shared.isActive
    }
    return quock_containerCanPerformAction(action, withSender: sender)
  }
}

// The menu would offer Paste for an image, now that every field lists one.
private func isDeadPaste(_ action: Selector) -> Bool {
  action == #selector(UIResponderStandardEditActions.paste(_:)) && PasteInterceptor.shared.hasOnlyImage()
}

extension UITextField {
  // After the swap these names call the ORIGINAL implementations.
  @objc func quock_paste(_ sender: Any?) {
    if isFirstResponder, PasteInterceptor.shared.takesPaste() { return }
    quock_paste(sender)
  }

  @objc var quock_pasteConfiguration: UIPasteConfiguration? {
    addingImages(to: self.quock_pasteConfiguration)
  }

  @objc func quock_canPaste(_ itemProviders: [NSItemProvider]) -> Bool {
    PasteInterceptor.shared.withoutImages { quock_canPaste(itemProviders) }
  }

  @objc var quock_supportsAdaptiveImageGlyph: Bool { false }

  @objc func quock_canPerformAction(_ action: Selector, withSender sender: Any?) -> Bool {
    if isKeyboardPasteProbe(action, sender) || isDeadPaste(action) { return false }
    return quock_canPerformAction(action, withSender: sender)
  }
}

extension UITextView {
  // After the swap these names call the ORIGINAL implementations.
  @objc var quock_pasteConfiguration: UIPasteConfiguration? {
    isEditable ? addingImages(to: self.quock_pasteConfiguration) : self.quock_pasteConfiguration
  }

  @objc func quock_canPaste(_ itemProviders: [NSItemProvider]) -> Bool {
    PasteInterceptor.shared.withoutImages { quock_canPaste(itemProviders) }
  }

  // Plain text: a Genmoji inside it would be an invisible character.
  @objc var quock_supportsAdaptiveImageGlyph: Bool { false }

  @objc func quock_paste(_ sender: Any?) {
    if isFirstResponder, PasteInterceptor.shared.takesPaste() { return }
    quock_paste(sender)
  }

  // Return sends from the composer, so Shift-Return on a hardware keyboard is how a line break gets in. It is offered
  // only while the composer's field is the one being typed in.
  @objc var quock_keyCommands: [UIKeyCommand]? {
    let inherited = self.quock_keyCommands
    guard isFirstResponder, PasteInterceptor.shared.isActive else { return inherited }
    let action = #selector(UITextView.quock_insertLineBreak(_:))
    #if targetEnvironment(macCatalyst)
      let modifiers: [UIKeyModifierFlags] = [.shift, .alternate]
    #else
      let modifiers: [UIKeyModifierFlags] = [.shift]
    #endif
    let lineBreaks = modifiers.map {
      UIKeyCommand(title: "New Line", action: action, input: "\r", modifierFlags: $0)
    }
    for lineBreak in lineBreaks { lineBreak.wantsPriorityOverSystemBehavior = true }
    return (inherited ?? []) + lineBreaks
  }

  // React Native turns a typed "\n" into a submit; the flag it keeps for pasted text lets this one through as text.
  @objc func quock_insertLineBreak(_ sender: Any?) {
    if responds(to: NSSelectorFromString("textWasPasted")) {
      setValue(true, forKey: "textWasPasted")
    }
    insertText("\n")
  }

  @objc func quock_canPerformAction(_ action: Selector, withSender sender: Any?) -> Bool {
    if isKeyboardPasteProbe(action, sender) { return false }
    if action == #selector(UITextView.paste(_:)), isFirstResponder, isEditable,
      PasteInterceptor.shared.isActive, UIPasteboard.general.hasImages
    {
      return true
    }
    if isDeadPaste(action) { return false }
    return quock_canPerformAction(action, withSender: sender)
  }
}

// The shortcuts any screen answers, listed in the ⌘ overlay. They sit on the window, the end of every responder chain,
// so they work whether or not a field is being typed in; JS decides what each one does on the screen that is showing.
final class KeyCommandRouter {
  static let shared = KeyCommandRouter()
  var onCommand: ((String) -> Void)?
  private var isInstalled = false

  lazy var commands: [UIKeyCommand] = {
    let stop = #selector(UIWindow.quock_stopReply(_:))
    #if targetEnvironment(macCatalyst)
    // The menu bar owns the other three; a menu cannot give Stop a second key.
    let list = [
      UIKeyCommand(title: "Stop the Reply", action: stop, input: UIKeyCommand.inputEscape, modifierFlags: [])
    ]
    #else
    let list = [
      UIKeyCommand(title: "New Chat", action: #selector(UIWindow.quock_newChat(_:)), input: "n", modifierFlags: .command),
      UIKeyCommand(
        title: "Search Chats", action: #selector(UIWindow.quock_searchChats(_:)), input: "f", modifierFlags: .command),
      UIKeyCommand(title: "Stop the Reply", action: stop, input: UIKeyCommand.inputEscape, modifierFlags: []),
      UIKeyCommand(title: "Stop the Reply", action: stop, input: ".", modifierFlags: .command),
    ]
    #endif
    // Ahead of the text view's own handling, which would otherwise take Esc and ⌘. while the composer is focused.
    for command in list { command.wantsPriorityOverSystemBehavior = true }
    return list
  }()

  func install() {
    guard !isInstalled else { return }
    isInstalled = true
    swizzleMethod(
      UIWindow.self,
      #selector(getter: UIResponder.keyCommands),
      #selector(getter: UIWindow.quock_windowKeyCommands)
    )
  }

  func send(_ command: String) {
    onCommand?(command)
  }
}

extension UIWindow {
  // After the swap this name calls the ORIGINAL implementation.
  @objc var quock_windowKeyCommands: [UIKeyCommand]? {
    (self.quock_windowKeyCommands ?? []) + KeyCommandRouter.shared.commands
  }

  @objc func quock_newChat(_ sender: Any?) {
    KeyCommandRouter.shared.send("newChat")
  }

  @objc func quock_searchChats(_ sender: Any?) {
    KeyCommandRouter.shared.send("searchChats")
  }

  @objc func quock_stopReply(_ sender: Any?) {
    KeyCommandRouter.shared.send("stopReply")
  }
}

// One drop interaction on the window's root view; it accepts images only, and reports "over" while the finger is inside
// the composer's rectangle, so the card can draw its outline.
final class DropReceiver: NSObject, UIDropInteractionDelegate {
  static let shared = DropReceiver()
  var region: CGRect = .null
  var onHover: ((Bool) -> Void)?
  var onImage: (([String: Any]) -> Void)?
  var onFiles: (([[String: Any]]) -> Void)?
  // A Mac closes its window and opens another; everywhere else the first one stays.
  private weak var host: UIWindow?
  private var isOver = false

  func installIfNeeded() {
    #if targetEnvironment(macCatalyst)
      followMainWindow()
      // A closed window can outlive its scene, and no file is ever dropped on it.
      guard host?.windowScene == nil, let window = Self.mainWindow else { return }
    #else
      guard host == nil else { return }
      guard
        let window = UIApplication.shared.connectedScenes
          .compactMap({ ($0 as? UIWindowScene)?.windows.first(where: \.isKeyWindow) }).first
      else { return }
    #endif
    host = window
    window.addInteraction(UIDropInteraction(delegate: self))
  }

  #if targetEnvironment(macCatalyst)
    // `MacSideWindow.mark` in modules/mac-shell: the Models and Settings windows carry it, and their scenes have no name.
    private static let sideWindowMark = "surface"
    private var isFollowing = false

    private static var mainWindow: UIWindow? {
      let scene = UIApplication.shared.connectedScenes.first { $0.session.userInfo?[sideWindowMark] == nil }
      return (scene?.delegate as? UIWindowSceneDelegate)?.window ?? nil
    }

    // The page of a closed window moves into the next one as it was, so nothing in it asks for a drop target again.
    private func followMainWindow() {
      guard !isFollowing else { return }
      isFollowing = true
      NotificationCenter.default.addObserver(forName: UIWindow.didBecomeKeyNotification, object: nil, queue: .main) {
        [weak self] _ in self?.installIfNeeded()
      }
    }
  #endif

  private func inside(_ session: UIDropSession, in view: UIView?) -> Bool {
    guard let view = view else { return false }
    return region.contains(session.location(in: view))
  }

  private func setOver(_ value: Bool) {
    guard value != isOver else { return }
    isOver = value
    onHover?(value)
  }

  func dropInteraction(_ interaction: UIDropInteraction, canHandle session: UIDropSession) -> Bool {
    #if targetEnvironment(macCatalyst)
      return session.hasItemsConforming(toTypeIdentifiers: [UTType.data.identifier])
    #else
      return session.canLoadObjects(ofClass: UIImage.self)
    #endif
  }

  func dropInteraction(_ interaction: UIDropInteraction, sessionDidUpdate session: UIDropSession) -> UIDropProposal {
    let over = inside(session, in: interaction.view)
    setOver(over)
    return UIDropProposal(operation: over ? .copy : .cancel)
  }

  func dropInteraction(_ interaction: UIDropInteraction, sessionDidExit session: UIDropSession) {
    setOver(false)
  }

  func dropInteraction(_ interaction: UIDropInteraction, sessionDidEnd session: UIDropSession) {
    setOver(false)
  }

  func dropInteraction(_ interaction: UIDropInteraction, performDrop session: UIDropSession) {
    setOver(false)
    #if targetEnvironment(macCatalyst)
      receiveFiles(session.items.map(\.itemProvider))
      return
    #endif
    session.loadObjects(ofClass: UIImage.self) { [weak self] items in
      guard let image = items.first as? UIImage, let described = describe(image, shouldPreferPng: false) else { return }
      DispatchQueue.main.async { self?.onImage?(described) }
    }
  }

  // Files from the Finder or another app, in the order they were dropped, each copied where the app may read it.
  private func receiveFiles(_ providers: [NSItemProvider]) {
    let group = DispatchGroup()
    var files: [Int: [String: Any]] = [:]
    for (index, provider) in providers.enumerated() {
      let take = { [weak self] (url: URL?, type: UTType?, error: Error?) in
        let file = url.flatMap { self?.keep($0, type: type) }
        if file == nil { NSLog("ComposerIntake: a dropped file did not load: %@", String(describing: error)) }
        DispatchQueue.main.async {
          files[index] = file
          group.leave()
        }
      }
      // An address is data too, but what it loads is the path of the file, not the file.
      let identifier = provider.registeredTypeIdentifiers.first { name in
        guard let type = UTType(name) else { return false }
        return type.conforms(to: .data) && !type.conforms(to: .url)
      }
      if let identifier {
        group.enter()
        provider.loadFileRepresentation(forTypeIdentifier: identifier) { url, error in take(url, UTType(identifier), error) }
      } else if provider.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier) {
        // A README, a Makefile, a folder: the Finder knows no type for them and gives only where they are.
        group.enter()
        _ = provider.loadObject(ofClass: URL.self) { url, error in take(url, nil, error) }
      }
    }
    group.notify(queue: .main) { [weak self] in
      let received = files.sorted { $0.key < $1.key }.map(\.value)
      if !received.isEmpty { self?.onFiles?(received) }
    }
  }

  // The system deletes the original as soon as its callback returns.
  private func keep(_ url: URL, type: UTType?) -> [String: Any]? {
    let isScoped = url.startAccessingSecurityScopedResource()
    defer { if isScoped { url.stopAccessingSecurityScopedResource() } }
    // Never copied, whatever its size: it only comes back to be refused by name.
    if url.hasDirectoryPath {
      return ["uri": url.absoluteString, "name": url.lastPathComponent, "size": 0, "mimeType": "inode/directory"]
    }
    // In the file picker's own folder and named as it names them, so that what clears its copies clears these.
    let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let folder = cache.appendingPathComponent("DocumentPicker")
    let name = UUID().uuidString
    let copy = folder.appendingPathComponent(url.pathExtension.isEmpty ? name : "\(name).\(url.pathExtension)")
    do {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      try FileManager.default.copyItem(at: url, to: copy)
      let size = try copy.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
      let found = UTType(filenameExtension: copy.pathExtension) ?? type
      return [
        "uri": copy.absoluteString, "name": url.lastPathComponent, "size": size,
        "mimeType": found?.preferredMIMEType ?? "application/octet-stream",
      ]
    } catch {
      NSLog("ComposerIntake: copying a dropped file failed: %@", String(describing: error))
      return nil
    }
  }
}
