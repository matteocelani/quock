// The account this device was last signed in with, kept so a launch opens straight into it instead of waiting for the network.

import { User } from "@/gotypes";
import { mmkvStorage } from "@/lib/stores/mmkv-storage";

const KNOWN_ACCOUNT_KEY = "quock.account";

// What the app shows of an account; the rest of the server's answer is never written to the device.
function shownFields({ id, email, name, firstname, avatarurl, plan }: User): Partial<User> {
  return { id, email, name, firstname, avatarurl, plan };
}

export function isSameAccount(a: User | null, b: User | null): boolean {
  if (a === null || b === null) return a === b;
  return JSON.stringify(shownFields(a)) === JSON.stringify(shownFields(b));
}

export function readKnownAccount(): User | null {
  const stored = mmkvStorage.getItem(KNOWN_ACCOUNT_KEY);
  if (typeof stored !== "string") return null;
  try {
    const user = new User(JSON.parse(stored) as unknown);
    return typeof user.id === "string" && typeof user.name === "string" ? user : null;
  } catch (err) {
    console.warn("readKnownAccount: unreadable account, asking the server instead", err);
    return null;
  }
}

export function writeKnownAccount(user: User | null): void {
  if (user === null) mmkvStorage.removeItem(KNOWN_ACCOUNT_KEY);
  else mmkvStorage.setItem(KNOWN_ACCOUNT_KEY, JSON.stringify(shownFields(user)));
}
