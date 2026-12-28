import Foundation

// Some Ollama MLX builds ship no chat template (Ollama renders in Go), so the tokenizer falls back to plain text;
// these Jinja templates follow each family's format and are written into tokenizer_config.json at install.
enum ChatTemplates {
  // Gemma 4: turns are `<|turn>role … <turn|>`, the assistant role is `model`, and `<|think|>` in the system turn
  // turns reasoning on (it then arrives in a `<|channel>thought … <channel|>` block).
  static let gemma4 = """
    {{ bos_token }}{%- set has_system = messages and messages[0]['role'] == 'system' -%}
    {%- if has_system or enable_thinking -%}<|turn>system
    {% if enable_thinking %}<|think|>{% endif %}{% if has_system %}{{ messages[0]['content'] }}{% endif %}<turn|>
    {% endif -%}
    {%- for message in messages -%}{%- if message['role'] != 'system' -%}<|turn>{{ 'model' if message['role'] == 'assistant' else message['role'] }}
    {{ message['content'] }}<turn|>
    {% endif -%}{%- endfor -%}
    {%- if add_generation_prompt -%}<|turn>model
    {% endif -%}
    """

  // LFM3: ChatML. A past reply carries an empty reasoning block, as in the maker's own template, and the new turn opens
  // the block, or closes it at once when reasoning is off.
  static let lfm3 = """
    {{ bos_token }}{%- for message in messages -%}
    {%- if message['role'] != 'system' or message['content'] -%}
    {{ '<|im_start|>' + message['role'] + '\\n' }}
    {%- if message['role'] == 'assistant' -%}{{ '<think></think>' }}{%- endif -%}
    {{ message['content'] + '<|im_end|>\\n' }}
    {%- endif -%}{%- endfor -%}
    {%- if add_generation_prompt -%}
    {{ '<|im_start|>assistant\\n<think>' }}
    {%- if enable_thinking is defined and not enable_thinking -%}{{ '</think>' }}{%- endif -%}
    {%- endif -%}
    """

  static func template(forModelType modelType: String?) -> String? {
    switch modelType {
    case "lfm3": lfm3
    case "gemma4", "gemma4_text", "gemma4_unified": gemma4
    default: nil
    }
  }

  // Whether the tokenizer can lay out a chat with what this build ships or what `installIfMissing` adds: without a
  // template the messages reach the model as plain text, and it rambles.
  static func isCovered(tokenizerConfig: [String: Any], modelType: String?) -> Bool {
    hasTemplate(tokenizerConfig) || template(forModelType: modelType) != nil
  }

  private static func hasTemplate(_ tokenizerConfig: [String: Any]) -> Bool {
    switch tokenizerConfig["chat_template"] {
    case let text as String: !text.isEmpty
    // Several named templates, as Hugging Face allows.
    case let named as [[String: Any]]: !named.isEmpty
    default: false
    }
  }

  // Adds the family's template when the build has none; a template the build ships always wins.
  static func installIfMissing(in directory: URL) throws {
    let tokenizerConfigURL = directory.appending(path: "tokenizer_config.json")
    guard
      var tokenizerConfig = try JSONSerialization.jsonObject(with: Data(contentsOf: tokenizerConfigURL)) as? [String: Any],
      !hasTemplate(tokenizerConfig),
      // As in ModelFamily: a number read as infinite could not be written back below.
      JSONSerialization.isValidJSONObject(tokenizerConfig),
      let config = try JSONSerialization.jsonObject(with: Data(contentsOf: directory.appending(path: "config.json")))
        as? [String: Any],
      let template = template(forModelType: config["model_type"] as? String)
    else { return }
    tokenizerConfig["chat_template"] = template
    try JSONSerialization.data(withJSONObject: tokenizerConfig, options: [.prettyPrinted, .sortedKeys])
      .write(to: tokenizerConfigURL, options: .atomic)
  }
}
