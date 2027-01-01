// A page of the first run: one centred column in a window with no sidebar and no toolbar. Return presses its main button.

import React from "react";
import { MacKeys, type MacKey, type MacKeysHandle } from "@/lib/mac/MacKeys";
import { Stack } from "@/components/ui/Stack";
import { macFirstRun } from "@/lib/design/tokens/components/macOnboarding";

const KEYS: readonly MacKey[] = ["return"];
const FILL = { flex: 1 } as const;

export interface MacFirstRunPageProps {
  onReturn: () => void;
  // False while a sheet is over the page and has the keys.
  hasKeys?: boolean;
  children: React.ReactNode;
  testID?: string;
}

export function MacFirstRunPage({ onReturn, hasKeys = true, children, testID }: MacFirstRunPageProps): React.ReactElement {
  const keys = React.useRef<MacKeysHandle>(null);
  React.useEffect(() => {
    if (hasKeys) keys.current?.focus();
  }, [hasKeys]);
  return (
    <MacKeys ref={keys} isFocusable hasAutoFocus={hasKeys} keys={KEYS} onKey={onReturn} style={FILL}>
      <Stack align="center" className="flex-1 justify-center bg-mac-content" testID={testID}>
        <Stack align="center" style={{ width: macFirstRun.column }}>
          {children}
        </Stack>
      </Stack>
    </MacKeys>
  );
}
