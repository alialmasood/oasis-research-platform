/**
 * Google Scholar citations profile capture (DOM-first).
 *
 * Metrics: Citations / h-index / i10-index (All + Since …)
 * Chart: citations by year
 * Table: TITLE / CITED BY / YEAR (+ authors, venue)
 *
 * Usage:
 *   $env:GS_POC_ALLOW_AUTOMATED='1'; node pipeline.mjs --user NpZtww0AAAAJ
 *   node pipeline.mjs --url "https://scholar.google.com/citations?user=NpZtww0AAAAJ&hl=en" --wait-human
 *
 * No CAPTCHA bypass — headed --wait-human for manual unlock; session in .browser-profile.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, open, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = process.env.GS_POC_OUT_DIR
  ? path.resolve(process.env.GS_POC_OUT_DIR)
  : path.join(__dirname, "output");
const RUN_ID = process.env.GS_POC_RUN_ID || null;
const PROFILE_DIR = path.join(__dirname, ".browser-profile");
const PROFILE_LOCK = `${PROFILE_DIR}.lock`;
const MAX_PIPELINE_MS = 180_000;

function isBlockedScholarBrowserUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return true;
  }
  if (url.protocol === "about:" || url.protocol === "data:" || url.protocol === "blob:") {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return true;
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "::1" ||
    host === "metadata.google.internal"
  ) {
    return true;
  }
  const match = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return false;
  const a = Number(match[1]);
  const b = Number(match[2]);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31)
  );
}

function listProcessTable() {
  if (process.platform === "win32") return [];
  try {
    const out = execFileSync("ps", ["-eo", "pid=,ppid=,args="], { encoding: "utf8" });
    return out
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const matched = line.match(/^(\d+)\s+(\d+)\s+(.*)$/);
        if (!matched) return null;
        return { pid: Number(matched[1]), ppid: Number(matched[2]), args: matched[3] || "" };
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

function reapPipelineBrowsers() {
  console.error("[gs-pipeline] cleanup_begin");
  if (process.platform === "win32") {
    console.error("[gs-pipeline] cleanup_done");
    return;
  }
  const marker = PROFILE_DIR.replace(/\\/g, "/");
  const rows = listProcessTable();
  const mine = new Set([process.pid]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const row of rows) {
      if (mine.has(row.ppid) && !mine.has(row.pid)) {
        mine.add(row.pid);
        grew = true;
      }
    }
  }
  for (const row of rows) {
    if (row.args.replace(/\\/g, "/").includes(marker)) mine.add(row.pid);
  }
  mine.delete(process.pid);
  for (const pid of mine) {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      // ignore
    }
  }
  for (const pid of mine) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // ignore
    }
  }
  console.error(`[gs-pipeline] cleanup_done leftover=${mine.size}`);
}

async function acquireProfileLock() {
  await mkdir(PROFILE_DIR, { recursive: true });
  try {
    const handle = await open(PROFILE_LOCK, "wx");
    await handle.writeFile(`${process.pid}-${Date.now()}`, "utf8");
    await handle.close();
    return;
  } catch {
    // lock exists
  }
  try {
    const raw = await readFile(PROFILE_LOCK, "utf8");
    const ownerPid = Number(String(raw).split("-")[0]);
    let alive = false;
    if (Number.isFinite(ownerPid) && ownerPid > 0) {
      try {
        process.kill(ownerPid, 0);
        alive = true;
      } catch {
        alive = false;
      }
    }
    if (alive) throw new Error("scholar_browser_busy");
    await writeFile(PROFILE_LOCK, `${process.pid}-${Date.now()}`, "utf8");
  } catch (err) {
    if (err instanceof Error && err.message === "scholar_browser_busy") throw err;
    throw new Error("scholar_browser_busy");
  }
}

async function releaseProfileLock() {
  await unlink(PROFILE_LOCK).catch(() => undefined);
}

function resolveAutoHeadless(explicitHeadless, explicitHeadedFlag) {
  const env = (
    process.env.GS_POC_HEADLESS ||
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
    user: null,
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
    if (argv[i] === "--user") out.user = argv[++i];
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
  if (process.env.GS_OCR_CLEANUP === "0" || process.env.GS_OCR_CLEANUP === "false") {
    out.cleanup = false;
  }
  out.headless = resolveAutoHeadless(out.headlessFlag, out.headedFlag);
  out.headed = !out.headless;
  const envWait = (process.env.GS_WAIT_HUMAN || "").trim().toLowerCase();
  if (out.waitHuman == null) {
    if (envWait === "0" || envWait === "false" || envWait === "no") out.waitHuman = false;
    else if (envWait === "1" || envWait === "true" || envWait === "yes") out.waitHuman = true;
    else out.waitHuman = !out.headless;
  }
  return out;
}

function buildUrl(userId) {
  const id = String(userId || "").trim();
  return `https://scholar.google.com/citations?user=${encodeURIComponent(id)}&hl=en&pagesize=100`;
}

function extractUser(url) {
  try {
    const u = new URL(url);
    return u.searchParams.get("user");
  } catch {
    return null;
  }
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

async function pageBodyText(page) {
  return page.locator("body").innerText().catch(() => "");
}

/** The profile header or metrics table — never plain text, which gate pages share. */
async function hasScholarContent(page) {
  return page
    .evaluate(() =>
      Boolean(document.querySelector("#gsc_prf_in, #gsc_rsb_st"))
    )
    .catch(() => false);
}

/**
 * Google may first serve a short "enable JavaScript" page that reloads itself.
 * Stop early only on a real CAPTCHA; anything else gets the full time to load.
 */
async function waitForProfile(page, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await hasScholarContent(page)) return true;
    if ((await detectGate(page))?.kind === "bot_challenge") return false;
    await page.waitForTimeout(500);
  }
  return hasScholarContent(page);
}

async function detectGate(page, httpStatus = 0) {
  const url = page.url();
  const title = await page.title().catch(() => "");
  const text = await pageBodyText(page);
  const blob = `${url}\n${title}\n${text}`.toLowerCase();
  if (httpStatus === 403 || httpStatus === 401 || httpStatus === 429) {
    return { kind: "http_auth", detail: `HTTP ${httpStatus}` };
  }
  // Not a bare "sorry": every normal Scholar page contains that word.
  if (
    /\/sorry\/|captcha|unusual traffic|not a robot/i.test(
      blob
    )
  ) {
    return { kind: "bot_challenge", detail: "CAPTCHA / unusual traffic" };
  }
  // Every Scholar page has a "Sign in" link; only the login site itself is a wall.
  if (/^https:\/\/accounts\.google\./i.test(url)) {
    return { kind: "sign_in", detail: "Login wall" };
  }
  return null;
}

async function waitForHuman(page, opts) {
  const { timeoutMs, httpStatus } = opts;
  const deadline = Date.now() + timeoutMs;
  let announced = false;
  while (Date.now() < deadline) {
    if (await hasScholarContent(page)) {
      if (announced) console.error("[gs-pipeline] content visible — continuing.");
      return true;
    }
    const gate = await detectGate(page, httpStatus);
    if (gate && !announced) {
      announced = true;
      console.error("");
      console.error("══════════════════════════════════════════════════");
      console.error("[gs-pipeline] بوابة حماية — لا نتجاوزها آلياً");
      console.error(`[gs-pipeline] ${gate.kind}: ${gate.detail}`);
      console.error(
        `[gs-pipeline] أكمل التحقق في المتصفح (حد أقصى ${Math.round(timeoutMs / 1000)} ث)…`
      );
      console.error("══════════════════════════════════════════════════");
      console.error("");
    }
    await page.waitForTimeout(2000);
  }
  return hasScholarContent(page);
}

async function clickShowMore(page, maxClicks = 25) {
  for (let i = 0; i < maxClicks; i += 1) {
    const btn = page.locator("#gsc_bpf_more, button#gsc_bpf_more").first();
    const visible = await btn.isVisible().catch(() => false);
    if (!visible) break;
    const disabled = await btn.isDisabled().catch(() => true);
    if (disabled) break;
    await btn.click({ timeout: 3000 }).catch(() => undefined);
    await page.waitForTimeout(900);
  }
}

async function extractAll(page) {
  return page.evaluate(() => {
    const parseIntSafe = (raw) => {
      const cleaned = String(raw ?? "")
        .replace(/,/g, "")
        .replace(/[^\d-]/g, "")
        .trim();
      if (!cleaned) return null;
      const n = Number(cleaned);
      return Number.isFinite(n) && n >= 0 ? n : null;
    };
    const absUrl = (href) => {
      if (!href) return null;
      try {
        return new URL(href, location.origin).toString();
      } catch {
        return href;
      }
    };

    const displayName =
      document.querySelector("#gsc_prf_in")?.textContent?.trim() ||
      document.querySelector("#gsc_prf_in a")?.textContent?.trim() ||
      null;

    const affiliation =
      document.querySelector(".gsc_prf_il")?.textContent?.trim() || null;

    let verifiedEmail = null;
    const profileBlock = document.querySelector("#gsc_prf_i, #gsc_prf_w");
    const profileText = profileBlock?.innerText || document.body?.innerText || "";
    const vem = profileText.match(/Verified email at\s+([a-z0-9.-]+\.[a-z]{2,})/i);
    if (vem) verifiedEmail = vem[1];

    const interests = Array.from(document.querySelectorAll("#gsc_prf_int a"))
      .map((a) => (a.textContent || "").trim())
      .filter(Boolean);

    // Cited by table: rows Citations / h-index / i10-index × All / Recent
    let citationsAll = null;
    let citationsRecent = null;
    let hIndexAll = null;
    let hIndexRecent = null;
    let i10IndexAll = null;
    let i10IndexRecent = null;

    const rows = document.querySelectorAll("#gsc_rsb_st tbody tr");
    rows.forEach((tr, rowIndex) => {
      const label = (
        tr.querySelector(".gsc_rsb_st_lbl, td")?.textContent || ""
      )
        .trim()
        .toLowerCase();
      const cells = Array.from(tr.querySelectorAll(".gsc_rsb_std, td")).map(
        (td) => parseIntSafe(td.textContent)
      );
      // Typical: [labelCell?, all, recent] — prefer .gsc_rsb_std only
      const nums = Array.from(tr.querySelectorAll(".gsc_rsb_std")).map((td) =>
        parseIntSafe(td.textContent)
      );
      const all = nums[0] ?? cells.find((n) => n != null) ?? null;
      const recent = nums[1] ?? null;
      // Row order is fixed; it covers pages shown in another language.
      if (/citation/.test(label) || (rowIndex === 0 && !/index/.test(label))) {
        citationsAll = all;
        citationsRecent = recent;
      } else if (
        /h-index|h index/.test(label) ||
        (rowIndex === 1 && !/i10/.test(label))
      ) {
        hIndexAll = all;
        hIndexRecent = recent;
      } else if (/i10/.test(label) || rowIndex === 2) {
        i10IndexAll = all;
        i10IndexRecent = recent;
      }
    });

    // Fallback: parse metrics from body text (layout-independent)
    // This is important on mobile where DOM selectors can break.
    const bodyText = (document.body?.innerText || "").replace(/\u00a0/g, " ");
    if (citationsAll == null) {
      const m = bodyText.match(/Cited by\s*([0-9][0-9,]*)/i);
      if (m) citationsAll = parseIntSafe(m[1]);
    }
    if (hIndexAll == null) {
      const m = bodyText.match(/h[-\s]?index\s*([0-9][0-9,]*)/i);
      if (m) hIndexAll = parseIntSafe(m[1]);
    }
    if (i10IndexAll == null) {
      const m = bodyText.match(/i10[-\s]?index\s*([0-9][0-9,]*)/i);
      if (m) i10IndexAll = parseIntSafe(m[1]);
    }

    // Citations by year from graph bars / tooltips
    const citationsByYear = {};
    document.querySelectorAll("#gsc_rsb_cit .gsc_g_t, #gsc_rsb_cit a.gsc_g_a").forEach(
      (el) => {
        // Year labels
      }
    );
    // Scholar graph: spans with style height + year text nearby
    const yearLabels = Array.from(
      document.querySelectorAll("#gsc_rsb_cit .gsc_g_t")
    ).map((el) => (el.textContent || "").trim());
    const bars = Array.from(
      document.querySelectorAll("#gsc_rsb_cit a.gsc_g_a, #gsc_rsb_cit span.gsc_g_al")
    );
    // Prefer tooltip titles on bars: "28" with year from paired labels
    const barValues = Array.from(
      document.querySelectorAll("#gsc_rsb_cit a.gsc_g_a")
    ).map((a) => {
      const title = a.getAttribute("title") || a.textContent || "";
      return parseIntSafe(title);
    });
    if (yearLabels.length && barValues.length) {
      const n = Math.min(yearLabels.length, barValues.length);
      for (let i = 0; i < n; i += 1) {
        const y = yearLabels[i];
        if (/^(19|20)\d{2}$/.test(y) && barValues[i] != null) {
          citationsByYear[y] = barValues[i];
        }
      }
    }
    // Fallback: parse "#gsc_rsb_cit" text pairs
    if (!Object.keys(citationsByYear).length) {
      const graphText = document.querySelector("#gsc_rsb_cit")?.innerText || "";
      const years = [...graphText.matchAll(/\b(20\d{2})\b/g)].map((m) => m[1]);
      // Sometimes values appear as separate numbers above years — skip fragile fallback
      void years;
    }

    const publications = [];
    document.querySelectorAll("#gsc_a_b .gsc_a_tr").forEach((tr) => {
      const titleA = tr.querySelector(".gsc_a_at");
      const title = (titleA?.textContent || "").replace(/\s+/g, " ").trim();
      if (!title) return;
      const url = absUrl(titleA?.getAttribute("href"));
      const gray = tr.querySelectorAll(".gs_gray");
      const authors = gray[0]?.textContent?.trim() || null;
      const venue = gray[1]?.textContent?.trim() || null;
      const citedText =
        tr.querySelector(".gsc_a_c a, .gsc_a_ac")?.textContent ||
        tr.querySelector(".gsc_a_c")?.textContent ||
        "";
      const citedBy = parseIntSafe(citedText);
      const yearText = tr.querySelector(".gsc_a_y span, .gsc_a_y")?.textContent;
      const year = parseIntSafe(yearText);
      publications.push({
        title,
        authors,
        venue,
        year,
        citedBy,
        url,
      });
    });

    return {
      displayName,
      affiliation,
      verifiedEmail,
      interests,
      citationsAll,
      citationsRecent,
      hIndexAll,
      hIndexRecent,
      i10IndexAll,
      i10IndexRecent,
      citationsByYear,
      publications,
      publicationsTruncated: false,
    };
  });
}

function countFound(metrics) {
  let n = 0;
  for (const k of [
    "citationsAll",
    "hIndexAll",
    "i10IndexAll",
  ]) {
    if (metrics[k] != null) n += 1;
  }
  if (Array.isArray(metrics.publications) && metrics.publications.length) n += 1;
  return n;
}

async function main() {
  const started = Date.now();
  const args = parseArgs(process.argv);
  await mkdir(OUT_DIR, { recursive: true });

  let user = args.user || null;
  let url = args.url || null;
  if (url) user = user || extractUser(url);
  if (!url && user) url = buildUrl(user);
  if (!url) {
    console.log(
      JSON.stringify({ ok: false, stage: "args", error: "missing --url or --user" })
    );
    process.exit(1);
  }

  const allow =
    process.env.GS_POC_ALLOW_AUTOMATED === "1" ||
    process.env.GS_POC_ALLOW_AUTOMATED === "true" ||
    process.env.SCOPUS_POC_ALLOW_AUTOMATED === "1";
  if (!allow) {
    console.log(
      JSON.stringify({
        ok: false,
        stage: "policy_gate",
        runId: RUN_ID,
        reason: "Set GS_POC_ALLOW_AUTOMATED=1",
        url,
        user,
      })
    );
    process.exit(2);
  }

  const { chromium } = await import("playwright");
  const userDataDir = PROFILE_DIR;
  await acquireProfileLock();
  const linuxBrowserPath = [
    process.env.GS_BROWSER_PATH?.trim(),
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/lib/chromium/chromium",
    "/usr/lib/chromium-browser/chromium-browser",
    "/opt/google/chrome/google-chrome",
    "/opt/google/chrome/chrome",
    "/snap/bin/chromium",
  ].find((candidate) => candidate && existsSync(candidate));
  const preferredChannel =
    process.env.GS_BROWSER_CHANNEL?.trim() ||
    (process.platform === "win32" || process.platform === "linux"
      ? "chrome"
      : undefined);
  const attempts = [
    preferredChannel ? { channel: preferredChannel } : null,
    process.platform === "linux" && linuxBrowserPath
      ? { executablePath: linuxBrowserPath }
      : null,
    process.platform === "linux" ? { channel: "chromium" } : null,
    {},
  ].filter(Boolean);
  const launchOpts = {
    headless: args.headless,
    viewport: { width: 1440, height: 900 },
    locale: "en-US",
    ...(process.platform === "linux"
      ? {
          chromiumSandbox: true,
          args: [
            "--disable-dev-shm-usage",
            "--disable-background-networking",
            "--disable-sync",
            "--disable-extensions",
          ],
        }
      : {}),
  };
  let channel = preferredChannel;
  let context;
  let lastLaunchError = null;
  console.error("[gs-pipeline] launch_begin sandbox=true");
  for (const extra of attempts) {
    try {
      context = await chromium.launchPersistentContext(userDataDir, {
        ...launchOpts,
        ...extra,
      });
      channel = extra.channel || extra.executablePath || "chromium";
      lastLaunchError = null;
      break;
    } catch (err) {
      lastLaunchError = err;
      console.error(
        `[gs-pipeline] launch ${JSON.stringify(extra)} failed with sandbox=true (${err instanceof Error ? err.message : err})`
      );
    }
  }
  if (!context) {
    await releaseProfileLock();
    throw lastLaunchError || new Error("browser launch failed");
  }
  console.error(`[gs-pipeline] launch_ok channel=${channel || "chromium"} sandbox=true`);
  await context.route("**/*", async (route) => {
    const requestUrl = route.request().url();
    if (isBlockedScholarBrowserUrl(requestUrl)) {
      console.error(`[gs-pipeline] blocked_internal_url ${requestUrl.slice(0, 180)}`);
      await route.abort("addressunreachable");
      return;
    }
    await route.continue();
  });
  const page = context.pages()[0] || (await context.newPage());
  const hardStop = setTimeout(() => {
    console.error("[gs-pipeline] session_max_duration");
    void context.close().catch(() => undefined);
  }, MAX_PIPELINE_MS);
  const shutdown = async () => {
    clearTimeout(hardStop);
    await context.close().catch(() => undefined);
    reapPipelineBrowsers();
    await releaseProfileLock();
  };
  process.once("SIGTERM", () => {
    void shutdown().finally(() => process.exit(1));
  });
  process.once("SIGINT", () => {
    void shutdown().finally(() => process.exit(1));
  });

  const textOnly =
    (process.env.GS_TEXT_ONLY || process.env.SCREENSHOT_TEXT_ONLY || "1")
      .trim()
      .toLowerCase() !== "0" &&
    (process.env.GS_TEXT_ONLY || process.env.SCREENSHOT_TEXT_ONLY || "1")
      .trim()
      .toLowerCase() !== "false";
  let screenshotPath = null;
  let exitCode = 1;
  try {
    console.error(
      `[gs-pipeline] opening ${url} (headed=${!args.headless}, waitHuman=${args.waitHuman}, channel=${channel || "chromium"}, textOnly=${textOnly})`
    );
    const response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    const status = response?.status() ?? 0;
    if (status === 429) {
      const retryAfter = response?.headers()?.["retry-after"] || null;
      const result = {
        ok: false,
        stage: "navigation_blocked",
        runId: RUN_ID,
        url,
        user,
        httpStatus: 429,
        retryAfter,
        reason: "HTTP 429 — stopped and kept previous metrics",
        elapsedMs: Date.now() - started,
      };
      await writeFile(
        path.join(OUT_DIR, "pipeline-result.json"),
        JSON.stringify(result, null, 2),
        "utf8"
      );
      console.log(JSON.stringify(result, null, 2));
      exitCode = 3;
      return exitCode;
    }
    let ready = await waitForProfile(page, 25_000);
    if (!ready && args.waitHuman && !args.headless) {
      await page.bringToFront().catch(() => undefined);
      ready = await waitForHuman(page, {
        timeoutMs: args.waitHumanMs,
        httpStatus: status,
      });
    }
    if (!ready) {
      {
        const gate = await detectGate(page, status);
        if (!textOnly) {
          screenshotPath = path.join(
            OUT_DIR,
            `gs-${user || "unknown"}-${Date.now()}.png`
          );
          await page.screenshot({ path: screenshotPath, fullPage: false });
        }
        const result = {
          ok: false,
          stage: gate ? "navigation_blocked" : "profile_not_shown",
          runId: RUN_ID,
          mode: textOnly ? "text_only" : "screenshot",
          url,
          user,
          httpStatus: status,
          finalUrl: page.url(),
          gate: gate || { kind: "metrics_missing", detail: "scholar content not found" },
          screenshot: screenshotPath,
          // What the page showed instead — for the server log.
          page: `${await page.title().catch(() => "")} | ${(await pageBodyText(page)).replace(/\s+/g, " ").slice(0, 200)}`,
          reason: gate
            ? "Stopped on 403/429/CAPTCHA/auth — no bypass. Re-run headed with --wait-human once."
            : "profile not shown in time",
          elapsedMs: Date.now() - started,
        };
        await writeFile(
          path.join(OUT_DIR, "pipeline-result.json"),
          JSON.stringify(result, null, 2),
          "utf8"
        );
        console.log(JSON.stringify(result, null, 2));
        if (args.cleanup) await sweepPngDir(OUT_DIR);
        exitCode = 3;
        return exitCode;
      }
    }

    await page
      .locator("#gsc_rsb_st, #gsc_a_t, #gsc_prf_in")
      .first()
      .waitFor({ timeout: args.waitHuman ? 60_000 : 25_000 })
      .catch(() => undefined);

    // Expand publication list (SHOW MORE)
    await clickShowMore(page, 30);

    const metrics = await extractAll(page);
    // Soft cap
    const MAX = 200;
    if (Array.isArray(metrics.publications) && metrics.publications.length > MAX) {
      metrics.publications = metrics.publications.slice(0, MAX);
      metrics.publicationsTruncated = true;
    }
    const found = countFound(metrics);
    // A new researcher can have a real profile with no citations table yet.
    ready = (await hasScholarContent(page)) && found >= 1;

    // Keep page text for TXT-style enrichment in the Node wrapper (no screenshots).
    const bodyText = await page.locator("body").innerText().catch(() => "");

    if (!textOnly) {
      screenshotPath = path.join(
        OUT_DIR,
        `gs-${user || "unknown"}-${Date.now()}.png`
      );
      await page.screenshot({ path: screenshotPath, fullPage: false });
    }

    const result = {
      ok: ready,
      stage: ready ? "complete" : "partial",
      runId: RUN_ID,
      mode: textOnly ? "text_only" : "screenshot",
      url,
      user,
      finalUrl: page.url(),
      screenshot: { path: screenshotPath },
      metrics,
      bodyText: String(bodyText || "").slice(0, 120_000),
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
    exitCode = ready ? 0 : 4;
    return exitCode;
  } finally {
    await shutdown();
  }
}

main()
  .then((code) => {
    process.exit(typeof code === "number" ? code : 0);
  })
  .catch(async (err) => {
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
    reapPipelineBrowsers();
    await releaseProfileLock();
    process.exit(1);
  });
