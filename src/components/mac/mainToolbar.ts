// The chat window's toolbar: the title, Share and New Chat, then Profile apart. The same on every state; what cannot act
// is dimmed, never removed. Its commands come back with the menu bar's.

import type { AccountView } from "@/components/mac/settings/ollamaRows";
import type { MacMenuItem, MacToolbar } from "@/lib/mac/types";

// The commands only the account's menu has.
export type AccountCommandId = "signIn" | "signOut";

export interface MainToolbarState {
  title: string;
  canShare: boolean;
  // A sheet has the window until it is answered.
  hasSheet: boolean;
  // An open picture covers the page, and the toolbar above it would write on the picture.
  isPhotoOpen: boolean;
  account: AccountView;
  isSigningIn: boolean;
}

function accountName(account: AccountView): string | null {
  if (account.kind !== "signedIn") return null;
  const { name, email } = account.user;
  return name?.trim() || email?.trim() || "Signed in";
}

function accountLine(account: AccountView): MacMenuItem {
  const name = accountName(account);
  if (name !== null)
    return { title: name, subtitle: "Ollama account", isDisabled: true };
  if (account.kind === "signedOut")
    return { title: "Not signed in", isDisabled: true };
  return {
    title:
      account.kind === "checking"
        ? "Checking your account…"
        : "Couldn't check your account",
    isDisabled: true,
  };
}

// Nothing to sign in to or out of until the account is known, as in Settings.
function sessionItems(
  account: AccountView,
  isSigningIn: boolean,
): MacMenuItem[] {
  if (account.kind === "signedIn")
    return [{ id: "signOut", title: "Sign Out…" }];
  if (account.kind === "signedOut")
    return [
      {
        id: "signIn",
        title: "Sign In…",
        ...(isSigningIn ? { isDisabled: true } : {}),
      },
    ];
  return [];
}

export function accountMenu(
  account: AccountView,
  isSigningIn: boolean,
): MacMenuItem[] {
  const session = sessionItems(account, isSigningIn);
  return [
    { isSection: true, children: [accountLine(account)] },
    {
      isSection: true,
      children: [
        {
          id: "showModels",
          title: "Manage Models…",
          key: "2",
          modifiers: ["cmd"],
        },
        { id: "settings", title: "Settings…", key: ",", modifiers: ["cmd"] },
      ],
    },
    ...(session.length > 0 ? [{ isSection: true, children: session }] : []),
  ];
}

// A word's first letter as it is written, which can take more than one code unit.
function firstLetter(name: string): string {
  return ([...name][0] ?? "").toLocaleUpperCase();
}

// design: 10-window.mac.html#Mac · Home · profile menu
// design: 10-window.mac.html#Mac · Home · profile menu, signed out
export function mainToolbar(state: MainToolbarState): MacToolbar {
  const { title, canShare, hasSheet, isPhotoOpen, account, isSigningIn } =
    state;
  if (isPhotoOpen) return { title: "", isBare: false, buttons: [] };
  const name = accountName(account);
  const dimmed = (isDimmed: boolean): Pick<MacMenuItem, "isDisabled"> =>
    isDimmed ? { isDisabled: true } : {};
  return {
    title,
    isBare: false,
    buttons: [
      {
        id: "shareChat",
        title: "Share",
        subtitle: "Share",
        symbol: "square.and.arrow.up",
        ...dimmed(!canShare || hasSheet),
      },
      {
        id: "newChat",
        title: "New Chat",
        subtitle: "New Chat (⌘N)",
        symbol: "square.and.pencil",
        ...dimmed(hasSheet),
      },
      {
        id: "account",
        title: "Account",
        ...(name === null
          ? { symbol: "person.crop.circle" }
          : { letter: firstLetter(name) }),
        children: accountMenu(account, isSigningIn),
        ...dimmed(hasSheet),
      },
    ],
  };
}
