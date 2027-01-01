// The thread's shell and its rows: the reading column, and on the Mac what lets a pair of turns answer the pointer.

import React from "react";
import { ReadingColumn } from "@/components/layout/ReadingColumn";
import { MacThread, type MacThreadActions } from "@/components/mac/thread/MacThread";
import { MacTurn } from "@/components/mac/thread/MacTurn";
import type { ThreadKeysOptions } from "@/components/mac/thread/useThreadKeys";
import type { DbMessage } from "@/lib/db/types";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { exchangeOf } from "@/modules/chat/lib/exchangeOf";

export interface ThreadShellProps {
  macActions: MacThreadActions | undefined;
  keys: ThreadKeysOptions | undefined;
  children: React.ReactNode;
}

export function ThreadShell({ macActions, keys, children }: ThreadShellProps): React.ReactElement {
  if (!IS_MAC_BUILD) return <>{children}</>;
  return <MacThread actions={macActions} keys={keys}>{children}</MacThread>;
}

export interface ThreadRowProps {
  messages: readonly DbMessage[];
  index: number;
  children: React.ReactNode;
}

export function ThreadRow({ messages, index, children }: ThreadRowProps): React.ReactElement {
  const row = <ReadingColumn surface="thread">{children}</ReadingColumn>;
  if (!IS_MAC_BUILD) return row;
  return (
    <MacTurn exchangeId={exchangeOf(messages, index)} isLast={index === messages.length - 1}>
      {row}
    </MacTurn>
  );
}
