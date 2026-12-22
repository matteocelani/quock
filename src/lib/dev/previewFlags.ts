// States a dev preview pins so its frame can be compared without a gesture or the native module the simulator lacks.
// Shipped code reads them through previewFlag(), which a release build folds to the defaults.

export interface PreviewFlags {
  // An iPhone that runs on-device models; null asks the native module.
  onDeviceSupport: boolean | null;
  // A thread drawn scrolled up, so the jump to the latest turn shows without a drag.
  offerJump: boolean;
  // The search-hit wash stays up instead of fading.
  holdSearchHit: boolean;
  // A fallback user bubble opens its menu as it lays out.
  openMessageMenu: boolean;
}

const DEFAULTS: Readonly<PreviewFlags> = {
  onDeviceSupport: null,
  offerJump: false,
  holdSearchHit: false,
  openMessageMenu: false,
};

let flags: PreviewFlags = { ...DEFAULTS };

export function previewFlag<K extends keyof PreviewFlags>(key: K): PreviewFlags[K] {
  return __DEV__ ? flags[key] : DEFAULTS[key];
}

export function setPreviewFlag<K extends keyof PreviewFlags>(key: K, value: PreviewFlags[K]): void {
  if (__DEV__) flags = { ...flags, [key]: value };
}

export function resetPreviewFlags(): void {
  flags = { ...DEFAULTS };
}
