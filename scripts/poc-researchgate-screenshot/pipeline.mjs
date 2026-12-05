/**
 * ResearchGate profile header capture (DOM-first).
 *
 * Metrics from the profile header / tabs:
 *   - Research Interest Score (e.g. 3.0)
 *   - Citations
 *   - h-index
 *   - Research items count from "Research (N)" tab
 *
 * Usage:
 *   $env:RG_POC_ALLOW_AUTOMATED='1'; node pipeline.mjs --profile Ali-Almasood-2
 *   node pipeline.mjs --url "https://www.researchgate.net/profile/Ali-Almasood-2" --wait-human
 *
 * No CAPTCHA/auth bypass — headed wait-human for manual unlock; session in .browser-profile.
 */
import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = process.env.RG_POC_OUT_DIR
  ? path.resolve(process.env.RG_POC_OUT_DIR)
  : path.join(__dirname, "output");
const RUN_ID = process.env.RG_POC_RUN_ID || null;

function resolveAutoHeadless(explicitHeadless, explicitHeadedFlag) {
  const env = (
    process.env.RG_POC_HEADLESS ||
    process.env.SCREENSHOT_BROWSER_HEADLESS ||
    ""
  )
    .trim()
    .toLowerCase();
  if (env === "1" || env === "true" || env === "yes" || env === "on") return true;
  if (env === "0" || env === "false" || env === "no" || env === "off") return false;
  if (explicitHeadless) return true;
  if (explicitHeadedFlag) return false;
  if (
    process.platform === "linux" &&
    !(process.env.DISPLAY || "").trim() &&
    !(process.env.WAYLAND_DISPLAY || "").trim()
  ) {
    return true;
  }
  return false;
}

function parseArgs(argv) {
  const out = {
    url: null,
    profile: null,
    headed: true,
    headless: false,
    headedFlag: false,
    headlessFlag: false,
    cleanup: true,
    waitHuman: null,
    waitHumanMs: 5 * 60_000,
  };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--url") out.url = argv[++i];
    if (argv[i] === "--profile") out.profile = argv[++i];
    if (argv[i] === "--headed") {
      out.headed = true;
      out.headless = false;
      out.headedFlag = true;
    }
    if (argv[i] === "--headless") {
      out.headless = true;
      out.headed = false;
      out.headlessFlag = true;
    }
    if (argv[i] === "--cleanup") out.cleanup = true;
    if (argv[i] === "--keep-images") out.cleanup = false;
    if (argv[i] === "--wait-human") out.waitHuman = true;
    if (argv[i] === "--no-wait-human") out.waitHuman = false;
    if (argv[i] === "--wait-human-ms") {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n >= 30_000) out.waitHumanMs = Math.floor(n);
    }
  }
  if (process.env.RG_OCR_CLEANUP === "0" || process.env.RG_OCR_CLEANUP === "false") {
    out.cleanup = false;
  }
  out.headless = resolveAutoHeadless(out.headlessFlag, out.headedFlag);
  out.headed = !out.headless;
  const envWait = (process.env.RG_WAIT_HUMAN || "").trim().toLowerCase();
  if (out.waitHuman == null) {
    if (envWait === "0" || envWait === "false" || envWait === "no") out.waitHuman = false;
    else if (envWait === "1" || envWait === "true" || envWait === "yes") out.waitHuman = true;
    else out.waitHuman = !out.headless;
  }
  return out;
}

function buildUrl(profile) {
  const s = String(profile || "").trim().replace(/^\/+|\/+$/g, "");
  return `https://www.researchgate.net/profile/${encodeURIComponent(s)}`;
}

function extractProfile(url) {
  try {
    const u = new URL(url);
    const m = u.pathname.match(/\/profile\/([^/]+)/i);
    if (m?.[1]) return decodeURIComponent(m[1]);
  } catch {
    // ignore
  }
  return null;
}

async function deleteIfExists(filePath) {
  if (!filePath) return;
  try {
    await unlink(filePath);
  } catch {
    // ignore
  }
}

async function sweepPngDir(dir) {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    await Promise.all(
      entries.map(async (ent) => {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          await sweepPngDir(full);
          return;
        }
        if (/\.(png|jpg|jpeg|webp)$/i.test(ent.name)) await deleteIfExists(full);
      })
    );
  } catch {
    // ignore
  }
}

function parseNumber(raw) {
  const cleaned = String(raw ?? "")
    .replace(/,/g, "")
    .replace(/[^\d.-]/g, "")
    .trim();
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

async function pageBodyText(page) {
  return page.locator("body").innerText().catch(() => "");
}

async function hasProfileMetrics(page) {
  const text = await pageBodyText(page);
  // Some profiles show Research Interest + citations; others only Publications/Reads/Citations.
  if (/Research Interest/i.test(text) && (/Citations/i.test(text) || /h-index/i.test(text))) {
    return true;
  }
  if (/\bCitations\b/i.test(text) && (/\bPublications?\b/i.test(text) || /\bReads?\b/i.test(text))) {
    return true;
  }
  if (/Publications?\s*\(\s*\d+/i.test(text) || /Research\s*\(\s*\d+/i.test(text)) {
    return true;
  }
  return false;
}

async function detectGate(page, httpStatus = 0) {
  const url = page.url();
  const title = await page.title().catch(() => "");
  const text = await pageBodyText(page);
  const blob = `${url}\n${title}\n${text}`.toLowerCase();
  if (httpStatus === 403 || httpStatus === 401 || httpStatus === 429) {
    return { kind: "http_auth", detail: `HTTP ${httpStatus}` };
  }
  if (
    /researchgate verification required|slide right to secure|unusual activity from your device|automated \(bot\) activity|captcha|cloudflare|verify you are human|unusual traffic|just a moment/i.test(
      blob
    )
  ) {
    return {
      kind: "bot_challenge",
      detail: "ResearchGate verification / CAPTCHA (no automated bypass)",
    };
  }
  if (
    (/log\s*in|sign\s*in|create account/.test(blob) &&
      !/Research Interest/i.test(text)) ||
    /\/login|\/signup/i.test(url)
  ) {
    return { kind: "sign_in", detail: "Login wall" };
  }
  return null;
}

async function waitForHuman(page, opts) {
  const { timeoutMs, httpStatus } = opts;
  const deadline = Date.now() + timeoutMs;
  let announced = false;
  while (Date.now() < deadline) {
    if (await hasProfileMetrics(page)) {
      if (announced) console.error("[rg-pipeline] metrics visible — continuing.");
      return true;
    }
    const gate = await detectGate(page, httpStatus);
    if (gate && !announced) {
      announced = true;
      console.error("");
      console.error("══════════════════════════════════════════════════");
      console.error("[rg-pipeline] بوابة حماية / تسجيل دخول — لا نتجاوزها آلياً");
      console.error(`[rg-pipeline] ${gate.kind}: ${gate.detail}`);
      console.error(
        `[rg-pipeline] أكمل التحقق في المتصفح (حد أقصى ${Math.round(timeoutMs / 1000)} ث)…`
      );
      console.error("══════════════════════════════════════════════════");
      console.error("");
    }
    await page.keyboard.press("Escape").catch(() => undefined);
    await page
      .getByRole("button", { name: /Accept|Agree|Got it|Close|Reject/i })
      .first()
      .click({ timeout: 800 })
      .catch(() => undefined);
    await page.waitForTimeout(2000);
  }
  return hasProfileMetrics(page);
}

/** Read a labeled header metric: number above or beside the label. */
async function readLabeledMetric(page, labelRe) {
  const loc = page.getByText(labelRe).first();
  const visible = await loc.isVisible().catch(() => false);
  if (!visible) return null;
  return loc
    .evaluate((el) => {
      const label = (el.textContent || "").trim();
      let node = el;
      for (let i = 0; i < 6 && node; i += 1) {
        const text = String(node.innerText || "")
          .replace(/\u00a0/g, " ")
          .trim();
        const lines = text
          .split(/\n+/)
          .map((l) => l.trim())
          .filter(Boolean);
        // Pattern: value then label on next line (ResearchGate header cards)
        for (let j = 0; j < lines.length; j += 1) {
          if (lines[j].includes(label) || new RegExp(label, "i").test(lines[j])) {
            const prev = lines[j - 1];
            if (prev && /^[\d,.]+$/.test(prev.replace(/\s/g, ""))) {
              return prev.replace(/,/g, "");
            }
            const same = lines[j].match(/^([\d,.]+)\s/);
            if (same) return same[1].replace(/,/g, "");
          }
        }
        const prevEl = el.previousElementSibling?.textContent?.trim();
        if (prevEl && /^[\d,.]+$/.test(prevEl.replace(/\s/g, ""))) {
          return prevEl.replace(/,/g, "");
        }
        node = node.parentElement;
      }
      return null;
    })
    .then(parseNumber)
    .catch(() => null);
}

async function readResearchItemsCount(page) {
  // Tab text like "Research (2)", "Publications 17", or "Publications\n17"
  const tab = page
    .getByRole("tab", { name: /Research|Publications/i })
    .or(page.getByRole("link", { name: /Research|Publications/i }))
    .first();
  const visible = await tab.isVisible().catch(() => false);
  if (visible) {
    const t = await tab.innerText().catch(() => "");
    const m = String(t).match(
      /(?:Research|Publications?)\s*\(?\s*([\d,]+)\s*\)?/i
    );
    if (m) return parseNumber(m[1]);
  }
  const body = await pageBodyText(page);
  const m2 =
    body.match(/\bPublications?\s*\(\s*([\d,]+)\s*\)/i) ||
    body.match(/\bResearch\s*\(\s*([\d,]+)\s*\)/i) ||
    body.match(/([\d,]+)\s*(?:\n|\r\n|\s)+Publications?\b/i);
  return m2 ? parseNumber(m2[1]) : null;
}

function parseMetricsFromBodyText(bodyText) {
  const text = String(bodyText || "").replace(/\u00a0/g, " ");

  const interest =
    text.match(/Research\s*Interest\s*Score\s*[:\s]*([0-9][0-9.,]*)/i)?.[1] ??
    text.match(/Research\s*Interest\s*[:\s]*([0-9][0-9.,]*)/i)?.[1] ??
    text.match(/([0-9][0-9.,]*)\s*(?:\n|\r\n|\s)+Research\s*Interest(?:\s*Score)?\b/i)?.[1] ??
    null;

  // Citations: "Citations 263", "Citations\n263", or "34\nCitations"
  const citations =
    text.match(/Citations\s*[:\s]*([0-9][0-9,]*)/i)?.[1] ??
    text.match(/Citations\s*[\r\n]+([0-9][0-9,]*)/i)?.[1] ??
    text.match(/([0-9][0-9,]*)\s*(?:\n|\r\n|\s)+Citations?\b/i)?.[1] ??
    null;

  const hIndex =
    text.match(/h\s*-?\s*index\s*[:\s]*([0-9][0-9,]*)/i)?.[1] ??
    text.match(/h\s*-?\s*index\s*[\r\n]+([0-9][0-9,]*)/i)?.[1] ??
    text.match(/([0-9][0-9,]*)\s*(?:\n|\r\n|\s)+h-?\s*index\b/i)?.[1] ??
    null;

  const reads =
    text.match(/\bReads?\s*[:\s]*([0-9][0-9,]*)/i)?.[1] ??
    text.match(/([0-9][0-9,]*)\s*(?:\n|\r\n|\s)+Reads?\b/i)?.[1] ??
    null;

  const researchItemsCount =
    text.match(/\bPublications?\s*\(\s*([0-9][0-9,]*)\s*\)/i)?.[1] ??
    text.match(/\bResearch\s*\(\s*([0-9][0-9,]*)\s*\)/i)?.[1] ??
    text.match(/([0-9][0-9,]*)\s*(?:\n|\r\n|\s)+Publications?\b/i)?.[1] ??
    null;

  return {
    researchInterestScore: interest != null ? parseNumber(interest) : null,
    citations: citations != null ? parseNumber(citations) : null,
    hIndex: hIndex != null ? parseNumber(hIndex) : null,
    reads: reads != null ? parseNumber(reads) : null,
    researchItemsCount:
      researchItemsCount != null ? parseNumber(researchItemsCount) : null,
  };
}

/**
 * Scrape publication/research cards from the current page
 * (Featured Research on profile, or Research tab list).
 */
async function scrapeResearchCards(page) {
  return page.evaluate(() => {
    const absUrl = (href) => {
      if (!href) return null;
      try {
        return new URL(href, location.origin).toString();
      } catch {
        return href;
      }
    };
    const parseNum = (raw) => {
      const cleaned = String(raw ?? "")
        .replace(/,/g, "")
        .replace(/[^\d.-]/g, "")
        .trim();
      if (!cleaned) return null;
      const n = Number(cleaned);
      return Number.isFinite(n) && n >= 0 ? n : null;
    };
    const yearFrom = (label) => {
      const m = String(label || "").match(/\b(19|20)\d{2}\b/);
      return m ? Number(m[0]) : null;
    };
    const statFrom = (blob, kind) => {
      const re =
        kind === "reads"
          ? /(\d[\d,]*)\s*Reads?\b/i
          : /(\d[\d,]*)\s*Citations?\b/i;
      const m = String(blob || "").match(re);
      return m ? parseNum(m[1]) : null;
    };

    const titleSelectors = [
      "a[href*='/publication/']",
      ".nova-legacy-v-publication-item__title a",
      "[class*='publication-item'] a[href*='/publication/']",
      "[class*='PublicationItem'] a[href*='/publication/']",
    ];

    /** @type {Map<string, any>} */
    const byKey = new Map();

    const titleLinks = [];
    for (const sel of titleSelectors) {
      document.querySelectorAll(sel).forEach((a) => titleLinks.push(a));
    }

    for (const a of titleLinks) {
      const title = (a.textContent || "").replace(/\s+/g, " ").trim();
      const href = a.getAttribute("href") || "";
      if (!title || title.length < 8) continue;
      if (!/\/publication\//i.test(href) && !/publication/i.test(href)) continue;
      // Skip nav chrome
      if (/^(research|profile|home|login)$/i.test(title)) continue;

      let card =
        a.closest("[class*='publication-item']") ||
        a.closest("[class*='PublicationItem']") ||
        a.closest("li") ||
        a.closest("article") ||
        a.parentElement?.parentElement ||
        a.parentElement;
      // Prefer a block that also mentions Reads/Citations when possible
      for (let i = 0; i < 5 && card; i += 1) {
        const t = card.innerText || "";
        if (/Reads?|Citations?/i.test(t) && t.length < 4000) break;
        card = card.parentElement;
      }
      const blob = String(card?.innerText || a.parentElement?.innerText || "")
        .replace(/\u00a0/g, " ")
        .trim();

      const dateMatch = blob.match(
        /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(19|20)\d{2}\b/i
      );
      const publicationDate = dateMatch ? dateMatch[0] : null;

      const typeMatch = blob.match(
        /\b(Article|Corrigendum|Preprint|Chapter|Conference Paper|Data|Thesis|Book|Poster|Presentation)\b/i
      );

      const authors = [];
      if (card) {
        card
          .querySelectorAll(
            "[class*='person'] a, [class*='author'] a, a[href*='/profile/']"
          )
          .forEach((el) => {
            const n = (el.textContent || "").replace(/\s+/g, " ").trim();
            if (n && n.length > 1 && n.length < 80 && n !== title) authors.push(n);
          });
      }

      let description = null;
      const descEl = card?.querySelector(
        "[class*='description'], [class*='abstract'], p"
      );
      if (descEl) {
        const d = (descEl.textContent || "").replace(/\s+/g, " ").trim();
        if (d && d !== title && d.length > 40 && d.length < 800) description = d;
      }

      const key = title.toLowerCase();
      const prev = byKey.get(key);
      const next = {
        title,
        publicationDate,
        year: yearFrom(publicationDate),
        reads: statFrom(blob, "reads"),
        citations: statFrom(blob, "citations"),
        url: absUrl(href),
        type: typeMatch ? typeMatch[1] : null,
        authors: Array.from(new Set(authors)).slice(0, 12),
        description,
      };
      if (!prev) {
        byKey.set(key, next);
      } else {
        byKey.set(key, {
          ...prev,
          publicationDate: prev.publicationDate || next.publicationDate,
          year: prev.year ?? next.year,
          reads: prev.reads ?? next.reads,
          citations: prev.citations ?? next.citations,
          url: prev.url || next.url,
          type: prev.type || next.type,
          authors: prev.authors.length ? prev.authors : next.authors,
          description: prev.description || next.description,
        });
      }
    }

    return Array.from(byKey.values());
  });
}

async function extractResearchItems(page) {
  // 1) Featured Research (and any cards) on profile overview
  let items = await scrapeResearchCards(page);

  // 2) Open Research / Publications tab for the full list when available
  const researchTab = page
    .getByRole("tab", { name: /Research|Publications/i })
    .or(page.getByRole("link", { name: /Research\s*\(|Publications?\s*\(/i }))
    .or(page.getByText(/^Research\s*\(/i).first())
    .or(page.getByText(/^Publications?\s*\(/i).first())
    .or(page.locator("a[href*='#publications'], a[href*='#research']").first());
  await researchTab.click({ timeout: 6000 }).catch(() => undefined);
  await page.waitForTimeout(2500);
  await page
    .waitForURL(/\/research|\/publications|\/profile\//i, { timeout: 8000 })
    .catch(() => undefined);

  // Load more if present (small profiles usually don't need many clicks)
  for (let i = 0; i < 3; i += 1) {
    const more = page.getByRole("button", {
      name: /Show more|Load more|See all|View more/i,
    });
    const visible = await more.first().isVisible().catch(() => false);
    if (!visible) break;
    await more.first().click({ timeout: 2000 }).catch(() => undefined);
    await page.waitForTimeout(1500);
  }

  const tabItems = await scrapeResearchCards(page);
  const map = new Map();
  for (const it of [...items, ...tabItems]) {
    const key = String(it.title || "")
      .toLowerCase()
      .trim();
    if (!key) continue;
    const prev = map.get(key);
    if (!prev) map.set(key, it);
    else {
      map.set(key, {
        ...prev,
        publicationDate: prev.publicationDate || it.publicationDate,
        year: prev.year ?? it.year,
        reads: prev.reads ?? it.reads,
        citations: prev.citations ?? it.citations,
        url: prev.url || it.url,
        type: prev.type || it.type,
        authors:
          prev.authors?.length > 0 ? prev.authors : it.authors || [],
        description: prev.description || it.description,
      });
    }
  }
  items = Array.from(map.values());

  // Soft cap — very large profiles stay truncated for now
  const MAX = 80;
  const truncated = items.length > MAX;
  return { items: items.slice(0, MAX), itemsTruncated: truncated };
}

async function extractAll(page) {
  const displayName = await page
    .locator("h1")
    .first()
    .innerText()
    .catch(() => null);

  const researchInterestScore = await readLabeledMetric(
    page,
    /Research Interest\s*Score/i
  );
  const citations = await readLabeledMetric(page, /^Citations$/i);
  const hIndex =
    (await readLabeledMetric(page, /^h-index$/i)) ??
    (await readLabeledMetric(page, /h-index/i));
  const reads = await readLabeledMetric(page, /^Reads$/i);
  const researchItemsCount = await readResearchItemsCount(page);

  const bodyText = await pageBodyText(page);
  const fallback = parseMetricsFromBodyText(bodyText);

  const finalResearchInterestScore =
    researchInterestScore ?? fallback.researchInterestScore;
  const finalCitations = citations ?? fallback.citations;
  const finalHIndex = hIndex ?? fallback.hIndex;
  const finalReads = reads ?? fallback.reads;
  const finalResearchItemsCount =
    researchItemsCount ?? fallback.researchItemsCount;
  const { items, itemsTruncated } = await extractResearchItems(page);

  return {
    displayName: displayName?.trim() || null,
    researchInterestScore: finalResearchInterestScore,
    citations: finalCitations,
    hIndex: finalHIndex,
    reads: finalReads,
    researchItemsCount:
      finalResearchItemsCount != null
        ? finalResearchItemsCount
        : items.length > 0
          ? items.length
          : null,
    items,
    itemsTruncated,
  };
}

function countFound(metrics) {
  let n = 0;
  for (const k of [
    "researchInterestScore",
    "citations",
    "hIndex",
    "reads",
    "researchItemsCount",
  ]) {
    if (metrics[k] != null) n += 1;
  }
  if (Array.isArray(metrics.items) && metrics.items.length > 0) n += 1;
  return n;
}

async function main() {
  const started = Date.now();
  const args = parseArgs(process.argv);
  await mkdir(OUT_DIR, { recursive: true });

  let profile = args.profile || null;
  let url = args.url || null;
  if (url) profile = profile || extractProfile(url);
  if (!url && profile) url = buildUrl(profile);
  if (!url) {
    console.log(
      JSON.stringify({
        ok: false,
        stage: "args",
        error: "missing --url or --profile",
      })
    );
    process.exit(1);
  }

  const allow =
    process.env.RG_POC_ALLOW_AUTOMATED === "1" ||
    process.env.RG_POC_ALLOW_AUTOMATED === "true" ||
    process.env.SCOPUS_POC_ALLOW_AUTOMATED === "1";
  if (!allow) {
    console.log(
      JSON.stringify({
        ok: false,
        stage: "policy_gate",
        runId: RUN_ID,
        reason: "Set RG_POC_ALLOW_AUTOMATED=1",
        url,
        profile,
      })
    );
    process.exit(2);
  }

  const { chromium } = await import("playwright");
  const userDataDir = path.join(__dirname, ".browser-profile");
  const preferredChannel =
    process.env.RG_BROWSER_CHANNEL?.trim() ||
    (process.platform === "win32" ? "chrome" : undefined);
  const launchOpts = {
    headless: args.headless,
    viewport: { width: 1440, height: 900 },
    locale: "en-US",
  };
  let channel = preferredChannel;
  let context;
  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      ...launchOpts,
      ...(channel ? { channel } : {}),
    });
  } catch (err) {
    console.error(
      `[rg-pipeline] channel=${channel} unavailable; Chromium fallback (${err instanceof Error ? err.message : err})`
    );
    channel = undefined;
    context = await chromium.launchPersistentContext(userDataDir, launchOpts);
  }
  const page = context.pages()[0] || (await context.newPage());

  const textOnly =
    (process.env.RG_TEXT_ONLY || process.env.SCREENSHOT_TEXT_ONLY || "1")
      .trim()
      .toLowerCase() !== "0" &&
    (process.env.RG_TEXT_ONLY || process.env.SCREENSHOT_TEXT_ONLY || "1")
      .trim()
      .toLowerCase() !== "false";
  let screenshotPath = null;
  try {
    console.error(
      `[rg-pipeline] opening ${url} (headed=${!args.headless}, waitHuman=${args.waitHuman}, channel=${channel || "chromium"}, textOnly=${textOnly})`
    );
    const response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    const status = response?.status() ?? 0;
    await page.waitForTimeout(4000);

    await page.keyboard.press("Escape").catch(() => undefined);
    await page
      .getByRole("button", { name: /Accept|Agree|Got it|Close|Reject all/i })
      .first()
      .click({ timeout: 2500 })
      .catch(() => undefined);

    // Soft retry: reload once and dismiss cookies — some RG 403s clear after
    // the persistent Chrome profile warms up.
    let ready = await hasProfileMetrics(page);
    if (!ready) {
      await page.waitForTimeout(2500);
      await page.reload({ waitUntil: "domcontentloaded", timeout: 60_000 }).catch(() => undefined);
      await page.waitForTimeout(3000);
      ready = await hasProfileMetrics(page);
    }
    if (!ready) {
      if (args.waitHuman && !args.headless) {
        ready = await waitForHuman(page, {
          timeoutMs: args.waitHumanMs,
          httpStatus: status,
        });
      } else {
        const gate = await detectGate(page, status);
        // Keep body text even on soft failures — wrapper may still parse pubs.
        const blockedBody = await pageBodyText(page);
        await writeFile(
          path.join(OUT_DIR, "profile.txt"),
          String(blockedBody || "").slice(0, 200_000),
          "utf8"
        ).catch(() => undefined);
        if (!textOnly) {
          screenshotPath = path.join(
            OUT_DIR,
            `rg-${profile || "unknown"}-${Date.now()}.png`
          );
          await page.screenshot({ path: screenshotPath, fullPage: false });
        }
        // If TXT still has profile markers, mark ok so the wrapper can parse it.
        const softOk =
          /citations?/i.test(blockedBody) &&
          (/publications?/i.test(blockedBody) || /reads?/i.test(blockedBody));
        const result = {
          ok: softOk,
          stage: softOk ? "txt_partial" : "navigation_blocked",
          runId: RUN_ID,
          mode: textOnly ? "text_only" : "screenshot",
          url,
          profile,
          httpStatus: status,
          finalUrl: page.url(),
          gate: gate || { kind: "metrics_missing", detail: "header metrics not found" },
          screenshot: screenshotPath,
          metrics: softOk
            ? {
                displayName: null,
                researchInterestScore: null,
                citations: null,
                hIndex: null,
                reads: null,
                researchItemsCount: null,
                items: [],
                itemsTruncated: false,
              }
            : undefined,
          bodyText: String(blockedBody || "").slice(0, 120_000),
          profileTxt: "profile.txt",
          reason: softOk
            ? "DOM metrics missing but page TXT available for parsing."
            : "Stopped on 403/429/CAPTCHA/auth — no bypass. Re-run headed with --wait-human once.",
          elapsedMs: Date.now() - started,
        };
        await writeFile(
          path.join(OUT_DIR, "pipeline-result.json"),
          JSON.stringify(result, null, 2),
          "utf8"
        );
        console.log(JSON.stringify(result, null, 2));
        if (args.cleanup) await sweepPngDir(OUT_DIR);
        process.exit(softOk ? 0 : 3);
      }
    }

    await page
      .getByText(/Research Interest|Citations|h-index|Publications|Reads/i)
      .first()
      .waitFor({ timeout: args.waitHuman ? 60_000 : 25_000 })
      .catch(() => undefined);

    const metrics = await extractAll(page);
    const found = countFound(metrics);
    ready = found >= 2 || (Array.isArray(metrics.items) && metrics.items.length > 0);

    // Primary artifact: page as TXT (innerText). Wrapper parses this — no OCR.
    const bodyText = await pageBodyText(page);
    // Also dump HTML→link-preserving text for publication URLs when possible.
    const html = await page.content().catch(() => "");
    let richText = String(bodyText || "");
    try {
      // Lightweight inline conversion: keep publication anchors as text <url>
      const OPEN = "\u0002RGURL:";
      const CLOSE = "\u0003";
      const withLinks = String(html || "")
        .replace(/<script[\s\S]*?<\/script>/gi, "\n")
        .replace(/<style[\s\S]*?<\/style>/gi, "\n")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(p|div|tr|li|h\d|section|article)>/gi, "\n")
        .replace(
          /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
          (_m, href, inner) => {
            const t = String(inner || "")
              .replace(/<[^>]+>/g, " ")
              .replace(/\s+/g, " ")
              .trim();
            let u = String(href || "").trim();
            if (u.startsWith("/")) u = `https://www.researchgate.net${u}`;
            const token = `${OPEN}${u}${CLOSE}`;
            return t ? `${t} ${token}` : token;
          }
        )
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(new RegExp(`${OPEN}([^${CLOSE}]+)${CLOSE}`, "g"), "<$1>")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      if (withLinks.length > richText.length) richText = withLinks;
    } catch {
      // keep bodyText
    }

    const txtPath = path.join(OUT_DIR, "profile.txt");
    await writeFile(txtPath, richText.slice(0, 200_000), "utf8");

    if (!textOnly) {
      screenshotPath = path.join(
        OUT_DIR,
        `rg-${profile || "unknown"}-${Date.now()}.png`
      );
      await page.screenshot({ path: screenshotPath, fullPage: false });
    }

    const result = {
      ok: ready,
      stage: ready ? "complete" : "partial",
      runId: RUN_ID,
      mode: textOnly ? "text_only" : "screenshot",
      url,
      profile,
      finalUrl: page.url(),
      screenshot: { path: screenshotPath },
      metrics,
      bodyText: richText.slice(0, 120_000),
      profileTxt: "profile.txt",
      foundFields: found,
      elapsedMs: Date.now() - started,
    };

    await writeFile(
      path.join(OUT_DIR, "pipeline-result.json"),
      JSON.stringify(
        {
          ...result,
          screenshot: { path: args.cleanup ? null : screenshotPath },
        },
        null,
        2
      ),
      "utf8"
    );
    // Keep stdout compact (bodyText stays on disk for TXT enrichment).
    const { bodyText: _bodyText, ...stdoutResult } = result;
    console.log(JSON.stringify(stdoutResult, null, 2));
    if (args.cleanup) {
      await deleteIfExists(screenshotPath);
      await sweepPngDir(OUT_DIR);
    }
    process.exit(ready ? 0 : 4);
  } finally {
    await context.close();
  }
}

main().catch(async (err) => {
  const payload = {
    ok: false,
    stage: "fatal",
    runId: RUN_ID,
    error: err instanceof Error ? err.message : String(err),
  };
  try {
    await mkdir(OUT_DIR, { recursive: true });
    await writeFile(
      path.join(OUT_DIR, "pipeline-result.json"),
      JSON.stringify(payload, null, 2),
      "utf8"
    );
    console.log(JSON.stringify(payload));
  } catch {
    console.error(JSON.stringify(payload));
  }
  process.exit(1);
});
