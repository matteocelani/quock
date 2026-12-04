// Sets a preview flag during the first render, before any child reads it; PreviewHost resets every flag between previews.

import { useState } from "react";
import { type PreviewFlags, setPreviewFlag } from "@/lib/dev/previewFlags";

export function usePreviewFlag<K extends keyof PreviewFlags>(key: K, value: PreviewFlags[K]): void {
  useState(() => {
    setPreviewFlag(key, value);
    return null;
  });
}
