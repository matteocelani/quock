import { pretendMac } from "@/lib/device/testMac";
import {
  isCloudSpelledName,
  isLocalModelName,
  isOllamaLocalModelName,
  pastedModelName,
  withTag,
} from "@/lib/ollama/modelNames";
import { engineOf } from "@/lib/onDevice/localEngines";
import { APPLE_INTELLIGENCE_MODEL } from "@/lib/onDevice/appleIntelligence";

describe("where a model runs, from its name", () => {
  let restore: (() => void) | null = null;
  afterEach(() => restore?.());

  it.each(["gemma4:cloud", "gpt-oss:120b-cloud", "gpt-oss:120b:cloud", "Kimi-K3:CLOUD"])(
    "reads %s as a cloud model",
    (name) => expect(isCloudSpelledName(name)).toBe(true),
  );

  it.each(["gemma4", "foo-cloud", "cloud", "me/cloud:latest", "gemma4:cloudy", "x:cloud-7b"])(
    "reads %s as a local model",
    (name) => expect(isCloudSpelledName(name)).toBe(false),
  );

  it("keeps the phone's own rule off the Mac", () => {
    expect(isLocalModelName("glm-5.4")).toBe(false);
    expect(isLocalModelName("qwen3.5:4b-mlx")).toBe(true);
    expect(isOllamaLocalModelName("qwen3.5:4b-mlx")).toBe(false);
  });

  it("calls every name that is not a cloud one local on the Mac, and never runs it itself", () => {
    restore = pretendMac();
    expect(isLocalModelName("glm-5.4")).toBe(true);
    expect(isLocalModelName("glm-5.4:cloud")).toBe(false);
    expect(isLocalModelName(APPLE_INTELLIGENCE_MODEL)).toBe(true);
    expect(isOllamaLocalModelName(APPLE_INTELLIGENCE_MODEL)).toBe(false);
    expect(engineOf("qwen3.5:4b-mlx")).toBeNull();
    expect(engineOf(APPLE_INTELLIGENCE_MODEL)).not.toBeNull();
  });

  it("writes out the tag Ollama adds", () => {
    expect(withTag("gemma4")).toBe("gemma4:latest");
    expect(withTag(" gemma4:12b ")).toBe("gemma4:12b");
    expect(withTag("hf.co:443/me/model")).toBe("hf.co:443/me/model:latest");
  });

  it.each([
    [" gemma4:12b ", "gemma4:12b"],
    ["ollama run gemma4:12b", "gemma4:12b"],
    ["ollama pull hf.co/me/model:Q4 --insecure", "hf.co/me/model:Q4"],
    ["https://ollama.com/library/gemma4:12b", "gemma4:12b"],
    ["ollama.com/library/gemma4/tags", "gemma4"],
    ["https://ollama.com/me/model?tab=readme", "me/model"],
    ["ollama pull --insecure gemma4:12b", "gemma4:12b"],
    ["ollama pull --insecure", ""],
    ["ollama run", ""],
    ["https://ollama.com/", ""],
    ["https://ollama.com", ""],
    ["ollama.com/library", ""],
    ["ollama.com/library/", ""],
    ["ollama-tools/one", "ollama-tools/one"],
    ["two words", "two words"],
  ])("reads the name out of %p", (text, name) => expect(pastedModelName(text)).toBe(name));
});
