// The shapes modules/mac-shell reads. One menu entry serves the menu bar, the menu buttons and the context menus.

export type MacModifier = "cmd" | "shift" | "alt" | "ctrl";

export interface MacMenuItem {
  id?: string;
  title?: string;
  subtitle?: string;
  // SF Symbols name.
  symbol?: string;
  // Drawn in a disc in place of a symbol; only the toolbar does.
  letter?: string;
  // A character, "delete" or "tab"; only the menu bar shows and answers keys.
  key?: string;
  modifiers?: readonly MacModifier[];
  isDisabled?: boolean;
  isChecked?: boolean;
  isDestructive?: boolean;
  // A group shown in place between separators; without it, `children` open as a submenu.
  isSection?: boolean;
  children?: readonly MacMenuItem[];
}

export interface MacMenuGroup {
  // "app", "file", "edit", "view", "window" and "help" are the system's; any other name is a menu of our own.
  menu: string;
  title?: string;
  isAtEnd?: boolean;
  items: readonly MacMenuItem[];
}

export interface MacToolbar {
  title: string;
  // `subtitle` is the tooltip.
  buttons: readonly MacMenuItem[];
  // Only the Models window has them.
  segments?: { items: readonly string[]; selected: number; isDisabled?: boolean };
  isBare: boolean;
}
