import { readFileSync } from "fs";
import { OnDeviceModelError } from "@/lib/api/errors";
import { toOnDeviceError } from "@/modules/chat/lib/onDeviceFailure";

const IOS = "modules/on-device-llm/ios";
const ANDROID = "modules/on-device-llm/android/src/main";

// The string literals of a native source, with its placeholders read as a name.
function messagesOf(file: string): string[] {
  const literals = readFileSync(file, "utf8").match(/"(?:[^"\\]|\\.)*"/g) ?? [];
  return literals.map((text) => text.replace(/\\\(\w+\)/g, "qwen3.5:2b"));
}

function reasonsIn(file: string): string[] {
  return messagesOf(file).flatMap((message) => {
    const error = toOnDeviceError(new Error(message));
    return error instanceof OnDeviceModelError ? [error.reason] : [];
  });
}

describe("toOnDeviceError", () => {
  // The native words are the contract: a reworded message would quietly bring the generic card back.
  it("still recognises the words the engines use", () => {
    expect(reasonsIn(`${IOS}/LocalModelStore.swift`)).toEqual(["modelDamaged"]);
    expect(reasonsIn(`${IOS}/LocalEngine.swift`)).toEqual(["lowMemory"]);
    expect(
      reasonsIn(`${ANDROID}/java/expo/modules/ondevicellm/LocalEngine.kt`),
    ).toEqual(["lowMemory"]);
    expect(reasonsIn(`${ANDROID}/cpp/engine.cpp`)).toEqual(["lowMemory"]);
  });

  it("keeps any other failure generic, with its cause", () => {
    const cause = new Error("The on-device model stopped. Try again.");
    const error = toOnDeviceError(cause);
    expect(error).not.toBeInstanceOf(OnDeviceModelError);
    expect(error.cause).toBe(cause);
  });
});
