/**
 * WoS author Metrics capture (DOM-first), same lifecycle idea as Scopus PoC.
 *
 * Usage:
 *   $env:WOS_POC_ALLOW_AUTOMATED='1'; node pipeline.mjs --authorId 3597319
 *   node pipeline.mjs --url "https://www.webofscience.com/wos/author/record/MIT-7472-2025"
 *
 * Protection (hCaptcha / Cloudflare / Sign in): we NEVER bypass.
 * In headed mode the script waits for YOU to solve it, then continues.
 * Cookies stay in .browser-profile so later runs usually skip the gate.
 *
 * Default: headed browser, delete PNGs after extraction (--keep-images to retain).
 */
import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, "output");

function parseArgs(argv) {
  const out = {
    url: null,
    authorId: null,
    headed: true,
    headless: false,
    cleanup: true,
    waitHuman: null, // null = auto (headed → yes)
    waitHumanMs: 5 * 60_000,
  };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--url") out.url = argv[++i];
    if (argv[i] === "--authorId") out.authorId = argv[++i];
    if (argv[i] === "--headed") out.headed = true;
    if (argv[i] === "--headless") {
      out.headless = true;
      out.headed = false;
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
  if (
    process.env.WOS_OCR_CLEANUP === "0" ||
    process.env.WOS_OCR_CLEANUP === "false"
  ) {
    out.cleanup = false;
  }
  const envWait = (process.env.WOS_WAIT_HUMAN || "").trim().toLowerCase();
  if (out.waitHuman == null) {
    if (envWait === "0" || envWait === "false" || envWait === "no") {
      out.waitHuman = false;
    } else if (envWait === "1" || envWait === "true" || envWait === "yes") {
      out.waitHuman = true;
    } else {
      out.waitHuman = !out.headless;
    }
  }
  const envMs = Number(process.env.WOS_WAIT_HUMAN_MS);
  if (Number.isFinite(envMs) && envMs >= 30_000) {
    out.waitHumanMs = Math.floor(envMs);
  }
  return out;
}

function buildUrl(authorId) {
  const id = String(authorId || "").trim();
  if (/^[A-Z]-\d{4}-\d{4}$/i.test(id)) {
    return `https://www.webofscience.com/wos/author/rid/${encodeURIComponent(id.toUpperCase())}`;
  }
  return `https://www.webofscience.com/wos/author/record/${encodeURIComponent(id)}`;
}

function extractAuthorId(url) {
  try {
    const u = new URL(url);
    const record = u.pathname.match(/\/author\/record\/([^/]+)/i);
    if (record?.[1]) return decodeURIComponent(record[1]);
    const rid = u.pathname.match(/\/rid\/([^/]+)/i);
    if (rid?.[1]) return decodeURIComponent(rid[1]);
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

function parseIntSafe(raw) {
  const cleaned = String(raw ?? "")
    .replace(/,/g, "")
    .replace(/[^\d-]/g, "")
    .trim();
  if (!cleaned || cleaned === "-") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 && Number.isInteger(n) ? n : null;
}

/** Profile summary: number typically left of / before the label in the same row. */
async function readSummaryMetric(page, label) {
  const loc = page.getByText(label, { exact: true }).first();
  const visible = await loc.isVisible().catch(() => false);
  if (!visible) return null;
  return loc.evaluate((el) => {
    const row =
      el.closest("[class*='summary'], li, tr, div") || el.parentElement;
    const text = String(row?.innerText || el.parentElement?.innerText || "")
      .replace(/\u00a0/g, " ")
      .trim();
    // Prefer leading integer on the same row as the label.
    const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (line.includes(el.textContent?.trim() || "___")) {
        const m = line.match(/^(\d[\d,]*)\b/) || line.match(/\b(\d[\d,]*)\b/);
        if (m) return m[1].replace(/,/g, "");
      }
    }
    const prev = el.previousElementSibling?.textContent?.trim();
    if (prev && /^\d[\d,]*$/.test(prev)) return prev.replace(/,/g, "");
    return null;
  }).then(parseIntSafe);
}

/** Core metrics: large number above the label. */
async function readCoreMetric(page, label) {
  const loc = page.getByText(label, { exact: true }).first();
  const visible = await loc.isVisible().catch(() => false);
  if (!visible) {
    // Some labels wrap / soft-break.
    const soft = page.getByText(new RegExp(`^${label.replace(/[()]/g, "\\$&")}$`, "i")).first();
    const ok = await soft.isVisible().catch(() => false);
    if (!ok) return null;
    return readCoreFromLocator(soft);
  }
  return readCoreFromLocator(loc);
}

async function readCoreFromLocator(loc) {
  return loc
    .evaluate((el) => {
      let node = el;
      for (let i = 0; i < 5 && node; i += 1) {
        const text = String(node.innerText || "")
          .replace(/\u00a0/g, " ")
          .trim();
        const lines = text
          .split(/\n+/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length >= 2 && /^\d[\d,]*$/.test(lines[0].replace(/,/g, ""))) {
          return lines[0].replace(/,/g, "");
        }
        // number may be previous sibling
        const prev = el.previousElementSibling?.textContent?.trim();
        if (prev && /^\d[\d,]*$/.test(prev.replace(/,/g, ""))) {
          return prev.replace(/,/g, "");
        }
        node = node.parentElement;
      }
      return null;
    })
    .then(parseIntSafe);
}

async function extractAllMetrics(page) {
  const profileSummary = {
    totalDocuments: await readSummaryMetric(page, "Total documents"),
    publicationsIndexedInWos: await readSummaryMetric(
      page,
      "Publications indexed in Web of Science"
    ),
    coreCollectionPublications: await readSummaryMetric(
      page,
      "Web of Science Core Collection publications"
    ),
    preprints: await readSummaryMetric(page, "Preprints"),
    dissertationsOrTheses: await readSummaryMetric(
      page,
      "Dissertations or Theses"
    ),
    nonIndexedPublications: await readSummaryMetric(
      page,
      "Non-indexed publications"
    ),
    verifiedPeerReviews: await readSummaryMetric(page, "Verified peer reviews"),
    verifiedEditorRecords: await readSummaryMetric(
      page,
      "Verified editor records"
    ),
    awardedGrants: await readSummaryMetric(page, "Awarded grants"),
  };

  const core = {
    hIndex: await readCoreMetric(page, "H-Index"),
    publications: await readCoreMetric(page, "Publications"),
    sumTimesCited: await readCoreMetric(page, "Sum of Times Cited"),
    citingArticles: await readCoreMetric(page, "Citing Articles"),
    sumTimesCitedWithoutSelf: await readCoreMetric(
      page,
      "Sum of Times Cited (without self-citations)"
    ),
    citingArticlesWithoutSelf: await readCoreMetric(
      page,
      "Citing Articles (without self-citations)"
    ),
    sumTimesCitedByPatents: await readCoreMetric(
      page,
      "Sum of Times Cited by Patents"
    ),
    citingPatents: await readCoreMetric(page, "Citing Patents"),
    sumTimesCitedByPolicy: await readCoreMetric(
      page,
      "Sum of Times Cited by Policy"
    ),
    citingPolicyDocuments: await readCoreMetric(
      page,
      "Citing Policy Documents"
    ),
  };

  const header = await page
    .evaluate(() => {
      const text = String(document.body?.innerText || "");
      const name =
        document.querySelector("h1")?.textContent?.trim() ||
        document
          .querySelector("[class*='author-name'], [data-testid*='author']")
          ?.textContent?.trim() ||
        null;
      const rid =
        text.match(/ResearcherID\s*([A-Z]{2,}[A-Z0-9]*-\d{3,}-\d{3,})/i)?.[1] ||
        null;
      const orcid =
        text.match(/orcid\.org\/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i)?.[1] || null;
      const affMatch = text.match(
        /((?:University|College|Institute|Hospital)[^\n]{0,120})/i
      );
      return {
        displayName: name,
        affiliation: affMatch?.[1]?.replace(/\s+/g, " ").trim() || null,
        researcherId: rid,
        orcid,
      };
    })
    .catch(() => ({
      displayName: null,
      affiliation: null,
      researcherId: null,
      orcid: null,
    }));

  return { ...header, profileSummary, core };
}

async function extractDocuments(page) {
  return page
    .evaluate(() => {
      const DOC_TYPES =
        /^(Published Erratum|Article|Review|Editorial|Letter|Meeting Abstract|Proceeding Paper|Book Chapter|Early Access|Correction|Corrigendum|Data Paper|Retracted Publication)$/i;
      const docs = [];
      const cards = Array.from(
        document.querySelectorAll(
          "[class*='document'], [class*='publication'], article, li"
        )
      );
      for (const card of cards) {
        if (docs.length >= 100) break;
        const text = String(card.innerText || "")
          .replace(/\u00a0/g, " ")
          .trim();
        if (!text || text.length < 40) continue;
        const lines = text
          .split(/\n+/)
          .map((l) => l.replace(/\s+/g, " ").trim())
          .filter(Boolean);
        if (!lines.length) continue;
        let type = null;
        let start = 0;
        if (DOC_TYPES.test(lines[0])) {
          type = lines[0];
          start = 1;
        }
        const title = lines[start] || "";
        if (!title || title.length < 12) continue;
        if (/^(Author Position|Filters|Sort by|Documents|Peer Review)/i.test(title)) {
          continue;
        }
        let authors = null;
        let venue = null;
        let publicationDate = null;
        let year = null;
        let referencesCount = null;
        for (let i = start + 1; i < lines.length; i += 1) {
          const line = lines[i];
          if (/^\d+\s*References?$/i.test(line)) {
            referencesCount = Number(line.replace(/[^\d]/g, "")) || null;
            continue;
          }
          const dm = line.match(/^((?:19|20)\d{2})(?:-[A-Za-z]{3}-\d{2})?$/);
          if (dm) {
            publicationDate = line;
            year = Number(dm[1]);
            continue;
          }
          if (
            !authors &&
            (line.includes(";") || /\band\b/i.test(line)) &&
            line.length < 400
          ) {
            authors = line;
            continue;
          }
          if (!venue && line.length > 3 && line.length < 300 && !DOC_TYPES.test(line)) {
            venue = line;
          }
        }
        const link = card.querySelector("a[href*='/wos/'], a[href*='full-record']");
        docs.push({
          title,
          authors,
          venue,
          year,
          publicationDate,
          type,
          url: link?.href || null,
          referencesCount,
        });
      }
      // Deduplicate by title
      const seen = new Set();
      return docs.filter((d) => {
        const key = d.title.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    })
    .catch(() => []);
}

function countFound(metrics) {
  let n = 0;
  for (const group of [metrics.profileSummary, metrics.core]) {
    for (const v of Object.values(group)) {
      if (v != null) n += 1;
    }
  }
  return n;
}

async function pageBodyText(page) {
  return page.locator("body").innerText().catch(() => "");
}

async function hasMetricsContent(page) {
  const text = await pageBodyText(page);
  return (
    /Total documents/i.test(text) &&
    (/H-Index/i.test(text) || /Profile summary/i.test(text))
  );
}

async function detectHumanGate(page, httpStatus = 0) {
  const url = page.url();
  const title = await page.title().catch(() => "");
  const text = await pageBodyText(page);
  const lower = `${url}\n${title}\n${text}`.toLowerCase();

  if (httpStatus === 403 || httpStatus === 401) {
    return { kind: "http_auth", detail: `HTTP ${httpStatus}` };
  }
  if (
    /hcaptcha|newassets\.hcaptcha|cf-challenge|challenges\.cloudflare|turnstile/i.test(
      lower
    ) ||
    /attention required|verify you are human|just a moment|checking your browser|unusual traffic|please verify/i.test(
      lower
    )
  ) {
    return { kind: "bot_challenge", detail: "CAPTCHA / Cloudflare challenge" };
  }
  if (
    (/sign\s*in|log\s*in|institution/.test(lower) &&
      !/Total documents|H-Index|Profile summary/i.test(text)) ||
    /\/signin|\/login|\/authenticate/i.test(url)
  ) {
    return { kind: "sign_in", detail: "Sign-in / institutional login required" };
  }
  if (
    /You are accessing a free view/i.test(text) &&
    !/Total documents|H-Index|Profile summary/i.test(text)
  ) {
    return { kind: "free_view_empty", detail: "Free view without Metrics" };
  }
  return null;
}

/**
 * Pause for the operator to solve CAPTCHA / sign in. No automation of the gate.
 * Returns true if Metrics became visible within the deadline.
 */
async function waitForHumanToClearGate(page, opts) {
  const { timeoutMs, httpStatus } = opts;
  const deadline = Date.now() + timeoutMs;
  let announced = false;

  while (Date.now() < deadline) {
    if (await hasMetricsContent(page)) {
      if (announced) {
        console.error(
          "[wos-pipeline] Metrics visible — continuing extraction."
        );
      }
      return true;
    }

    const gate = await detectHumanGate(page, httpStatus);
    if (gate && !announced) {
      announced = true;
      console.error("");
      console.error("══════════════════════════════════════════════════");
      console.error("[wos-pipeline] بوابة حماية / تسجيل دخول — لا نتجاوزها آلياً");
      console.error(`[wos-pipeline] النوع: ${gate.kind} (${gate.detail})`);
      console.error(
        "[wos-pipeline] في نافذة المتصفح: أكمل التحقق أو سجّل الدخول المؤسسي."
      );
      console.error(
        `[wos-pipeline] أنتظر حتى تظهر Metrics (حد أقصى ${Math.round(timeoutMs / 1000)} ثانية)…`
      );
      console.error("══════════════════════════════════════════════════");
      console.error("");
    }

    // Soft dismiss cookie banners while waiting (never touch CAPTCHA widgets).
    await page.keyboard.press("Escape").catch(() => undefined);
    await page
      .getByRole("button", { name: /Accept|Agree|Got it|Close/i })
      .first()
      .click({ timeout: 800 })
      .catch(() => undefined);

    await page.waitForTimeout(2000);
  }

  return hasMetricsContent(page);
}

async function main() {
  const started = Date.now();
  const args = parseArgs(process.argv);
  await mkdir(OUT_DIR, { recursive: true });

  let authorId = args.authorId || null;
  let url = args.url || null;
  if (url) authorId = authorId || extractAuthorId(url);
  if (!url && authorId) url = buildUrl(authorId);
  if (!url) {
    console.log(
      JSON.stringify({ ok: false, stage: "args", error: "missing --url or --authorId" })
    );
    process.exit(1);
  }

  const allow =
    process.env.WOS_POC_ALLOW_AUTOMATED === "1" ||
    process.env.WOS_POC_ALLOW_AUTOMATED === "true" ||
    process.env.SCOPUS_POC_ALLOW_AUTOMATED === "1";
  if (!allow) {
    console.log(
      JSON.stringify({
        ok: false,
        stage: "policy_gate",
        reason: "Set WOS_POC_ALLOW_AUTOMATED=1",
        url,
        authorId,
      })
    );
    process.exit(2);
  }

  const { chromium } = await import("playwright");
  // Persistent profile so CAPTCHA / institutional Sign In cookies reuse across runs.
  const userDataDir = path.join(__dirname, ".browser-profile");
  // Prefer installed Chrome/Edge — less often challenged than stock Chromium.
  const preferredChannel =
    process.env.WOS_BROWSER_CHANNEL?.trim() ||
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
    if (!channel) throw err;
    console.error(
      `[wos-pipeline] channel=${channel} unavailable (${err instanceof Error ? err.message : err}); falling back to Chromium`
    );
    channel = undefined;
    context = await chromium.launchPersistentContext(userDataDir, launchOpts);
  }
  const page = context.pages()[0] || (await context.newPage());

  let screenshotPath = null;
  let metrics = null;

  try {
    console.error(
      `[wos-pipeline] opening ${url} (headed=${!args.headless}, waitHuman=${args.waitHuman}, channel=${channel || "chromium"})`
    );
    const response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    const status = response?.status() ?? 0;
    // SPA transfer URLs need time to settle into author/record + Metrics.
    await page.waitForTimeout(4000);
    await page
      .waitForURL(/author\/(record|rid)\//i, { timeout: 20_000 })
      .catch(() => undefined);
    await page.waitForTimeout(2000);

    // Cookies / banners (never interact with CAPTCHA widgets)
    await page.keyboard.press("Escape").catch(() => undefined);
    await page
      .getByRole("button", { name: /Accept|Agree|Got it|Close/i })
      .first()
      .click({ timeout: 2500 })
      .catch(() => undefined);

    // If challenge / login / empty free-view: wait for the human (headed), else stop.
    let ready = await hasMetricsContent(page);
    if (!ready) {
      const gate = await detectHumanGate(page, status);
      if (args.waitHuman && !args.headless) {
        ready = await waitForHumanToClearGate(page, {
          timeoutMs: args.waitHumanMs,
          httpStatus: status,
        });
      } else if (gate || !ready) {
        screenshotPath = path.join(
          OUT_DIR,
          `wos-metrics-${authorId || "unknown"}-${Date.now()}.png`
        );
        await page.screenshot({ path: screenshotPath, fullPage: false });
        const bodyText = await pageBodyText(page);
        const result = {
          ok: false,
          stage: "navigation_blocked",
          url,
          authorId,
          httpStatus: status,
          finalUrl: page.url(),
          gate: gate || {
            kind: "metrics_missing",
            detail: "Metrics section not found",
          },
          bodyText,
          screenshot: screenshotPath,
          reason:
            "Stopped on auth/CAPTCHA/free-view — no bypass. Re-run headed with --wait-human once to unlock .browser-profile.",
          elapsedMs: Date.now() - started,
        };
        await writeFile(
          path.join(OUT_DIR, "pipeline-result.json"),
          JSON.stringify(result, null, 2),
          "utf8"
        );
        console.log(JSON.stringify(result, null, 2));
        if (args.cleanup) await sweepPngDir(OUT_DIR);
        process.exit(3);
      }
    }

    // Navigate to Metrics tab if needed
    if (!(await hasMetricsContent(page))) {
      const metricsTab = page
        .getByRole("tab", { name: /^Metrics$/i })
        .or(page.getByRole("link", { name: /^Metrics$/i }))
        .or(page.getByText(/^Metrics$/i).first());
      await metricsTab.click({ timeout: 8000 }).catch(() => undefined);
      await page.waitForTimeout(2500);
    }

    await page
      .getByText(/Profile summary|H-Index|Total documents/i)
      .first()
      .waitFor({ timeout: args.waitHuman ? 60_000 : 25_000 })
      .catch(() => undefined);

    ready = await hasMetricsContent(page);
    screenshotPath = path.join(
      OUT_DIR,
      `wos-metrics-${authorId || "unknown"}-${Date.now()}.png`
    );
    await page.screenshot({ path: screenshotPath, fullPage: false });

    if (!ready) {
      const gate =
        (await detectHumanGate(page, status)) || {
          kind: "metrics_missing",
          detail: "Metrics section not found",
        };
      const result = {
        ok: false,
        stage: "navigation_blocked",
        url,
        authorId,
        httpStatus: status,
        finalUrl: page.url(),
        gate,
        screenshot: screenshotPath,
        reason:
          "Metrics still unavailable after wait — no bypass attempted",
        elapsedMs: Date.now() - started,
      };
      await writeFile(
        path.join(OUT_DIR, "pipeline-result.json"),
        JSON.stringify(result, null, 2),
        "utf8"
      );
      console.log(JSON.stringify(result, null, 2));
      if (args.cleanup) await sweepPngDir(OUT_DIR);
      process.exit(3);
    }

    metrics = await extractAllMetrics(page);
    const documents = await extractDocuments(page);
    metrics.documents = documents;
    metrics.documentsTruncated = /Sign In or Register to view more/i.test(
      await pageBodyText(page)
    );
    const bodyText = await pageBodyText(page);
    const found = countFound(metrics);
    const result = {
      ok: found >= 3 || documents.length > 0,
      stage: found >= 3 ? "complete" : "partial",
      url,
      authorId,
      finalUrl: page.url(),
      screenshot: { path: screenshotPath },
      metrics,
      documents,
      bodyText,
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
    console.log(JSON.stringify(result, null, 2));
    if (args.cleanup) {
      await deleteIfExists(screenshotPath);
      await sweepPngDir(OUT_DIR);
    }
    process.exit(found >= 3 || documents.length > 0 ? 0 : 4);
  } finally {
    await context.close();
  }
}

main().catch(async (err) => {
  const payload = {
    ok: false,
    stage: "fatal",
    error: err instanceof Error ? err.message : String(err),
  };
  try {
    await mkdir(OUT_DIR, { recursive: true });
    await writeFile(
      path.join(OUT_DIR, "pipeline-result.json"),
      JSON.stringify(payload, null, 2),
      "utf8"
    );
  } catch {
    // ignore
  }
  console.error(JSON.stringify(payload));
  process.exit(1);
});
