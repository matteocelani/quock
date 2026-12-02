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
