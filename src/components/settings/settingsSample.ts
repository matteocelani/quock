// Stand-in data for a Settings page, so a design frame can be mounted without the account, the database or the network.

import type { DbMemoryFact } from "@/lib/db/types";
import type { AnchorRect } from "@/lib/types/geometry";

export type SettingsSampleOverlay =
  | "theme"
  | "clear"
  | "forget-all"
  | "delete-all"
  | "fact-menu"
  | "edit-fact";

export interface SettingsSample {
  name?: string;
  email?: string;
  plan?: string;
  modelLabel?: string;
  onDeviceSummary?: string;
  mineBytes?: number;
  deviceBytes?: number;
  facts?: DbMemoryFact[];
  // Draws the signed-in root (Sign Out) without an account.
  isSignedIn?: boolean;
  // Epoch ms of the recorded consent.
  agreedAt?: number;
  // An overlay shown open from the first paint.
  overlay?: SettingsSampleOverlay;
  // Scrolled to the end of the page.
  isAtEnd?: boolean;
  // The About page's version line.
  versionLabel?: string;
  // Scrolled this far from the top.
  scrollY?: number;
  // Where the frame draws the row the open fact menu or theme menu grows from.
  factAnchor?: AnchorRect;
  themeAnchor?: AnchorRect;
  // The text the open fact editor holds.
  draft?: string;
}
