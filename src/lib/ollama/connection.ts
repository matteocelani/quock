// Asks the Mac's Ollama whether it is there, and keeps the answer in the store.

import type { ApiClient } from "@/lib/api/client";
import { OLLAMA_ROUTES } from "@/lib/api/config";
import { AuthRequiredError, OllamaError } from "@/lib/api/errors";
import { isMac } from "@/lib/device/idiom";
import { ollamaClient, setOllamaFailureListener } from "@/lib/ollama/client";
import { OLLAMA_MIN_VERSION, OLLAMA_PROBE_TIMEOUT_MS } from "@/lib/ollama/constants";
import { type OllamaPhase, useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)/;
// What a development build calls itself.
const DEV_VERSION = "0.0.0";

interface Probe {
  phase: OllamaPhase;
  version: string | null;
  hasTimedOut: boolean;
}

function partsOf(version: string): number[] | null {
  const match = VERSION.exec(version);
  return match === null ? null : match.slice(1).map(Number);
}

// A version that cannot be read is let through: refusing it would lock out every build with a new naming scheme.
export function isVersionSupported(version: string): boolean {
  const found = partsOf(version);
  const least = partsOf(OLLAMA_MIN_VERSION);
  if (found === null || least === null || version.startsWith(DEV_VERSION)) return true;
  const index = found.findIndex((part, i) => part !== least[i]);
  return index === -1 || (found[index] ?? 0) > (least[index] ?? 0);
}

async function withTimeout<T>(ask: (signal: AbortSignal) => Promise<T>): Promise<T | "timeout"> {
  const controller = new AbortController();
  let hasTimedOut = false;
  const timer = setTimeout(() => {
    hasTimedOut = true;
    controller.abort();
  }, OLLAMA_PROBE_TIMEOUT_MS);
  try {
    return await ask(controller.signal);
  } catch (err) {
    if (hasTimedOut) return "timeout";
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function readVersion(client: ApiClient): Promise<Probe> {
  try {
    const body = await withTimeout((signal) => client.json<{ version?: unknown } | null>(OLLAMA_ROUTES.version, { signal }));
    if (body === "timeout") return { phase: "stopped", version: null, hasTimedOut: true };
    const version = body?.version;
    if (typeof version !== "string") return { phase: "refused", version: null, hasTimedOut: false };
    return { phase: isVersionSupported(version) ? "running" : "tooOld", version, hasTimedOut: false };
  } catch (err) {
    // Anything that answers without being Ollama holds its port, which the person fixes the same way as a refusal.
    const isSilent = err instanceof OllamaError && err.reason === "stopped";
    return { phase: isSilent ? "stopped" : "refused", version: null, hasTimedOut: false };
  }
}

async function readCloudOff(client: ApiClient): Promise<boolean | null> {
  try {
    const body = await withTimeout((signal) =>
      client.json<{ cloud?: { disabled?: unknown } } | null>(OLLAMA_ROUTES.status, { signal }),
    );
    const isDisabled = body === "timeout" ? undefined : body?.cloud?.disabled;
    return typeof isDisabled === "boolean" ? isDisabled : null;
  } catch {
    // Unknown, and the switch last read stays: the cloud must not open because one question failed.
    return null;
  }
}

async function probe(client: ApiClient): Promise<void> {
  const store = useOllamaStore.getState();
  store.setChecking(Date.now());
  let found = await readVersion(client);
  // A Mac busy loading a model can miss one deadline while Ollama is fine.
  if (found.hasTimedOut && store.phase === "running") found = await readVersion(client);
  const isCloudOff = found.phase === "running" ? await readCloudOff(client) : null;
  // The address changed while this one was asked.
  if (client !== ollamaClient()) return;
  if (found.phase === "running") useOllamaPrefsStore.getState().noteSeen();
  if (isCloudOff !== null) useOllamaPrefsStore.getState().setCloudOff(isCloudOff);
  useOllamaStore.getState().applyProbe({ phase: found.phase, version: found.version });
}

let inFlight: { client: ApiClient; done: Promise<void> } | null = null;

// Safe to call from anywhere, native window focus included: calls made while one runs share its answer.
export function checkOllama(): Promise<void> {
  if (!isMac()) return Promise.resolve();
  const client = ollamaClient();
  if (inFlight?.client === client) return inFlight.done;
  const done = probe(client).finally(() => {
    if (inFlight?.done === done) inFlight = null;
  });
  inFlight = { client, done };
  return done;
}

setOllamaFailureListener((err) => {
  if (err instanceof AuthRequiredError) useOllamaStore.getState().requestAccountCheck();
  else void checkOllama();
});

// Takes an address `parseOllamaAddress` accepted, and looks there at once.
export function changeOllamaAddress(address: string): Promise<void> {
  const prefs = useOllamaPrefsStore.getState();
  if (prefs.address === address) return checkOllama();
  prefs.setAddress(address);
  useOllamaStore.getState().reset();
  return checkOllama();
}
