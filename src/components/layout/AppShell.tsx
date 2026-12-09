// The chat routes' frame: the chats sidebar and the content. The content keeps one place in the tree in every sidebar
// mode, so a rotation or a move to the other display keeps its draft and its scroll.

import React from "react";
import { View } from "react-native";
import { Drawer } from "@/components/layout/Drawer";
import { useDevice } from "@/lib/device/DeviceProvider";
import { isSidebarBeside } from "@/lib/device/resolveLayout";

export interface AppShellProps {
  sidebar: React.ReactNode;
  children: React.ReactNode;
  // A drawer or overlay sidebar slid out over the content; a sidebar beside the content ignores it.
  isSidebarOpen: boolean;
  onSidebarOpenChange: (isOpen: boolean) => void;
}

// Whether the sidebar is on screen: beside the content unless hidden, over it only while open.
const SidebarShownContext = React.createContext<boolean>(false);

export function useIsSidebarShown(): boolean {
  return React.useContext(SidebarShownContext);
}

export function AppShell({
  sidebar,
  children,
  isSidebarOpen,
  onSidebarOpenChange,
}: AppShellProps): React.ReactElement {
  const { sidebar: layout, pane, window } = useDevice();
  const isBeside = isSidebarBeside(layout.mode);
  const isShown = isBeside ? !layout.isHidden : isSidebarOpen;
  return (
    <SidebarShownContext.Provider value={isShown}>
      <Drawer
        isOpen={isShown}
        onOpenChange={onSidebarOpenChange}
        width={layout.width}
        isPinned={isBeside}
        panel={sidebar}
      >
        {/* The pane: the window less a sidebar beside it, the fold's leading half or the Duo's rail. */}
        <View
          className="flex-1"
          style={{ marginLeft: pane.x, marginRight: window.width - pane.x - pane.width }}
        >
          {children}
        </View>
      </Drawer>
    </SidebarShownContext.Provider>
  );
}
