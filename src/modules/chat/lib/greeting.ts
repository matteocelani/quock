// The Home greeting: by time of day, personal when the account has a first name.

const MORNING_FROM_HOUR = 5;
const AFTERNOON_FROM_HOUR = 12;
const EVENING_FROM_HOUR = 18;

export function greetingFor(hour: number, firstName?: string): string {
  const part =
    hour >= EVENING_FROM_HOUR || hour < MORNING_FROM_HOUR
      ? "evening"
      : hour >= AFTERNOON_FROM_HOUR
        ? "afternoon"
        : "morning";
  const name = firstName?.trim();
  return name ? `Good ${part}, ${name}` : `Good ${part}`;
}

export interface HeroCopy {
  title: string;
  subtitle: string;
}

// Before the account has a name (right after sign-in, or with no account at all) Home welcomes instead of greeting.
// design: 10-home.html#Home · first run
export function heroCopyFor(hour: number, firstName?: string): HeroCopy {
  if (!firstName?.trim()) {
    return { title: "Welcome to Quock", subtitle: "Ask anything to get started." };
  }
  return { title: greetingFor(hour, firstName), subtitle: "What can I help with?" };
}
