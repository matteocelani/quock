import { parseOllamaAddress } from "@/lib/ollama/address";

describe("parseOllamaAddress", () => {
  it.each([
    ["localhost", "http://127.0.0.1:11434"],
    ["LOCALHOST:8080", "http://127.0.0.1:8080"],
    [" http://127.0.0.1:11434/ ", "http://127.0.0.1:11434"],
    ["[::1]:9999", "http://127.0.0.1:9999"],
    ["::1", "http://127.0.0.1:11434"],
    ["http://[::1]", "http://127.0.0.1:11434"],
  ])("takes this Mac however it is written: %s", (input, address) => {
    expect(parseOllamaAddress(input)).toEqual({ isValid: true, address });
  });

  it.each([
    ["", "empty"],
    ["192.168.1.10", "notThisMac"],
    ["ollama.com", "notThisMac"],
    ["127.0.0.1.evil.com", "notThisMac"],
    ["localhost.evil.com:11434", "notThisMac"],
    ["0.0.0.0:11434", "notThisMac"],
    ["127.0.0.1:0", "badPort"],
    ["127.0.0.1:70000", "badPort"],
    ["127.0.0.1:", "badPort"],
    ["127.0.0.1:11434@evil.com", "badPort"],
    ["https://127.0.0.1", "invalid"],
    ["127.0.0.1@evil.com", "invalid"],
    ["http://user:pass@127.0.0.1", "notThisMac"],
    ["127.0.0.1/api", "invalid"],
    ["127.0.0.1:11434?x=1", "invalid"],
  ])("refuses anything else: %s", (input, problem) => {
    expect(parseOllamaAddress(input)).toEqual({ isValid: false, problem });
  });
});
