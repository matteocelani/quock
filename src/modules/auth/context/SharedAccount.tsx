// One account for every window of the Mac app. AuthProvider owns the sign-in and its probes, so only the first window
// mounts it, beside the tree; each window reads what it publishes, and another takes over when that one closes.

import React from "react";
import { create } from "zustand";
import {
  AuthProvider,
  SharedAuthProvider,
  useAuthContext,
  type AuthContextValue,
} from "@/modules/auth/context/AuthContext";

interface SharedAccountState {
  value: AuthContextValue | null;
  // Windows in the order they opened; the first one holds the account.
  windows: readonly symbol[];
}

const useSharedAccountStore = create<SharedAccountState>(() => ({ value: null, windows: [] }));

export function readSharedAccount(): AuthContextValue | null {
  return useSharedAccountStore.getState().value;
}

function publish(value: AuthContextValue): void {
  useSharedAccountStore.setState({ value });
}

function join(id: symbol): () => void {
  useSharedAccountStore.setState(({ windows }) => ({ windows: [...windows, id] }));
  return () => {
    useSharedAccountStore.setState(({ windows }) => ({ windows: windows.filter((other) => other !== id) }));
  };
}

function AccountPublisher(): null {
  const value = useAuthContext();
  React.useLayoutEffect(() => publish(value), [value]);
  return null;
}

export interface SharedAccountProps {
  children: React.ReactNode;
}

export function SharedAccount({ children }: SharedAccountProps): React.ReactElement {
  const [id] = React.useState(() => Symbol("window"));
  const isHolder = useSharedAccountStore((s) => s.windows[0] === id);
  const value = useSharedAccountStore((s) => s.value);
  React.useLayoutEffect(() => join(id), [id]);
  return (
    <>
      {isHolder ? (
        <AuthProvider>
          <AccountPublisher />
        </AuthProvider>
      ) : null}
      {value === null ? null : <SharedAuthProvider value={value}>{children}</SharedAuthProvider>}
    </>
  );
}
