// The props vocabulary every atom shares (ARCHITECTURE.md › Atoms): one word per job, so screens never learn a dialect.

// Size tiers; accessibility text sizes grow an atom inside its tier, never through a prop.
export type Size = "sm" | "md" | "lg";
// What an ink means, not which colour it is.
export type Tone = "default" | "muted" | "accent" | "destructive";
