// Host test harness: loads a GGUF, runs a short multi-turn chat and prints reuse stats. Not part of the app build.
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <string>

#include "engine.h"

// A chat that outgrows a small context, a continued half answer, one message too long on its own, and an old cut that
// must not be reused. Returns how many prompts came out shorter than they had to.
static int runPastContext(quock::Engine &engine, int think) {
  std::vector<quock::Turn> history = {{"system", "The user's name is Ada. Answer in one short sentence."}};
  int failures = 0;
  auto ask = [&](const char *label, int keptTurns, int maxTokens, int minPrompt = 0) {
    std::string answer;
    auto stats = engine.generate(history, think, keptTurns, maxTokens, false,
                                 [&](quock::EventKind kind, const std::string &text) {
      if (kind == quock::EventKind::Content) answer += text;
      return true;
    });
    printf("%s: turns=%zu dropped=%d prompt=%d prefilled=%d gen=%d stop=%s | %.110s\n", label, history.size(),
           stats.droppedTurns, stats.promptTokens, stats.prefilledTokens, stats.generatedTokens,
           stats.stopReason.c_str(), answer.c_str());
    history.push_back({"assistant", answer});
    if (stats.promptTokens >= minPrompt) return;
    printf("FAIL: context lost, expected a prompt of %d tokens or more\n", minPrompt);
    failures++;
  };
  std::string filler;
  for (int i = 0; i < 4; i++) filler += "The cat sleeps on the sofa while it rains outside and the wind moves the leaves. ";
  for (int i = 1; i <= 14; i++) {
    history.push_back({"user", filler + "What is " + std::to_string(i) + " plus 1?"});
    ask("chat", 1, 60);
  }
  history.push_back({"user", "What is my name?"});
  ask("system text", 1, 60);
  std::string book;
  for (int i = 0; i < 40; i++) book += filler;
  std::vector<quock::Turn> beforeBook = history;
  history.push_back({"user", book});
  ask("too long, then edited", 1, 60);
  history = beforeBook;
  history.push_back({"user", "Say hi"});
  ask("short edit keeps the cut", 1, 60, 600);
  history = beforeBook;
  history.push_back({"user", "Write a very long story about a lighthouse keeper called Bruno, in many paragraphs."});
  ask("long reply", 1, 100000);
  history.back().content.resize(history.back().content.size() / 4);
  history.push_back({"user", "Continue exactly where you stopped, do not repeat anything."});
  ask("continue", 3, 60);
  history.push_back({"user", book});
  ask("too long", 1, 60);
  history.push_back({"user", "Say hi"});
  ask("after it", 1, 60);

  // Written for a context of 1024: about 95 tokens an exchange, and a cut that lands on the "ok" at turn 20.
  auto shortTurnAfter = [&](const std::string &animal) {
    history = {{"system", "Answer in one short sentence."}};
    for (int i = 0; i < 10; i++) {
      history.push_back({"user", animal + filler + "What is " + std::to_string(i) + " plus 1?"});
      history.push_back({"assistant", "It is " + std::to_string(i + 1) + "."});
    }
    history.push_back({"user", "ok"});
  };
  auto cutAtOk = [&] {
    shortTurnAfter("Cats. ");
    std::string answer;
    for (int i = 0; i < 6; i++) answer += filler;
    history.push_back({"assistant", answer});
    history.push_back({"user", "Say hi"});
    ask("cut at ok", 1, 300);
  };
  cutAtOk();
  shortTurnAfter("Cats. ");
  ask("retry at the cut", 1, 300, 300);
  // Here the big exchange before "ok" leaves "ok" alone, a cut so small that only the turns before it tell chats apart.
  shortTurnAfter("Cats. ");
  for (int i = 0; i < 6; i++) history[history.size() - 2].content += filler;
  ask("cut at ok alone", 1, 300);
  shortTurnAfter("Dogs. ");
  history.push_back({"assistant", "Fine."});
  history.push_back({"user", "Thanks"});
  history.push_back({"assistant", "Sure."});
  history.push_back({"user", "Say hi"});
  ask("another chat, same ok", 1, 300, 300);
  return failures;
}

// The same two messages with and without a title asked for in between: the second must reuse as much either way.
static int runAside(quock::Engine &engine, int think) {
  auto secondMessage = [&](const std::string &topic, bool hasTitle) {
    auto ask = [&](const std::vector<quock::Turn> &turns, bool isAside) {
      return engine.generate(turns, think, 1, 20, isAside, [](quock::EventKind, const std::string &) { return true; });
    };
    std::vector<quock::Turn> chat = {{"user", topic + " are animals. Say hi"}};
    ask(chat, false);
    if (hasTitle) ask({{"user", "Write a title for a chat about " + topic}}, true);
    chat.push_back({"assistant", "Hi."});
    chat.push_back({"user", "Say bye"});
    return ask(chat, false).reusedTokens;
  };
  int alone = secondMessage("Cats", false);
  int besideTitle = secondMessage("Dogs", true);
  printf("reused by the second message: %d, after a title: %d\n", alone, besideTitle);
  if (alone > 0 && besideTitle >= alone) return 0;
  printf("FAIL: the title took the place of the chat's prompt\n");
  return 1;
}

int main(int argc, char **argv) {
  if (argc < 2) {
    fprintf(stderr, "usage: engine_cli model.gguf [think 0|1] [threads] [context tokens: runs a chat past it]\n");
    return 2;
  }
  int think = argc > 2 ? atoi(argv[2]) : -1;
  quock::Engine::Options options;
  if (argc > 3) options.threads = atoi(argv[3]);
  if (argc > 4) options.contextTokens = atoi(argv[4]);
  std::string error;
  auto engine = quock::Engine::load(argv[1], options, error);
  if (!engine) {
    fprintf(stderr, "load failed: %s\n", error.c_str());
    return 1;
  }
  printf("loaded %.1f MB in %.2fs, thinking=%d\n", engine->modelBytes() / 1048576.0, 0.0, engine->supportsThinking());
  if (argc > 4) {
    return runPastContext(*engine, think) == 0 ? 0 : 1;
  }
  std::vector<quock::Turn> history;
  const char *questions[] = {"Can you recommend a science fiction book?", "Why that one?", "Summarize in one sentence."};
  for (const char *question : questions) {
    history.push_back({"user", question});
    std::string answer, reasoning;
    auto stats = engine->generate(history, think, 1, 160, false, [&](quock::EventKind kind, const std::string &text) {
      (kind == quock::EventKind::Content ? answer : reasoning) += text;
      return true;
    });
    history.push_back({"assistant", answer});
    printf("--- Q: %s\n[thinking %zu chars] %s\nprompt=%d prefilled=%d reused=%d gen=%d ttft=%.2fs tok/s=%.1f stop=%s\n",
           question, reasoning.size(), answer.c_str(), stats.promptTokens, stats.prefilledTokens, stats.reusedTokens,
           stats.generatedTokens, stats.firstTokenSeconds,
           stats.generateSeconds > 0 ? stats.generatedTokens / stats.generateSeconds : 0.0, stats.stopReason.c_str());
  }
  return runAside(*engine, think);
}
