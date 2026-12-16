import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export type DnsLookupFn = (
  hostname: string,
  options: { all: true },
) => Promise<Array<{ address: string; family: number }>>;

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 8000;
const MAX_HTML_BYTES = 1_500_000;

export class UnsafeUrlError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "UnsafeUrlError";
    this.status = status;
  }
}

export function isForbiddenIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const version = isIP(ip);
  if (!version) return true;

  if (version === 4) {
    const octets = ip.split(".").map((n) => Number(n));
    if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, loopback
    if (a === 169 && b === 254) return true; // link-local / cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true; // private 172.16.0.0/12
    if (a === 192 && b === 168) return true; // private 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  // IPv6 checks
  if (ip === "::" || ip === "::1") return true;
  if (ip.startsWith("::ffff:")) {
    return isForbiddenIpAddress(ip.slice(7));
  }
  if (/^(fc|fd)/i.test(ip)) return true; // ULA fc00::/7
  if (/^fe[89ab]/i.test(ip)) return true; // link-local fe80::/10
  if (/^ff/i.test(ip)) return true; // multicast
  return false;
}

export async function validatePublicHttpUrl(
  rawUrl: string,
  options: { dnsLookup?: DnsLookupFn } = {},
): Promise<URL> {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new UnsafeUrlError("Enter a valid public website URL starting with https:// or http://.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new UnsafeUrlError("Only HTTP and HTTPS website URLs are allowed.");
  }
  if (parsed.username || parsed.password) {
    throw new UnsafeUrlError("Website URLs cannot contain embedded credentials.");
  }

  const host = parsed.hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".arpa")
  ) {
    throw new UnsafeUrlError("Private, localhost, and internal addresses are blocked.");
  }

  if (isIP(host)) {
    if (isForbiddenIpAddress(host)) {
      throw new UnsafeUrlError("Private or internal IP addresses are not permitted.");
    }
    return parsed;
  }

  const dnsLookup: DnsLookupFn =
    options.dnsLookup ??
    (async (h, opts) => lookup(h, opts));

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dnsLookup(host, { all: true });
  } catch {
    throw new UnsafeUrlError("Could not resolve website hostname. Check the URL and try again.");
  }

  if (!records || records.length === 0) {
    throw new UnsafeUrlError("Website hostname did not resolve to any public address.");
  }

  for (const rec of records) {
    if (isForbiddenIpAddress(rec.address)) {
      throw new UnsafeUrlError(
        "Website resolved to a private or reserved network address and was blocked.",
      );
    }
  }

  return parsed;
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new UnsafeUrlError("Website page exceeded the maximum allowed download size.");
      }
      chunks.push(value);
    }
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(combined);
}

export type FetchedPublicPage = {
  finalUrl: string;
  title: string;
  description: string;
  logoCandidate: string | null;
  textContent: string;
  discoveredLinks: Array<{ url: string; label: string }>;
};

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ");
}

export function extractStructuredInfoFromHtml(html: string, pageUrl: string): Omit<FetchedPublicPage, "finalUrl"> {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeBasicEntities(titleMatch[1].replace(/\s+/g, " ").trim()) : "";

  const descMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i) ||
    html.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["'][^>]*>/i);
  const description = descMatch ? decodeBasicEntities(descMatch[1].trim()) : "";

  const ogImgMatch =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<link[^>]+rel=["'](?:shortcut\s+)?icon["'][^>]+href=["']([^"']+)["']/i);
  let logoCandidate: string | null = null;
  if (ogImgMatch?.[1]) {
    try {
      const resolvedLogo = new URL(ogImgMatch[1].trim(), pageUrl);
      if (resolvedLogo.protocol === "https:") {
        logoCandidate = resolvedLogo.toString();
      }
    } catch {
      logoCandidate = null;
    }
  }

  const origin = new URL(pageUrl).origin;
  const linkRegex = /<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const seenUrls = new Set<string>([pageUrl.split("#")[0]]);
  const discoveredLinks: Array<{ url: string; label: string }> = [];
  const RELEVANT_PATH_HINT = /(about|contact|team|service|rera|office|location|company|who-we-are)/i;

  let m: RegExpExecArray | null;
  while ((m = linkRegex.exec(html)) !== null) {
    if (discoveredLinks.length >= 12) break;
    const href = m[1].trim();
    if (!href || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) {
      continue;
    }
    try {
      const resolved = new URL(href, pageUrl);
      resolved.hash = "";
      if (resolved.origin !== origin) continue;
      if (resolved.protocol !== "https:" && resolved.protocol !== "http:") continue;
      const cleanUrl = resolved.toString();
      if (seenUrls.has(cleanUrl)) continue;
      const label = decodeBasicEntities(m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
      if (RELEVANT_PATH_HINT.test(resolved.pathname) || RELEVANT_PATH_HINT.test(label)) {
        seenUrls.add(cleanUrl);
        discoveredLinks.push({ url: cleanUrl, label: label || resolved.pathname });
      }
    } catch {
      continue;
    }
  }

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/?(?:p|div|li|br|tr|h[1-6]|section|article|footer|header)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const textContent = decodeBasicEntities(stripped)
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, 30_000);

  return {
    title,
    description,
    logoCandidate,
    textContent,
    discoveredLinks,
  };
}

export async function safeFetchPublicPage(
  rawUrl: string,
  options: {
    dnsLookup?: DnsLookupFn;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<FetchedPublicPage> {
  const fetchFn = options.fetchImpl ?? fetch;
  let currentUrl = await validatePublicHttpUrl(rawUrl, { dnsLookup: options.dnsLookup });

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetchFn(currentUrl.toString(), {
      method: "GET",
      redirect: "manual",
      headers: {
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.8",
        "User-Agent": "NammaBhoomi-ProfileImporter/1.0 (+https://nammabhoomi.in)",
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: "no-store",
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || hop === MAX_REDIRECTS) {
        throw new UnsafeUrlError("Website redirected too many times or returned an invalid redirect.");
      }
      currentUrl = await validatePublicHttpUrl(new URL(location, currentUrl).toString(), {
        dnsLookup: options.dnsLookup,
      });
      continue;
    }

    if (!response.ok) {
      throw new UnsafeUrlError(
        `Could not read website (HTTP ${response.status}). Check that the page is publicly accessible.`,
        response.status === 401 || response.status === 403 ? 403 : 400,
      );
    }

    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (
      contentType &&
      !contentType.includes("text/html") &&
      !contentType.includes("application/xhtml+xml") &&
      !contentType.includes("text/plain")
    ) {
      throw new UnsafeUrlError("Only public HTML or text website pages can be imported.");
    }

    const html = await readBoundedText(response, MAX_HTML_BYTES);
    const extracted = extractStructuredInfoFromHtml(html, currentUrl.toString());
    if (!extracted.textContent.trim() && !extracted.description) {
      throw new UnsafeUrlError("The webpage did not contain readable business text.");
    }

    return {
      finalUrl: currentUrl.toString(),
      ...extracted,
    };
  }

  throw new UnsafeUrlError("Unable to fetch website page safely.");
}
