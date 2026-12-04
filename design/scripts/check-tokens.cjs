// Keeps confirmed-dead token paths from being reintroduced into the public entrypoint unnoticed.
const { loadTokensModule } = require("./load-tokens.cjs");

const RETIRED_PATHS = [
  "componentLayout.iconSwap",
  "componentLayout.attachTile",
  "componentLayout.attachmentChipThumb",
  "componentLayout.attachmentChipMaxWidth",
  "componentLayout.attachmentChipIconWrap",
  "componentLayout.attachmentChipRemoveBadge",
  "componentLayout.attachmentChipRemoveBadgeHitSlop",
  "timings.page",
  "timingsNamed.trailingFade",
  "iconSize.2xs",
  "strokeWidth.thin",
  "strokeWidth.regular",
  "opacity.midpoint",
  "opacity.tint",
  "motion.scaleFrom",
  "motion.scalePressFirm",
  "size.iconHeroBack",
  "size.avatarHeader",
  "size.segmentedSlot",
  "shadow.dialog",
];

function hasPath(root, path) {
  let node = root;
  for (const key of path.split(".")) {
    if (node === null || typeof node !== "object" || !Object.hasOwn(node, key))
      return false;
    node = node[key];
  }
  return true;
}

const tokens = loadTokensModule();
const restored = RETIRED_PATHS.filter((path) => hasPath(tokens, path));
for (const path of restored)
  console.error(`✖ Retired token path is public again: ${path}`);
console.info(
  `${RETIRED_PATHS.length} retired token paths, ${restored.length} errors`,
);
if (restored.length) process.exitCode = 1;
