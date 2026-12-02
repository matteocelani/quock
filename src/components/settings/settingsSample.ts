// Stand-in data for a Settings page, so a design frame can be mounted without the account, the database or the network.

import type { DbMemoryFact } from "@/lib/db/types";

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
  // Epoch ms of the recorded consent.
  agreedAt?: number;
  // An overlay shown open from the first paint.
  overlay?: SettingsSampleOverlay;
  // Scrolled to the end of the page.
  isAtEnd?: boolean;
}
