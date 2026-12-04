// Pages a reply read through the web tools, kept in reading order so the Sources row and sheet can name them.

import type { DbMessageSource } from "@/lib/db/types";

// Chips name a page by its host: the scheme, port, path and a leading www are dropped.
export function domainOf(url: string): string {
  const match = /^[a-z][a-z0-9+.-]*:\/\/([^/?#:]+)/i.exec(url.trim());
  const host = match?.[1] ?? url.trim();
  return host.replace(/^www\./i, "");
}

// Second-level labels that registries sell under a country code (bbc.co.uk, jma.go.jp, abc.net.au).
const COUNTRY_SECOND_LEVELS: ReadonlySet<string> = new Set([
  "ac", "ad", "co", "com", "ed", "edu", "go", "gob", "gov", "govt", "gr", "lg", "ltd", "mil", "ne", "net", "nhs",
  "nom", "or", "org", "plc", "sch",
]);
const COUNTRY_CODE_LENGTH = 2;
const IPV4_HOST = /^\d+(\.\d+){3}$/;

// "Opening {domain}…" names the site, not the host: en.wikipedia.org reads wikipedia.org, news.bbc.co.uk bbc.co.uk.
export function siteOf(url: string): string {
  const host = domainOf(url);
  if (IPV4_HOST.test(host)) return host;
  const labels = host.split(".");
  if (labels.length <= 2) return host;
  const tld = labels[labels.length - 1] ?? "";
  const second = labels[labels.length - 2] ?? "";
  const isCountrySecondLevel = tld.length === COUNTRY_CODE_LENGTH && COUNTRY_SECOND_LEVELS.has(second.toLowerCase());
  return labels.slice(isCountrySecondLevel ? -3 : -2).join(".");
}

function isHttpUrl(value: unknown): value is string {
  return typeof value === "string" && /^https?:\/\//i.test(value.trim());
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

// Reads the pages a finished tool call returned: every search hit, or the one page a fetch opened.
export function sourcesFromToolResult(
  toolName: string,
  fetchedUrl: string,
  resultJson: string,
): DbMessageSource[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(resultJson);
  } catch {
    return [];
  }
  if (toolName === "web_search" && Array.isArray(parsed)) {
    return parsed.flatMap((entry): DbMessageSource[] => {
      const record = asRecord(entry);
      if (record === null || !isHttpUrl(record.url)) return [];
      const title =
        typeof record.title === "string" ? record.title.trim() : "";
      return [{ title: title || domainOf(record.url), url: record.url.trim() }];
    });
  }
  if (toolName === "web_fetch" && isHttpUrl(fetchedUrl)) {
    const record = asRecord(parsed);
    const title =
      record !== null && typeof record.title === "string"
        ? record.title.trim()
        : "";
    return [{ title: title || domainOf(fetchedUrl), url: fetchedUrl.trim() }];
  }
  return [];
}

// A page searched and then opened is one source; the first sighting keeps its place in the order.
export function mergeSources(
  existing: readonly DbMessageSource[],
  incoming: readonly DbMessageSource[],
): DbMessageSource[] {
  const seen = new Set(existing.map((source) => source.url));
  const added = incoming.filter((source) => {
    if (seen.has(source.url)) return false;
    seen.add(source.url);
    return true;
  });
  return [...existing, ...added];
}

export interface SourceChips {
  // Up to three distinct sites, in the order they were read.
  domains: string[];
  // Pages beyond the three chips, shown as "+N".
  moreCount: number;
}

export const SOURCE_CHIP_LIMIT = 3;

export function sourceChips(sources: readonly DbMessageSource[]): SourceChips {
  const domains: string[] = [];
  for (const source of sources) {
    const domain = domainOf(source.url);
    if (!domains.includes(domain)) domains.push(domain);
    if (domains.length === SOURCE_CHIP_LIMIT) break;
  }
  return {
    domains,
    moreCount: Math.max(0, sources.length - SOURCE_CHIP_LIMIT),
  };
}
