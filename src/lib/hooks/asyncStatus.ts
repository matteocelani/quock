// The one status a read is drawn from, so a screen never derives its own loading, error and ready from query flags.

export type AsyncStatus = "loading" | "error" | "ready";

export interface AsyncFlags {
  isLoading: boolean;
  isError: boolean;
}

// Data already on screen wins over a refetch that failed: a stale list beats an error page.
export function toAsyncStatus({ isLoading, isError }: AsyncFlags, hasData: boolean): AsyncStatus {
  if (hasData) return "ready";
  if (isLoading) return "loading";
  return isError ? "error" : "ready";
}
