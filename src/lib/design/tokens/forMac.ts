import { IS_MAC_BUILD } from "@/lib/device/macBuild";

type Widened<T> = T extends number ? number : T extends string ? string : { readonly [K in keyof T]?: Widened<T[K]> };

function isGroup(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function merge(base: Record<string, unknown>, mac: Record<string, unknown>): Record<string, unknown> {
  const merged = { ...base };
  for (const [key, value] of Object.entries(mac)) {
    const current = base[key];
    merged[key] = isGroup(current) && isGroup(value) ? merge(current, value) : value;
  }
  return merged;
}

// A token group with the Mac's own measures beside the iPhone's: the Mac build reads the second, every other the first.
export function forMac<const T extends object>(base: T, mac: Widened<NoInfer<T>>): T {
  if (!IS_MAC_BUILD) return base;
  return merge(base as Record<string, unknown>, mac as Record<string, unknown>) as T;
}
