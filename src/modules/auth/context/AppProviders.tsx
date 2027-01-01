// What every window of the app stands on: the cache, the signed client, the account, the database and the theme. Each is
// one for the whole app however many windows mount this; only the theme's view belongs to the window.

import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import React from "react";
import { queryClient } from "@/lib/api/queryClient";
import { ApiProvider } from "@/lib/contexts/ApiContext";
import { DbProvider } from "@/lib/contexts/DbContext";
import { LOCAL_ACCOUNT_ID } from "@/lib/db/types";
import { isMac } from "@/lib/device/idiom";
import { dropChatQueries } from "@/lib/hooks/dropChatQueries";
import { ThemeProvider } from "@/lib/theme/ThemeContext";
import { AuthProvider, useAuthContext } from "@/modules/auth/context/AuthContext";
import { SharedAccount } from "@/modules/auth/context/SharedAccount";

export interface AppProvidersProps {
  children: React.ReactNode;
  // While the database opens, and when it cannot.
  fallback: React.ReactNode;
  errorFallback: (retry: () => void) => React.ReactNode;
}

// Reads the signed-in account id inside AuthProvider and hands it to DbProvider, so the chat repository scopes every query to the current account — one device's accounts never see each other's local chats.
function ScopedDbProvider({ children, fallback, errorFallback }: AppProvidersProps): React.ReactElement {
  const { accountId } = useAuthContext();
  const queryClient = useQueryClient();
  // Clear the chat caches on every account boundary — sign-out, 401 expiry, OR a switch to a different account.
  // Here and not beside the sign-in: what is on screen reads again, and the database must know the new account by then. Skips the first resolve (nothing to clear yet).
  const shownAccountRef = React.useRef<string | undefined>(undefined);
  React.useEffect(() => {
    if (shownAccountRef.current === accountId) return;
    if (shownAccountRef.current !== undefined) dropChatQueries(queryClient);
    shownAccountRef.current = accountId;
  }, [accountId, queryClient]);
  return (
    <DbProvider
      userId={accountId ?? LOCAL_ACCOUNT_ID}
      fallback={fallback}
      errorFallback={(_error, retry): React.ReactElement => <ThemeProvider>{errorFallback(retry)}</ThemeProvider>}
    >
      {children}
    </DbProvider>
  );
}

// Only the Mac app opens a second window.
const Account = isMac() ? SharedAccount : AuthProvider;

// Order matters: Auth above Db (signed-in state ready before SQLite), Theme inside Db so its CSS vars wrap the app; the fallback resolves theme on its own while Db opens.
export function AppProviders({ children, fallback, errorFallback }: AppProvidersProps): React.ReactElement {
  return (
    <QueryClientProvider client={queryClient}>
      <ApiProvider>
        <Account>
          <ScopedDbProvider fallback={fallback} errorFallback={errorFallback}>
            <ThemeProvider>{children}</ThemeProvider>
          </ScopedDbProvider>
        </Account>
      </ApiProvider>
    </QueryClientProvider>
  );
}
