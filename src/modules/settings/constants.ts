// Settings module constants.

import { QUOCK_REPO_URL } from "@/lib/api/config";

// A reworded excerpt instruction is prepended to every excerpt action and persisted, so it gets the same bound as
// pasted document text: room for a paragraph of guidance, not for an essay that then rides on every turn.
export const EXCERPT_INSTRUCTION_MAX_CHARS = 400;

// Quock's own public surfaces for the About page: the store listing (share and review) and the source repository.
export const QUOCK_LINKS = {
  appStore: "https://apps.apple.com/app/quock/id6785608333",
  appStoreReview: "itms-apps://apps.apple.com/app/id6785608333?action=write-review",
  repo: QUOCK_REPO_URL,
} as const;
