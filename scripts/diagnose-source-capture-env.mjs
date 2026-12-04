/**
 * Safe diagnostics for research source capture (dev vs production).
 * Does NOT print API keys, cookies, passwords, or secrets.
 *
 * Usage:
 *   node scripts/diagnose-source-capture-env.mjs
 *   node scripts/diagnose-source-capture-env.mjs --authorId 57193274560
 *   node scripts/diagnose-source-capture-env.mjs --skip-browser
 */
import { access, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const require = createRequire(import.meta.url);

/** Load .env into process.env without printing values (Next does this; bare node does not). */
async function loadEnvFile() {
  try {
    const raw = await readFile(path.join(root, ".env"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env) || process.env[key] === "") {
        process.env[key] = value;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function flag(name) {
  const raw = String(process.env[name] || "")
    .trim()
    .toLowerCase();
  const on = raw === "1" || raw === "true" || raw === "yes" || raw === "on";
  const present = Boolean(String(process.env[name] || "").trim());
  return { name, present, on, raw: present ? (on ? "on" : "set_but_off_or_other") : "missing" };
}

function parseArgs(argv) {
  const out = { authorId: "57193274560", skipBrowser: false };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--authorId") out.authorId = String(argv[++i] || "").trim();
    if (argv[i] === "--skip-browser") out.skipBrowser = true;
  }
  return out;
}

async function exists(rel) {
  try {
    await access(path.join(root, rel));
    return true;
  } catch {
    return false;
  }
}

async function probeFetch(url) {
  const started = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml",
      },
    });
    clearTimeout(timer);
    const html = await res.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const hasCitations = /\bCitations\b/i.test(text);
    const hasDocuments = /\bDocuments\b/i.test(text);
    const hasH = /\bh-?index\b/i.test(text);
    const blocked =
      res.status === 401 ||
      res.status === 403 ||
      res.status === 429 ||
      /captcha|cloudflare|attention required|unusual traffic/i.test(text);
    return {
      ok: res.ok && hasCitations && hasDocuments && hasH && !blocked,
      httpStatus: res.status,
      elapsedMs: Date.now() - started,
      finalUrlHost: (() => {
        try {
          return new URL(res.url).host;
        } catch {
          return null;
        }
      })(),
      signals: { hasCitations, hasDocuments, hasH, blocked },
      textSampleLen: text.length,
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: null,
      elapsedMs: Date.now() - started,
      error: err instanceof Error ? err.message.slice(0, 180) : String(err).slice(0, 180),
    };
  }
}

function hasXvfbRun() {
  try {
    execFileSync("xvfb-run", ["--help"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

async function probeBrowserText(url, headless, label = "browser") {
  const started = Date.now();
  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch (err) {
    return {
      ok: false,
      stage: "missing_playwright",
      label,
      error: err instanceof Error ? err.message.slice(0, 180) : String(err).slice(0, 180),
    };
  }

  let browser;
  try {
    browser = await chromium.launch({ headless });
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      locale: "en-US",
    });
    const response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await page.waitForTimeout(3500);
    const status = response?.status() ?? 0;
    const title = await page.title().catch(() => "");
    const bodyText = await page.locator("body").innerText().catch(() => "");
    const hasCitations = /\bCitations\b/i.test(bodyText);
    const hasDocuments = /\bDocuments\b/i.test(bodyText);
    const hasH = /\bh-?index\b/i.test(bodyText);
    const blocked =
      status === 401 ||
      status === 403 ||
      status === 429 ||
      /captcha|cloudflare|attention required|unusual traffic/i.test(
        `${title}\n${bodyText}`
      );
    return {
      ok: status > 0 && status < 400 && hasCitations && hasDocuments && hasH && !blocked,
      stage: blocked ? "access_denied" : "browser_text",
      label,
      httpStatus: status,
      headless,
      elapsedMs: Date.now() - started,
      title: title.slice(0, 80),
      signals: { hasCitations, hasDocuments, hasH, blocked },
      bodyTextLen: bodyText.length,
    };
  } catch (err) {
    return {
      ok: false,
      stage: "browser_launch_or_nav",
      label,
      headless,
      elapsedMs: Date.now() - started,
      error: err instanceof Error ? err.message.slice(0, 220) : String(err).slice(0, 220),
    };
  } finally {
    if (browser) await browser.close().catch(() => undefined);
  }
}

async function probeBrowserViaXvfb(url) {
  if (process.platform !== "linux" || !hasXvfbRun()) {
    return { skipped: true, reason: "xvfb-run_unavailable" };
  }
  const started = Date.now();
  const script = `
    const { chromium } = require('playwright');
    (async () => {
      const browser = await chromium.launch({ headless: false });
      try {
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
        const response = await page.goto(${JSON.stringify(url)}, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForTimeout(3500);
        const status = response ? response.status() : 0;
        const title = await page.title().catch(() => '');
        const bodyText = await page.locator('body').innerText().catch(() => '');
        const hasCitations = /\\bCitations\\b/i.test(bodyText);
        const hasDocuments = /\\bDocuments\\b/i.test(bodyText);
        const hasH = /\\bh-?index\\b/i.test(bodyText);
        const blocked = status === 401 || status === 403 || status === 429 || /captcha|cloudflare|attention required|unusual traffic/i.test(title + '\\n' + bodyText);
        process.stdout.write(JSON.stringify({
          ok: status > 0 && status < 400 && hasCitations && hasDocuments && hasH && !blocked,
          stage: blocked ? 'access_denied' : 'browser_text',
          label: 'xvfb_headed',
          httpStatus: status,
          headless: false,
          viaXvfb: true,
          title: String(title).slice(0, 80),
          signals: { hasCitations, hasDocuments, hasH, blocked },
          bodyTextLen: bodyText.length
        }));
      } finally {
        await browser.close().catch(() => undefined);
      }
    })().catch((err) => {
      process.stdout.write(JSON.stringify({
        ok: false,
        stage: 'browser_launch_or_nav',
        label: 'xvfb_headed',
        viaXvfb: true,
        error: String(err && err.message ? err.message : err).slice(0, 220)
      }));
      process.exitCode = 1;
    });
  `;
  try {
    const out = execFileSync(
      "xvfb-run",
      ["-a", "-s", "-screen 0 1920x1080x24", process.execPath, "-e", script],
      {
        cwd: root,
        encoding: "utf8",
        timeout: 90_000,
        maxBuffer: 2 * 1024 * 1024,
      }
    );
    const parsed = JSON.parse(String(out).trim().split(/\r?\n/).filter(Boolean).pop());
    return { ...parsed, elapsedMs: Date.now() - started };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    let parsed = null;
    if (err && typeof err === "object" && "stdout" in err && err.stdout) {
      try {
        parsed = JSON.parse(String(err.stdout).trim().split(/\r?\n/).filter(Boolean).pop());
      } catch {
        parsed = null;
      }
    }
    return (
      parsed || {
        ok: false,
        stage: "xvfb_probe_failed",
        label: "xvfb_headed",
        viaXvfb: true,
        elapsedMs: Date.now() - started,
        error: msg.slice(0, 220),
      }
    );
  }
}

async function main() {
  const args = parseArgs(process.argv);
  const envLoaded = await loadEnvFile();
  const authorId = args.authorId || "57193274560";
  const url = `https://www.scopus.com/authid/detail.uri?authorId=${encodeURIComponent(authorId)}`;

  const headlessPreferred =
    process.platform === "linux" &&
    !(process.env.DISPLAY || "").trim() &&
    !(process.env.WAYLAND_DISPLAY || "").trim();

  const report = {
    ok: false,
    ts: new Date().toISOString(),
    cwd: process.cwd(),
    platform: process.platform,
    node: process.version,
    nodeEnv: process.env.NODE_ENV || null,
    display: process.env.DISPLAY || null,
    envFileLoaded: envLoaded,
    headlessPreferred,
    authorId,
    files: {
      pipeline: await exists("scripts/poc-scopus-screenshot-ocr/pipeline.mjs"),
      libOcr: await exists("scripts/poc-scopus-screenshot-ocr/lib-ocr.mjs"),
      envFile: await exists(".env"),
    },
    deps: {
      playwright: false,
      tesseract: false,
      sharp: false,
    },
    flags: [
      "RESEARCH_SOURCE_PROFILES_ENABLED",
      "SCOPUS_SCREENSHOT_OCR_ENABLED",
      "SCOPUS_OCR_IMAGE_FALLBACK",
      "SCOPUS_POC_ALLOW_AUTOMATED",
      "RESEARCHGATE_SCREENSHOT_ENABLED",
      "GOOGLE_SCHOLAR_SCREENSHOT_ENABLED",
      "SCREENSHOT_BROWSER_HEADLESS",
      "SCOPUS_POC_HEADLESS",
    ].map(flag),
    secretsPresent: {
      SCOPUS_API_KEY: Boolean(
        (process.env.SCOPUS_API_KEY || process.env.ELSEVIER_API_KEY || "").trim()
      ),
      // values intentionally omitted
    },
    xvfbRunAvailable: hasXvfbRun(),
    fetchProbe: null,
    browserProbe: null,
    browserProbeXvfb: null,
    verdict: [],
  };

  for (const pkg of ["playwright", "tesseract.js", "sharp"]) {
    try {
      require.resolve(pkg);
      if (pkg === "playwright") report.deps.playwright = true;
      if (pkg === "tesseract.js") report.deps.tesseract = true;
      if (pkg === "sharp") report.deps.sharp = true;
    } catch {
      // keep false
    }
  }

  report.fetchProbe = await probeFetch(url);
  if (!args.skipBrowser) {
    report.browserProbe = await probeBrowserText(
      url,
      true,
      "headless_direct"
    );
    report.browserProbeXvfb = await probeBrowserViaXvfb(url);
  } else {
    report.browserProbe = { skipped: true };
    report.browserProbeXvfb = { skipped: true };
  }

  const profilesOn = report.flags.find(
    (f) => f.name === "RESEARCH_SOURCE_PROFILES_ENABLED"
  )?.on;
  const scopusCaptureOn = report.flags.find(
    (f) => f.name === "SCOPUS_SCREENSHOT_OCR_ENABLED"
  )?.on;

  if (!profilesOn) {
    report.verdict.push(
      "RESEARCH_SOURCE_PROFILES_ENABLED is OFF/missing — sync path disabled"
    );
  }
  if (!scopusCaptureOn) {
    report.verdict.push(
      "SCOPUS_SCREENSHOT_OCR_ENABLED is OFF/missing — text/DOM fallback disabled"
    );
  }
  if (!report.secretsPresent.SCOPUS_API_KEY) {
    report.verdict.push("SCOPUS_API_KEY missing — Author Retrieval API unavailable");
  }
  if (report.fetchProbe?.signals?.blocked || report.fetchProbe?.httpStatus === 403) {
    report.verdict.push(
      "Server IP fetch to Scopus is blocked (403/CAPTCHA/Cloudflare) — this often differs from local/dev network"
    );
  } else if (!report.fetchProbe?.ok) {
    report.verdict.push(
      "Plain fetch text extraction failed — production may need browser text path"
    );
  }
  if (report.browserProbe && report.browserProbe.ok === false && !report.browserProbe.skipped) {
    if (report.browserProbe.stage === "access_denied") {
      report.verdict.push(
        "Browser text path also blocked from this host — environment network differs from your PC"
      );
    } else {
      report.verdict.push(
        `Browser probe failed (${report.browserProbe.stage || "unknown"}): ${report.browserProbe.error || "no metrics text"}`
      );
    }
  }
  if (
    report.platform === "linux" &&
    report.headlessPreferred &&
    report.browserProbe &&
    report.browserProbe.ok === false
  ) {
    report.verdict.push(
      "Linux headless without DISPLAY often differs from Windows headed — ensure xvfb-run is installed and app uses headed+Xvfb"
    );
  }
  if (report.browserProbeXvfb?.ok) {
    report.verdict.push(
      "Xvfb headed browser text path works — app should use this path on Linux"
    );
  } else if (
    report.browserProbeXvfb &&
    report.browserProbeXvfb.skipped !== true &&
    report.browserProbeXvfb.signals?.blocked
  ) {
    report.verdict.push(
      "Even Xvfb headed is Cloudflare-blocked from this server IP — network differs from your PC"
    );
  }
  if (
    report.fetchProbe?.ok ||
    report.browserProbe?.ok ||
    report.browserProbeXvfb?.ok
  ) {
    report.verdict.push("At least one text extraction path works on this host");
  }

  // Flag comparison hint vs typical local .env
  const expectedOn = [
    "RESEARCH_SOURCE_PROFILES_ENABLED",
    "SCOPUS_SCREENSHOT_OCR_ENABLED",
    "RESEARCHGATE_SCREENSHOT_ENABLED",
    "GOOGLE_SCHOLAR_SCREENSHOT_ENABLED",
  ];
  const missingFlags = expectedOn.filter(
    (name) => !report.flags.find((f) => f.name === name)?.on
  );
  if (missingFlags.length) {
    report.verdict.push(
      `Env flags OFF/missing vs typical working local env: ${missingFlags.join(", ")}`
    );
  }

  report.ok = Boolean(
    profilesOn &&
      scopusCaptureOn &&
      (report.fetchProbe?.ok ||
        report.browserProbe?.ok ||
        report.browserProbeXvfb?.ok)
  );

  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 2);
}

main().catch((err) => {
  console.log(
    JSON.stringify({
      ok: false,
      stage: "fatal",
      error: err instanceof Error ? err.message : String(err),
    })
  );
  process.exit(1);
});
