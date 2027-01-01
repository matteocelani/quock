// Async SQLite connection + repository container. The app shell owns the loading UX, so we render a null placeholder while opening and surface errors via the `useDb()` throw path for the nearest error boundary.

import type { SQLiteDatabase } from "expo-sqlite";
import React from "react";
import { AttachmentRepository } from "@/lib/db/attachmentRepository";
import { ChatModesRepository } from "@/lib/db/chatModesRepository";
import { ChatRepository } from "@/lib/db/chatRepository";
import { openDb } from "@/lib/db/client";
import { MessageRepository } from "@/lib/db/messageRepository";
import { MemoryRepository } from "@/lib/db/memoryRepository";
import { MessageExtrasRepository } from "@/lib/db/messageExtrasRepository";

export interface DbContextValue {
  chats: ChatRepository;
  chatModes: ChatModesRepository;
  messages: MessageRepository;
  attachments: AttachmentRepository;
  memory: MemoryRepository;
  extras: MessageExtrasRepository;
}

interface DbContextState {
  status: "idle" | "ready" | "error";
  value: DbContextValue | null;
  error: Error | null;
}

const DbContext = React.createContext<DbContextState | undefined>(undefined);
export interface DbProviderProps {
  children: React.ReactNode;
  // Fallback rendered while the database is opening; defaults to null so the app shell owns the spinner.
  fallback?: React.ReactNode;
  // Optional error renderer; defaults to null so consumers can rethrow via `useDb()` instead.
  // `retry` opens the database again.
  errorFallback?: (error: Error, retry: () => void) => React.ReactNode;
  // Signed-in Ollama account id ("" when signed out); scopes every chat query so one device's accounts never see each other's local chats.
  userId: string;
}

function buildRepositories(
  db: SQLiteDatabase,
  getUserId: () => string,
): DbContextValue {
  return {
    chats: new ChatRepository(db, getUserId),
    chatModes: new ChatModesRepository(db),
    messages: new MessageRepository(db),
    attachments: new AttachmentRepository(db),
    memory: new MemoryRepository(db, getUserId),
    extras: new MessageExtrasRepository(db),
  };
}

// Repositories read this live via the getter passed to buildRepositories, so a sign-in/out updates query scoping without rebuilding the connection.
const scope = { userId: "" };

async function openRepositories(): Promise<DbContextValue> {
  const value = buildRepositories(await openDb(), () => scope.userId);
  // Reconcile streams and forks orphaned by a process death before the UI reads them; best-effort so a boot failure can't block startup.
  try {
    await value.messages.interruptOrphanedStreams();
  } catch (reconcileErr) {
    console.warn("DbProvider: stream reconciliation failed", reconcileErr);
  }
  // Its own try, so a failed stream reconcile cannot skip the sweep and strand a fork's bytes unseen.
  try {
    await value.chats.deleteUnfinishedForks();
  } catch (sweepErr) {
    console.warn("DbProvider: unfinished-fork sweep failed", sweepErr);
  }
  return value;
}

// Once per run of the app: a second window opening must not interrupt the replies the first one is writing.
let sharedRepositories: Promise<DbContextValue> | null = null;
function getRepositories(): Promise<DbContextValue> {
  sharedRepositories ??= openRepositories().catch((err: unknown) => {
    sharedRepositories = null;
    throw err;
  });
  return sharedRepositories;
}

export function DbProvider({
  children,
  fallback = null,
  errorFallback,
  userId,
}: DbProviderProps): React.ReactElement {
  scope.userId = userId;
  const [attempt, setAttempt] = React.useState<number>(0);
  const retry = React.useCallback((): void => {
    setState({ status: "idle", value: null, error: null });
    setAttempt((n) => n + 1);
  }, []);
  const [state, setState] = React.useState<DbContextState>({
    status: "idle",
    value: null,
    error: null,
  });
  React.useEffect(() => {
    let isCancelled = false;
    (async () => {
      try {
        const value = await getRepositories();
        if (isCancelled) return;
        setState({
          status: "ready",
          value,
          error: null,
        });
      } catch (err) {
        if (isCancelled) return;
        const error = err instanceof Error ? err : new Error(String(err));
        console.error("DbProvider: failed to open database:", error);
        setState({ status: "error", value: null, error });
      }
    })();
    return () => {
      isCancelled = true;
    };
  }, [attempt]);
  if (state.status === "error" && state.error) {
    if (errorFallback) {
      return <>{errorFallback(state.error, retry)}</>;
    }
    return <>{fallback}</>;
  }
  if (state.status !== "ready" || !state.value) {
    return <>{fallback}</>;
  }
  return <DbContext.Provider value={state}>{children}</DbContext.Provider>;
}
// Throws if the database is not yet open; place `<DbProvider>` above (its fallback covers the opening window).
export function useDb(): DbContextValue {
  const ctx = React.useContext(DbContext);
  if (ctx === undefined) {
    throw new Error("useDb must be used within a <DbProvider>");
  }
  if (ctx.status === "error" && ctx.error) {
    throw ctx.error;
  }
  if (!ctx.value) {
    throw new Error("useDb called before the database finished opening");
  }
  return ctx.value;
}
