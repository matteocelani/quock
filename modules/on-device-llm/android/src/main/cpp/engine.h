#pragma once

#include <atomic>
#include <cstdint>
#include <functional>
#include <memory>
#include <string>
#include <vector>

struct llama_model;
struct llama_context;
struct llama_sampler;

namespace quock {

struct Turn {
  std::string role;
  std::string content;
};

enum class EventKind { Content, Thinking };

struct Stats {
  int promptTokens = 0;
  int generatedTokens = 0;
  int prefilledTokens = 0;
  int reusedTokens = 0;
  int droppedTurns = 0;
  double loadSeconds = 0;
  double promptSeconds = 0;
  double generateSeconds = 0;
  double firstTokenSeconds = 0;
  // "complete", "length", "cancelled", "contextFull", or "failed" when the prompt could not be run at all.
  std::string stopReason = "complete";
};

// One loaded GGUF model with its context. Calls are serialised by the caller; `cancel` is the only thing meant to be
// touched from another thread.
class Engine {
 public:
  struct Options {
    int contextTokens = 4096;
    int threads = 4;
    bool useMmap = true;
  };

  static std::unique_ptr<Engine> load(const std::string &path, const Options &options, std::string &error);
  ~Engine();

  // Streams text through `onEvent`; returning false from it stops the reply. `think` empty = the model's default.
  // The oldest turns make way when the chat outgrows the context, never a system one or the last `keptTurns`.
  Stats generate(const std::vector<Turn> &turns, int think, int keptTurns, int maxTokens,
                 bool isAside,  // Beside the chat, like its title: the chat's cached prompt stays ready.
                 const std::function<bool(EventKind, const std::string &)> &onEvent);

  void cancel() { cancelled_.store(true); }
  // Forgets a stop meant for the reply before. The caller's to time: inside `generate` it would also lose one that
  // arrives just ahead of it.
  void clearCancel() { cancelled_.store(false); }
  uint64_t modelBytes() const;
  bool supportsThinking() const { return supportsThinking_; }

 private:
  Engine() = default;

  struct Snapshot {
    std::vector<int32_t> tokens;
    std::vector<uint8_t> state;
  };

  int decodeBatch(const int32_t *tokens, size_t count, int sequence);
  bool decode(const std::vector<int32_t> &tokens, size_t from, size_t to, int sequence);
  void makeRoomFor(size_t asideTokens);
  void restoreTo(const std::vector<int32_t> &prompt, int &reused);
  void snapshotPrompt(const std::vector<int32_t> &prompt);

  llama_model *model_ = nullptr;
  llama_context *ctx_ = nullptr;
  struct Templates;
  std::unique_ptr<Templates> templates_;
  std::vector<int32_t> cached_;
  Snapshot snapshot_;
  // Where the last long chat was cut: its next message starts at the same turn, so the cached prompt still matches.
  size_t cutTurns_ = 0;
  size_t cutTokens_ = 0;
  size_t cutHead_ = 0;
  std::atomic<bool> cancelled_{false};
  bool supportsThinking_ = false;
  int batchSize_ = 512;
  int contextTokens_ = 0;
  bool canTrim_ = true;
  double loadSeconds_ = 0;
};

}  // namespace quock
