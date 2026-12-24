// The line under the name in the drawer's profile row: the plan, when the account reports one, then where the row leads.

export function profileSubtitle(plan: string | undefined): string {
  const name = plan?.trim() ?? "";
  if (name.length === 0) return "Settings";
  return `${name.charAt(0).toUpperCase()}${name.slice(1).toLowerCase()} plan · Settings`;
}
