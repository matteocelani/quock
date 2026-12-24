// A branch starts with its source's first message, so its title is the only thing that tells the two history rows apart.

const BRANCH_LABEL = "Branch";
export const BRANCH_TITLE_PREFIX = `${BRANCH_LABEL} – `;
// Chats branched before the rename carry this prefix; it is still recognised so they never stack as "Branch – Fork – …".
const LEGACY_PREFIX = "Fork – ";

// Branching a branch re-prefixes the bare title instead of stacking "Branch – Branch – …" until the row reads as noise.
export function branchTitle(sourceTitle: string): string {
  const prefix = [BRANCH_TITLE_PREFIX, LEGACY_PREFIX].find((p) =>
    sourceTitle.startsWith(p),
  );
  const bare = prefix === undefined ? sourceTitle : sourceTitle.slice(prefix.length);
  const trimmed = bare.trim();
  return trimmed === "" ? BRANCH_LABEL : `${BRANCH_TITLE_PREFIX}${trimmed}`;
}
