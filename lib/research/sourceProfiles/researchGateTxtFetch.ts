/**
 * ResearchGate URL → TXT conversion (no screenshots).
 *
 * 1) HTTP fetch HTML and convert to TXT-like text (links preserved).
 * 2) Callers parse with parseResearchGateProfileText.
 *
 * Server IPs are often 403'd by ResearchGate; callers should fall back to a
 * headed/xvfb browser that dumps body.innerText as TXT only.
 */
import { buildResearchGateProfileUrl } from "@/lib/research/externalProfileMetrics";
import { classifyHttpStatus, type CaptureFailure } from "./captureRuntime";

export type ResearchGateTxtFetchResult =
  | {
      ok: true;
      text: string;
      html: string;
      url: string;
      via: "http";
    }
  | {
      ok: false;
      failure: CaptureFailure;
      url: string;
    };

function absRgUrl(href: string): string {
  const h = String(href || "").trim();
  if (!h) return "";
  if (/^https?:\/\//i.test(h)) return h;
  if (h.startsWith("/")) return `https://www.researchgate.net${h}`;
  return `https://www.researchgate.net/${h}`;
}

/** HTML → Save-as-TXT style text (anchors become `text <url>`). */
export function htmlToResearchGateTxt(html: string): string {
  // Use a placeholder so a later generic tag-strip does not eat `<url>`.
  const OPEN = "\u0002RGURL:";
  const CLOSE = "\u0003";
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "\n")
    .replace(/<style[\s\S]*?<\/style>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d|section|article|header|footer)>/gi, "\n")
    .replace(
      /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
      (_m, href: string, inner: string) => {
        const text = String(inner || "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        const url = absRgUrl(href);
        if (!url) return text;
        const token = `${OPEN}${url}${CLOSE}`;
        return text ? `${text} ${token}` : token;
      }
    )
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(new RegExp(`${OPEN}([^${CLOSE}]+)${CLOSE}`, "g"), "<$1>")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function looksLikeChallenge(html: string): boolean {
  const blob = String(html || "").slice(0, 8000).toLowerCase();
  return (
    /cf-browser-verification|just a moment|attention required|captcha|cloudflare|verify you are human|unusual traffic/i.test(
      blob
    ) ||
    (/log\s*in|sign\s*in|create account/.test(blob) &&
      !/publications?\s*\(/i.test(blob) &&
      !/citations?/i.test(blob))
  );
}

function looksLikeProfileContent(text: string): boolean {
  const t = String(text || "");
  return (
    (/citations?/i.test(t) || /reads?/i.test(t) || /research interest/i.test(t)) &&
    (/publications?/i.test(t) || /research\s*\(/i.test(t) || /\/publication\//i.test(t))
  );
}

const BROWSER_HEADERS: Record<string, string> = {
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "accept-language": "en-US,en;q=0.9,ar;q=0.8",
  "cache-control": "no-cache",
  pragma: "no-cache",
  "upgrade-insecure-requests": "1",
  "sec-fetch-dest": "document",
  "sec-fetch-mode": "navigate",
  "sec-fetch-site": "none",
  "sec-fetch-user": "?1",
};

function candidateUrls(profileSlug: string): string[] {
  const base = buildResearchGateProfileUrl(profileSlug).replace(/\/+$/, "");
  const slug = profileSlug.trim().replace(/^\/+|\/+$/g, "");
  return [
    base,
    `${base}/research`,
    `${base}/publications`,
    `https://www.researchgate.net/profile/${encodeURIComponent(slug)}?_tp=eyJjb250ZXh0Ijp7Im5hbWUiOiJibGFuayJ9fQ`,
  ];
}

/**
 * Fetch ResearchGate profile HTML over HTTP and convert to TXT.
 * Returns the first URL that yields parseable profile content.
 */
export async function fetchResearchGateProfileTxt(
  profileSlug: string,
  opts?: { timeoutMs?: number }
): Promise<ResearchGateTxtFetchResult> {
  const timeoutMs = opts?.timeoutMs ?? 25_000;
  const urls = candidateUrls(profileSlug);
  let lastFailure: CaptureFailure | null = null;
  let lastUrl = urls[0] || "";

  for (const url of urls) {
    lastUrl = url;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch(url, {
        redirect: "follow",
        signal: controller.signal,
        headers: BROWSER_HEADERS,
      });
      clearTimeout(timer);

      const denied = classifyHttpStatus(res.status);
      if (denied) {
        lastFailure = denied;
        continue;
      }
      if (!res.ok) {
        lastFailure = {
          kind: "network",
          stage: "http",
          detail: `http_${res.status}`,
          httpStatus: res.status,
          retryable: res.status >= 500,
        };
        continue;
      }

      const html = await res.text();
      if (looksLikeChallenge(html)) {
        lastFailure = {
          kind: "access_denied",
          stage: "http_challenge",
          detail: "challenge_or_login_wall",
          httpStatus: res.status,
          retryable: false,
        };
        continue;
      }

      const text = htmlToResearchGateTxt(html);
      if (!looksLikeProfileContent(text) && !/\/publication\/\d+/i.test(html)) {
        lastFailure = {
          kind: "extraction_failed",
          stage: "http_empty",
          detail: "no_profile_markers",
          httpStatus: res.status,
          retryable: true,
        };
        continue;
      }

      return { ok: true, text, html, url, via: "http" };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      lastFailure = {
        kind: /abort/i.test(msg) ? "timeout" : "network",
        stage: "http_fetch",
        detail: msg.slice(0, 180),
        retryable: true,
      };
    }
  }

  return {
    ok: false,
    url: lastUrl,
    failure:
      lastFailure || {
        kind: "network",
        stage: "http_fetch",
        detail: "all_urls_failed",
        retryable: true,
      },
  };
}
