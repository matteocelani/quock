import type { DesignColors } from "@/lib/design/tokens";

// The palette as the Mac window reads it: a document page under every shared component, and the person's own accent.
export function macColors(base: DesignColors, accent: string | null): DesignColors {
  const primary = accent ?? base.primary;
  return {
    ...base,
    background: base.macContent,
    card: base.macContent,
    popover: base.macComposer,
    primary,
    ring: primary,
    toggleOn: primary,
  };
}
