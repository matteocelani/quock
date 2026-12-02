// The words of the "what to do with the later turns" sheet, one set per kind of rewrite (copy is the design's).

export type LaterTurnsKind = "retry" | "edit";

export interface LaterTurnsCopy {
  message: string;
  deleteLabel: string;
  branchLabel: string;
}

const COPY: Record<LaterTurnsKind, LaterTurnsCopy> = {
  retry: {
    message: "Later messages in this chat follow from this reply.",
    deleteLabel: "Retry and Delete Later Replies",
    branchLabel: "Retry in a Branch",
  },
  edit: {
    message: "Later messages in this chat follow from this one.",
    deleteLabel: "Send and Delete Later Replies",
    branchLabel: "Send in a Branch",
  },
};

export function laterTurnsCopy(kind: LaterTurnsKind): LaterTurnsCopy {
  return COPY[kind];
}
