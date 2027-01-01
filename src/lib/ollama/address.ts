// Where the Mac's Ollama answers. Only this Mac is accepted: the address is not a way to reach another computer.

import { OLLAMA_DEFAULT_PORT } from "@/lib/ollama/constants";

export type AddressProblem = "empty" | "notThisMac" | "badPort" | "invalid";

export type AddressResult =
  | { isValid: true; address: string }
  | { isValid: false; problem: AddressProblem };

const ADDRESS = /^(?:http:\/\/)?(\[[^\]]*\]|::1|[^/:?#@\s]+)(?::([^/?#]*))?\/?$/i;
const THIS_MAC: ReadonlySet<string> = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);
const DIGITS = /^\d{1,5}$/;
const MAX_PORT = 65_535;

function refused(problem: AddressProblem): AddressResult {
  return { isValid: false, problem };
}

// Every spelling of this Mac becomes 127.0.0.1: Ollama listens on IPv4, and `localhost` may try IPv6 first.
export function parseOllamaAddress(input: string): AddressResult {
  const text = input.trim();
  if (text === "") return refused("empty");
  const match = ADDRESS.exec(text);
  const host = match?.[1]?.toLowerCase();
  if (host === undefined) return refused("invalid");
  if (!THIS_MAC.has(host)) return refused("notThisMac");
  const port = match?.[2] === undefined ? OLLAMA_DEFAULT_PORT : DIGITS.test(match[2]) ? Number(match[2]) : 0;
  if (port < 1 || port > MAX_PORT) return refused("badPort");
  return { isValid: true, address: `http://127.0.0.1:${port}` };
}
