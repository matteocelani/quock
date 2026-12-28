import Foundation

// The architectures the app builds. A model's constructor ends the process on a configuration it does not expect, which
// no error scope catches, and config.json comes from the network: so only families whose constructor was read are here.
enum ModelFamily {
  private enum Family { case qwen35, gemma4, lfm3, nemotronH }
  // Read in mlx-swift-lm 3.33.0; read Qwen35.swift, Gemma4.swift, Gemma4Text.swift, LFM3.swift (both)
  // and NemotronH.swift again when it moves.
  private static let families: [String: Family] = [
    "qwen3_5": .qwen35, "qwen3_5_text": .qwen35, "gemma4": .gemma4, "gemma4_unified": .gemma4,
    "lfm3": .lfm3, "nemotron_h": .nemotronH,
  ]

  private struct Problem: Error { let field: String }

  private static let layers = 1 ... 256
  private static let heads = 1 ... 1024
  private static let width = 1 ... 1 << 16
  private static let hiddenWidth = 1 ... 1 << 20
  private static let vocabulary = 1 ... 1 << 24
  private static let positions = 1 ... Int(Int32.max)

  // What rules this configuration out, or nil when building the model from it is safe.
  static func problem(in config: [String: Any]) -> String? {
    guard let modelType = config["model_type"] as? String, let family = families[modelType] else {
      return "its architecture is not supported yet"
    }
    do {
      // Foundation reads -1e400 as minus infinity and raises an exception Swift cannot catch when it writes that back.
      guard JSONSerialization.isValidJSONObject(config) else { throw Problem(field: "config.json") }
      switch family {
      case .qwen35: try checkQwen35(modelType == "qwen3_5_text" ? config : textConfig(of: config))
      case .gemma4: try checkGemma4(textConfig(of: config), wrapper: config)
      case .lfm3: try checkLFM3(config)
      case .nemotronH: try checkNemotronH(config)
      }
      return nil
    } catch {
      return "its configuration is not valid (\((error as? Problem)?.field ?? "config.json"))"
    }
  }

  // Defaults are the package's own: a missing value is checked as the one the constructor will use.
  private static func checkQwen35(_ config: [String: Any]) throws {
    let hiddenSize = try integer("hidden_size", in: config, or: 4096, width)
    _ = try integer("num_hidden_layers", in: config, or: 32, layers)
    _ = try integer("intermediate_size", in: config, or: 14336, hiddenWidth)
    _ = try integer("vocab_size", in: config, or: 151_936, vocabulary)
    _ = try integer("max_position_embeddings", in: config, or: 131_072, positions)
    let attentionHeads = try integer("num_attention_heads", in: config, or: 32, heads)
    let kvHeads = try integer("num_key_value_heads", in: config, or: 8, heads)
    guard attentionHeads % kvHeads == 0 else { throw Problem(field: "num_key_value_heads") }
    _ = try integer("head_dim", in: config, or: hiddenSize / attentionHeads, width)
    let valueHeads = try integer("linear_num_value_heads", in: config, or: 64, heads)
    let keyHeads = try integer("linear_num_key_heads", in: config, or: 16, heads)
    guard valueHeads % keyHeads == 0 else { throw Problem(field: "linear_num_value_heads") }
    _ = try integer("linear_key_head_dim", in: config, or: 192, width)
    _ = try integer("linear_value_head_dim", in: config, or: 128, width)
    _ = try integer("linear_conv_kernel_dim", in: config, or: 4, 2 ... 64)
    _ = try integer("full_attention_interval", in: config, or: 4, layers)
    // The mixture-of-experts block is another constructor, not read.
    _ = try integer("num_experts", in: config, or: 0, 0 ... 0)
    for rope in [config, config["rope_parameters"], config["rope_scaling"]].compactMap({ $0 as? [String: Any] }) {
      try checkFraction("partial_rotary_factor", in: rope)
      for key in ["type", "rope_type"] {
        if let type = rope[key] as? String, type != "default" { throw Problem(field: key) }
      }
    }
  }

  private static func checkGemma4(_ config: [String: Any], wrapper: [String: Any]) throws {
    _ = try integer("vocab_size", in: wrapper, or: 262_144, vocabulary)
    _ = try integer("vocab_size", in: config, or: 262_144, vocabulary)
    _ = try integer("vocab_size_per_layer_input", in: config, or: 262_144, vocabulary)
    _ = try integer("hidden_size", in: config, or: 1536, width)
    _ = try integer("hidden_size_per_layer_input", in: config, or: 256, 0 ... width.upperBound)
    _ = try integer("intermediate_size", in: config, or: 6144, hiddenWidth)
    _ = try integer("max_position_embeddings", in: config, or: 131_072, positions)
    _ = try integer("sliding_window", in: config, or: 512, positions)
    _ = try integer("head_dim", in: config, or: 256, width)
    _ = try integer("global_head_dim", in: config, or: 512, width)
    let attentionHeads = try integer("num_attention_heads", in: config, or: 8, heads)
    for key in ["num_key_value_heads", "num_global_key_value_heads"] {
      guard attentionHeads % (try integer(key, in: config, or: 1, heads)) == 0 else { throw Problem(field: key) }
    }
    if config["enable_moe_block"] as? Bool == true { throw Problem(field: "enable_moe_block") }
    // The constructor compares it, as a Float, with the constant its compiled graph was written for.
    if let eps = value("rms_norm_eps", in: config), (eps as? NSNumber)?.floatValue != 1e-6 {
      throw Problem(field: "rms_norm_eps")
    }
    if let ropes = value("rope_parameters", in: config) as? [String: Any] {
      for rope in ropes.values.compactMap({ $0 as? [String: Any] }) {
        try checkFraction("partial_rotary_factor", in: rope)
      }
    }

    let count = try integer("num_hidden_layers", in: config, or: 35, layers)
    let shared = try integer("num_kv_shared_layers", in: config, or: 20, 0 ... count - 1)
    let period = try integer("sliding_window_pattern", in: config, or: 5, layers)
    var types = (0 ..< count).map { $0 % period == period - 1 ? "full_attention" : "sliding_attention" }
    if let listed = value("layer_types", in: config) {
      guard let listed = listed as? [String], listed.count == count,
        Set(listed).isSubset(of: ["full_attention", "sliding_attention"])
      else { throw Problem(field: "layer_types") }
      types = listed
    }
    // A shared layer reuses the keys of an earlier layer of its own type; without one, the first reply would trap.
    guard shared == 0 || Set(types.suffix(shared)).isSubset(of: types.dropLast(shared)) else {
      throw Problem(field: "num_kv_shared_layers")
    }
  }

  // Its decoder refuses most of what is wrong by itself: these are the sizes it lets through.
  private static func checkLFM3(_ config: [String: Any]) throws {
    _ = try integer("vocab_size", in: config, or: 128_000, vocabulary)
    _ = try integer("hidden_size", in: config, or: 0, width)
    _ = try integer("num_hidden_layers", in: config, or: 0, layers)
    _ = try integer("intermediate_size", in: config, or: 0, hiddenWidth)
    _ = try integer("num_attention_heads", in: config, or: 0, heads)
    _ = try integer("num_key_value_heads", in: config, or: 0, heads)
    _ = try integer("head_dim", in: config, or: 128, width)
    _ = try integer("conv_L_cache", in: config, or: 7, 2 ... 64)
    _ = try integer("sliding_window", in: config, or: 256, positions)
  }

  private static func checkNemotronH(_ config: [String: Any]) throws {
    _ = try integer("vocab_size", in: config, or: 0, vocabulary)
    let hiddenSize = try integer("hidden_size", in: config, or: 0, width)
    _ = try integer("intermediate_size", in: config, or: 0, hiddenWidth)
    let attentionHeads = try integer("num_attention_heads", in: config, or: 0, heads)
    guard attentionHeads % (try integer("num_key_value_heads", in: config, or: 0, heads)) == 0 else {
      throw Problem(field: "num_key_value_heads")
    }
    _ = try integer("head_dim", in: config, or: hiddenSize / attentionHeads, width)
    let mambaHeads = try integer("mamba_num_heads", in: config, or: 0, heads)
    guard mambaHeads % (try integer("n_groups", in: config, or: 0, heads)) == 0 else { throw Problem(field: "n_groups") }
    _ = try integer("mamba_head_dim", in: config, or: 0, width)
    // The library's Metal kernel works on 32 states at a time and leaves the rest of an odd size unwritten.
    guard (try integer("ssm_state_size", in: config, or: 0, width)) % 32 == 0 else { throw Problem(field: "ssm_state_size") }
    _ = try integer("conv_kernel", in: config, or: 0, 2 ... 64)
    // One letter a layer: Mamba, dense and attention. Any other ends the process, and "E" is a mixture of experts.
    let count = try integer("num_hidden_layers", in: config, or: 0, layers)
    guard let pattern = config["hybrid_override_pattern"] as? String, pattern.count == count,
      Set(pattern).isSubset(of: ["M", "-", "*"])
    else { throw Problem(field: "hybrid_override_pattern") }
    // Layer lists of another shape, and limits the library reads without looking at how many there are.
    for key in ["block_configs", "time_step_limit_min", "time_step_limit_max"] where value(key, in: config) != nil {
      throw Problem(field: key)
    }
  }

  private static func textConfig(of config: [String: Any]) throws -> [String: Any] {
    guard let nested = value("text_config", in: config) else { return config }
    guard let nested = nested as? [String: Any] else { throw Problem(field: "text_config") }
    return nested
  }

  // JSON's null counts as missing, as it does for the decoder.
  private static func value(_ key: String, in config: [String: Any]) -> Any? {
    config[key].flatMap { $0 is NSNull ? nil : $0 }
  }

  private static func integer(
    _ key: String, in config: [String: Any], or missing: Int, _ range: ClosedRange<Int>
  ) throws -> Int {
    let found = value(key, in: config)
    guard let number = found == nil ? missing : found as? Int, range.contains(number) else { throw Problem(field: key) }
    return number
  }

  private static func checkFraction(_ key: String, in config: [String: Any]) throws {
    guard let found = value(key, in: config) else { return }
    guard let number = found as? Double, (0 ... 1).contains(number) else { throw Problem(field: key) }
  }
}
