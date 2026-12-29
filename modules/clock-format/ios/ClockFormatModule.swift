import ExpoModulesCore

// Hermes formats a time by the language alone: the 24-hour switch in the iPhone's settings is known only here.
public class ClockFormatModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ClockFormat")

    // "j" asks for the reader's own hours, and the pattern has an "a" (AM/PM) only when they are twelve.
    Function("is24Hour") { () -> Bool in
      let pattern = DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: .current)
      return pattern?.contains("a") == false
    }
  }
}
