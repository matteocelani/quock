// The account as the Mac names it, and the ways in and out of it: one set for the Ollama pane and the Profile menu.

import { useCallback, useMemo } from "react";
import {
  accountView,
  type AccountView,
} from "@/components/mac/settings/ollamaRows";
import { signOutFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { macAlert } from "@/lib/mac/macAlert";
import { macShell } from "@/lib/mac/macShell";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useAuth, useSignOut } from "@/modules/auth/hooks/useAuth";
import { useOllamaAccount } from "@/modules/auth/hooks/useOllamaAccount";
import { useSignInFromMac } from "@/modules/auth/hooks/useSignInFromMac";
import { useOllamaSignInStore } from "@/modules/auth/stores/ollamaSignIn.store";

export interface MacAccount {
  view: AccountView;
  // Quock's own connection to Ollama Cloud, in place of Ollama's account.
  isDirect: boolean;
  isSigningIn: boolean;
  signIn: () => void;
  askToSignOut: () => void;
}

export function useMacAccount(): MacAccount {
  const toast = useToast();
  const { status } = useOllamaConnection();
  const cloudBackend = useOllamaPrefsStore((s) => s.cloudBackend);
  const { status: accountStatus, user, otherUser } = useOllamaAccount();
  const { user: directUser } = useAuth();
  const { signOut } = useSignOut();
  const signInFromMac = useSignInFromMac();
  const isSigningIn = useOllamaSignInStore(
    (s) => s.phase === "opening" || s.phase === "waiting",
  );
  const isDirect = cloudBackend === "direct";
  const endSession = useCallback((): void => {
    const run = (): void => {
      signOut().catch((err: unknown) => {
        console.warn("useMacAccount: sign-out failed", err);
        toast(signOutFailedToast(run));
      });
    };
    run();
  }, [signOut, toast]);
  const askToSignOut = useCallback((): void => {
    macAlert(
      isDirect
        ? "Sign out of Ollama Cloud?"
        : "Sign out of Ollama on this Mac?",
      isDirect
        ? "Your chats stay on this Mac."
        : "The Ollama app and the ollama command are signed out too. Your chats stay here.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Sign Out", style: "destructive", onPress: endSession },
      ],
    );
  }, [endSession, isDirect]);
  // The consent and the wait for the browser are sheets of the main window.
  const signIn = useCallback((): void => {
    macShell.openMain();
    void signInFromMac();
  }, [signInFromMac]);
  return useMemo(
    () => ({
      view: accountView({
        cloudBackend,
        status,
        accountStatus,
        user,
        otherUser,
        directUser,
      }),
      isDirect,
      isSigningIn,
      signIn,
      askToSignOut,
    }),
    [
      accountStatus,
      askToSignOut,
      cloudBackend,
      directUser,
      isDirect,
      isSigningIn,
      otherUser,
      signIn,
      status,
      user,
    ],
  );
}
