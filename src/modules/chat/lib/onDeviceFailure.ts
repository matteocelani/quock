// Tells the on-device failures a user can act on from the rest.

import {
  OnDeviceModelError,
  type OnDeviceFailureReason,
} from "@/lib/api/errors";

// AppleIntelligenceDeclinedException, as Expo derives its code.
const APPLE_DECLINED_CODE = "ERR_APPLE_INTELLIGENCE_DECLINED";
// The engines give these no code of their own, so their words are all that crosses the bridge (LocalModelStore.swift,
// LocalEngine.swift, LocalEngine.kt, engine.cpp).
const DAMAGED_FILES = /the files of .+ are damaged/i;
const LOW_MEMORY = /not enough (free )?memory/i;

function reasonOf(failure: unknown): OnDeviceFailureReason | null {
  if (!(failure instanceof Error)) return null;
  if ("code" in failure && failure.code === APPLE_DECLINED_CODE)
    return "declined";
  if (DAMAGED_FILES.test(failure.message)) return "modelDamaged";
  return LOW_MEMORY.test(failure.message) ? "lowMemory" : null;
}

export function toOnDeviceError(failure: unknown): Error {
  const reason = reasonOf(failure);
  return reason === null
    ? new Error("The on-device model failed", { cause: failure })
    : new OnDeviceModelError(reason, failure);
}
