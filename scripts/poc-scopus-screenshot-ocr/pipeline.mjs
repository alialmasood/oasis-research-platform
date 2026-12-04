/**
 * End-to-end PoC: Scopus author URL → metrics screenshot → ROI OCR.
 *
 * Usage (from this folder):
 *   $env:SCOPUS_POC_ALLOW_AUTOMATED='1'; node pipeline.mjs --authorId 59389323400
 *   $env:SCOPUS_POC_ALLOW_AUTOMATED='1'; node pipeline.mjs --url "https://www.scopus.com/authid/detail.uri?authorId=59389323400"
 *
 * Headless Scopus traffic is usually Cloudflare-blocked; default is headed Chromium.
 * Stops on 403 / CAPTCHA / auth. No stealth, no proxy, no bypass.
 */
import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runRoiOcr } from "./lib-ocr.mjs";
import sharp from "sharp";
import { createWorker, PSM } from "tesseract.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = process.env.SCOPUS_POC_OUT_DIR
  ? path.resolve(process.env.SCOPUS_POC_OUT_DIR)
  : path.join(__dirname, "output");
const RUN_ID = process.env.SCOPUS_POC_RUN_ID || null;

function resolveAutoHeadless(explicitHeadless, explicitHeadedFlag) {
  const env = (
    process.env.SCOPUS_POC_HEADLESS ||
    process.env.SCREENSHOT_BROWSER_HEADLESS ||
    ""
  )
    .trim()
    .toLowerCase();
  if (env === "1" || env === "true" || env === "yes" || env === "on") return true;
  if (env === "0" || env === "false" || env === "no" || env === "off") return false;
  if (explicitHeadless) return true;
  if (explicitHeadedFlag) return false;
  // Linux servers under PM2 typically have no DISPLAY — prefer headless.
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
  // Default: delete temporary images after extraction (keep metrics JSON only).
  // textOnly=true → TXT/DOM path only (no screenshots / ROI OCR).
  const out = {
    url: null,
    authorId: null,
    headed: true,
    headless: false,
    headedFlag: false,
    headlessFlag: false,
    cleanup: true,
    textOnly: true,
  };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--url") out.url = argv[++i];
    if (argv[i] === "--authorId") out.authorId = argv[++i];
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
    if (argv[i] === "--text-only") out.textOnly = true;
    if (argv[i] === "--allow-ocr-images") out.textOnly = false;
  }
  const imgFb = (process.env.SCOPUS_OCR_IMAGE_FALLBACK || "").trim().toLowerCase();
  if (imgFb === "1" || imgFb === "true" || imgFb === "yes" || imgFb === "on") {
    out.textOnly = false;
  }
  if (imgFb === "0" || imgFb === "false" || imgFb === "no" || imgFb === "off") {
    out.textOnly = true;
  }
  if (
    process.env.SCOPUS_OCR_CLEANUP === "0" ||
    process.env.SCOPUS_OCR_CLEANUP === "false"
  ) {
    out.cleanup = false;
  } else if (
    process.env.SCOPUS_OCR_CLEANUP === "1" ||
    process.env.SCOPUS_OCR_CLEANUP === "true"
  ) {
    out.cleanup = true;
  }
  out.headless = resolveAutoHeadless(out.headlessFlag, out.headedFlag);
  out.headed = !out.headless;
  return out;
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
        if (/\.(png|jpg|jpeg|webp)$/i.test(ent.name)) {
          await deleteIfExists(full);
        }
      })
    );
  } catch {
    // ignore missing dirs
  }
}

async function cleanupCaptureArtifacts(result) {
  const paths = [];
  if (result?.screenshot?.path) paths.push(result.screenshot.path);
  if (result?.blockedScreenshot) paths.push(result.blockedScreenshot);
  if (result?.liveOcr?.stripPath) paths.push(result.liveOcr.stripPath);
  if (result?.liveOcr?.details) {
    for (const key of Object.keys(result.liveOcr.details)) {
      const crop = result.liveOcr.details[key]?.cropPath;
      if (crop) paths.push(crop);
      paths.push(path.join(OUT_DIR, `roi-${key}-prep.png`));
    }
  }
  if (result?.fallbackTemplateOcr?.cropPaths) {
    for (const p of Object.values(result.fallbackTemplateOcr.cropPaths)) {
      if (typeof p === "string") paths.push(p);
    }
  }
  for (const name of [
    "roi-citations.png",
    "roi-documents.png",
    "roi-hIndex.png",
  ]) {
    paths.push(path.join(OUT_DIR, name));
  }
  await Promise.all(paths.map((p) => deleteIfExists(p)));
  // Sweep leftovers so temporary captures never accumulate on disk.
  await sweepPngDir(OUT_DIR);
}

function buildScopusUrl(authorId) {
  return `https://www.scopus.com/authid/detail.uri?authorId=${encodeURIComponent(authorId)}`;
}

function assertScopusUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    throw new Error("invalid_url");
  }
  const host = u.hostname.toLowerCase();
  const allowed =
    host === "www.scopus.com" ||
    host === "scopus.com" ||
    host.endsWith(".scopus.com");
  if (!allowed) throw new Error("url_not_scopus_domain");
  if (u.protocol !== "https:") throw new Error("https_required");
  return u.toString();
}

function extractAuthorId(url) {
  try {
    return new URL(url).searchParams.get("authorId") || null;
  } catch {
    return null;
  }
}

function isBlocked({ status, finalUrl, title, bodyText }) {
  if (status === 403 || status === 401 || status === 429) return true;
  if (/attention required|you have been blocked|cloudflare/i.test(title)) {
    return true;
  }
  if (/captcha/i.test(bodyText) || /captcha/i.test(title)) return true;
  if (/id\.elsevier\.com/i.test(finalUrl)) return true;
  if (/sign[\s-]*in|log[\s-]*in|authentication|authorization/i.test(finalUrl)) {
    return true;
  }
  if (
    /access denied|forbidden|you have been blocked|unable to access scopus|unusual traffic|please verify you are a human|too many requests/i.test(
      bodyText
    )
  ) {
    return true;
  }
  return false;
}

function parseDigitResult(rawText) {
  const cleaned = String(rawText || "")
    .replace(/[, \u00A0]/g, "")
    .replace(/[^\d]/g, "")
    .trim();
  if (!cleaned) return null;
  if (!/^\d{1,12}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

async function ocrDigitPng(worker, pngBuffer) {
  await worker.setParameters({
    tessedit_char_whitelist: "0123456789,",
    tessedit_pageseg_mode: String(PSM.SINGLE_WORD),
  });
  let {
    data: { text, confidence },
  } = await worker.recognize(pngBuffer);
  let value = parseDigitResult(text);
  if (value == null) {
    await worker.setParameters({
      tessedit_char_whitelist: "0123456789,",
      tessedit_pageseg_mode: String(PSM.SINGLE_LINE),
    });
    ({
      data: { text, confidence },
    } = await worker.recognize(pngBuffer));
    value = parseDigitResult(text);
  }
  const conf =
    typeof confidence === "number" && Number.isFinite(confidence)
      ? Number(confidence.toFixed(2))
      : null;
  if (value != null && conf != null && conf < 35) {
    return { value: null, confidence: conf, rawText: text.trim() };
  }
  return { value, confidence: conf, rawText: text.trim() };
}

async function prepareDigitBuffer(srcPath) {
  const meta = await sharp(srcPath).metadata();
  const scale = 4;
  return sharp(srcPath)
    .resize({
      width: Math.max(1, (meta.width || 40) * scale),
      height: Math.max(1, (meta.height || 40) * scale),
      kernel: "lanczos3",
    })
    .grayscale()
    .normalize()
    .threshold(168)
    .png()
    .toBuffer();
}

/**
 * Parse Scopus Preview page text (same signals as "Save as TXT").
 * Layout-independent — preferred over ROI OCR on desktop and mobile HTML.
 */
function parseMetricsFromBodyText(bodyText) {
  const text = String(bodyText || "")
    .replace(/\u00a0/g, " ")
    .replace(/\r\n/g, "\n");

  let citations = null;
  let documents = null;
  let hIndex = null;
  let citingDocuments = null;

  const citBy = text.match(
    /(\d{1,7})\s*\n+\s*Citations\s+by\s+\*?(\d{1,7})\*?\s+documents/i
  );
  if (citBy) {
    citations = Number(citBy[1]);
    citingDocuments = Number(citBy[2]);
  }
  if (citations == null) {
    const cit = text.match(/(\d{1,7})\s*\n+\s*Citations\b(?!\s+by)/i);
    if (cit) citations = Number(cit[1]);
  }

  const docsBlock = text.match(/(\d{1,7})\s*\n+\s*Documents\b/i);
  if (docsBlock) documents = Number(docsBlock[1]);
  if (documents == null) {
    const tab = text.match(/\bDocuments\s*\((\d{1,7})\)/i);
    if (tab) documents = Number(tab[1]);
  }

  const h = text.match(/(\d{1,7})\s*\n+\s*\/?\s*h\s*\/?\s*-?\s*index/i);
  if (h) hIndex = Number(h[1]);

  if (citingDocuments == null) {
    const cb = text.match(/\bCited\s+by\s*\((\d{1,7})\)/i);
    if (cb) citingDocuments = Number(cb[1]);
  }

  const clean = (n) =>
    Number.isFinite(n) && n >= 0 && Number.isInteger(n) ? n : null;

  return {
    citations: clean(citations),
    documents: clean(documents),
    hIndex: clean(hIndex),
    citingDocuments: clean(citingDocuments),
    complete:
      clean(citations) != null &&
      clean(documents) != null &&
      clean(hIndex) != null,
    source: "body_text",
  };
}

/** Prefer DOM text (stable) over OCR. Card usually starts with the big metric digit. */
async function readMetricCardFromDom(loc) {
  return loc.evaluate((el) => {
    const asDigit = (raw) => {
      const top = String(raw || "")
        .replace(/,/g, "")
        .trim();
      return /^\d{1,12}$/.test(top) ? Number(top) : null;
    };

    // Previous siblings often hold the big number above the label.
    let sib = el.previousElementSibling;
    for (let s = 0; s < 4 && sib; s += 1) {
      const lines = String(sib.innerText || "")
        .replace(/\u00a0/g, " ")
        .trim()
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      for (const line of lines) {
        const n = asDigit(line);
        if (n != null) {
          return {
            value: n,
            cardText: String(sib.innerText || ""),
            source: "dom",
          };
        }
      }
      sib = sib.previousElementSibling;
    }

    let node = el;
    for (let i = 0; i < 6 && node; i += 1) {
      const text = String(node.innerText || "")
        .replace(/\u00a0/g, " ")
        .trim();
      const lines = text
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length >= 1) {
        const top = asDigit(lines[0]);
        if (top != null) {
          return { value: top, cardText: text, source: "dom" };
        }
        // Number may be line before the label inside the same card.
        for (let li = 0; li < lines.length; li += 1) {
          if (/citations|documents|h-?index/i.test(lines[li]) && li > 0) {
            const n = asDigit(lines[li - 1]);
            if (n != null) {
              return { value: n, cardText: text, source: "dom" };
            }
          }
        }
      }
      node = node.parentElement;
    }
    return { value: null, cardText: "", source: "dom" };
  });
}

/**
 * DOM-only metric read (no screenshots). Used by the TXT-first production path.
 */
async function captureDomMetricsOnly(page) {
  await page.keyboard.press("Escape").catch(() => undefined);
  const defs = [
    {
      key: "citations",
      locator: page.getByText(/^Citations by\b/i).first(),
      fallback: page.getByText(/^Citations\b/i).first(),
    },
    {
      key: "documents",
      locator: page
        .locator(
          "xpath=//*[normalize-space(.)='Documents' and not(ancestor::*[contains(@class,'tab')])]"
        )
        .first(),
      fallback: page.getByText(/^Documents$/i).first(),
    },
    {
      key: "hIndex",
      locator: page.getByText(/^h-index$/i).first(),
      fallback: page.getByText(/h-index/i).first(),
    },
  ];

  const details = {};
  let citingDocuments = null;
  for (const def of defs) {
    let loc = def.locator;
    let visible = await loc.isVisible().catch(() => false);
    if (!visible) {
      loc = def.fallback;
      await loc
        .waitFor({ state: "visible", timeout: 12_000 })
        .catch(() => undefined);
      visible = await loc.isVisible().catch(() => false);
    }
    if (!visible) {
      details[def.key] = {
        value: null,
        source: "dom",
        rawText: "",
      };
      continue;
    }
    if (def.key === "citations") {
      const labelText = (await loc.innerText().catch(() => "")) || "";
      const m = labelText.match(/Citations\s+by\s+(\d+)\s+documents/i);
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n >= 0) citingDocuments = n;
      }
    }
    const dom = await readMetricCardFromDom(loc);
    details[def.key] = {
      value: Number.isFinite(dom.value) ? dom.value : null,
      confidence: Number.isFinite(dom.value) ? 100 : null,
      rawText: dom.cardText || "",
      source: "dom",
      cropPath: null,
    };
  }

  return {
    stripPath: null,
    strip: null,
    citations: details.citations?.value ?? null,
    documents: details.documents?.value ?? null,
    hIndex: details.hIndex?.value ?? null,
    citingDocuments,
    details,
    extraction: "dom",
  };
}

/**
 * Locate Citations / Documents / h-index labels.
 * Prefer DOM digits; fall back to ROI OCR only when needed.
 */
async function captureAndOcrMetrics(page, authorId) {
  await page.keyboard.press("Escape").catch(() => undefined);

  const defs = [
    {
      key: "citations",
      // Prefer the metrics-row label, not "Cited by" tab.
      locator: page.getByText(/^Citations by\b/i).first(),
      fallback: page.getByText(/^Citations\b/i).first(),
    },
    {
      key: "documents",
      locator: page
        .locator("xpath=//*[normalize-space(.)='Documents' and not(ancestor::*[contains(@class,'tab')])]")
        .first(),
      fallback: page.getByText(/^Documents$/i).first(),
    },
    {
      key: "hIndex",
      locator: page.getByText(/^h-index$/i).first(),
      fallback: page.getByText(/h-index/i).first(),
    },
  ];

  const boxes = {};
  const locators = {};
  let citingDocuments = null;
  for (const def of defs) {
    let loc = def.locator;
    let visible = await loc.isVisible().catch(() => false);
    if (!visible) {
      loc = def.fallback;
      await loc.waitFor({ state: "visible", timeout: 20_000 }).catch(() => undefined);
      visible = await loc.isVisible().catch(() => false);
    } else {
      await loc.waitFor({ state: "visible", timeout: 5_000 }).catch(() => undefined);
    }
    const box = visible ? await loc.boundingBox() : null;
    if (!box) {
      throw new Error(`metric_label_not_found:${def.key}`);
    }
    boxes[def.key] = box;
    locators[def.key] = loc;

    // "Citations by N documents" → Citing Documents Count (not the big Citations number).
    if (def.key === "citations") {
      const labelText = (await loc.innerText().catch(() => "")) || "";
      const m = labelText.match(/Citations\s+by\s+(\d+)\s+documents/i);
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n >= 0) citingDocuments = n;
      }
    }
  }

  // Strip covering all three metric cards (numbers + labels).
  const all = Object.values(boxes);
  const strip = {
    x: Math.max(0, Math.floor(Math.min(...all.map((b) => b.x)) - 24)),
    y: Math.max(0, Math.floor(Math.min(...all.map((b) => b.y)) - 72)),
    width: 0,
    height: 0,
  };
  const right = Math.ceil(
    Math.max(...all.map((b) => b.x + b.width)) + 24
  );
  const bottom = Math.ceil(
    Math.max(...all.map((b) => b.y + b.height)) + 16
  );
  strip.width = Math.max(120, right - strip.x);
  strip.height = Math.max(80, bottom - strip.y);

  const stripPath = path.join(
    OUT_DIR,
    `scopus-metrics-strip-${authorId || "unknown"}-${Date.now()}.png`
  );
  await page.screenshot({ path: stripPath, clip: strip });

  const details = {};
  let needOcrKeys = [];

  for (const def of defs) {
    const dom = await readMetricCardFromDom(locators[def.key]);
    details[def.key] = {
      labelBox: boxes[def.key],
      digitClip: null,
      cropPath: null,
      value: Number.isFinite(dom.value) ? dom.value : null,
      confidence: Number.isFinite(dom.value) ? 100 : null,
      rawText: dom.cardText || "",
      source: "dom",
    };
    if (details[def.key].value == null) needOcrKeys.push(def.key);
  }

  if (needOcrKeys.length) {
    const worker = await createWorker("eng");
    try {
      for (const key of needOcrKeys) {
        const box = boxes[key];
        const digitClip = {
          x: Math.max(0, Math.floor(box.x - 8)),
          y: Math.max(0, Math.floor(box.y - 58)),
          width: Math.max(48, Math.ceil(Math.min(box.width + 16, 120))),
          height: 52,
        };
        const cropPath = path.join(OUT_DIR, `roi-${key}.png`);
        await page.screenshot({ path: cropPath, clip: digitClip });
        const prepared = await prepareDigitBuffer(cropPath);
        await writeFile(path.join(OUT_DIR, `roi-${key}-prep.png`), prepared);
        const read = await ocrDigitPng(worker, prepared);
        details[key] = {
          labelBox: box,
          digitClip,
          cropPath,
          value: read.value,
          confidence: read.confidence,
          rawText: read.rawText,
          source: "ocr",
        };
      }
    } finally {
      await worker.terminate();
    }
  }

  return {
    stripPath,
    strip,
    citations: details.citations.value,
    documents: details.documents.value,
    hIndex: details.hIndex.value,
    citingDocuments,
    details,
  };
}

async function main() {
  const started = Date.now();
  const args = parseArgs(process.argv);

  let url = null;
  let authorId = args.authorId || null;

  if (args.url) {
    url = assertScopusUrl(args.url);
    authorId = authorId || extractAuthorId(url);
  } else if (authorId) {
    url = buildScopusUrl(authorId);
  } else {
    authorId = "59389323400";
    url = buildScopusUrl(authorId);
  }

  const allow =
    process.env.SCOPUS_POC_ALLOW_AUTOMATED === "1" ||
    process.env.SCOPUS_POC_ALLOW_AUTOMATED === "true";

  await mkdir(OUT_DIR, { recursive: true });

  if (!allow) {
    const result = {
      ok: false,
      stage: "policy_gate",
      runId: RUN_ID,
      url,
      authorId,
      reason:
        "Set SCOPUS_POC_ALLOW_AUTOMATED=1 to run automated browser capture for this local PoC.",
      elapsedMs: Date.now() - started,
    };
    await writeFile(
      path.join(OUT_DIR, "pipeline-result.json"),
      JSON.stringify(result, null, 2),
      "utf8"
    );
    console.log(JSON.stringify(result, null, 2));
    process.exit(2);
  }

  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch (err) {
    const result = {
      ok: false,
      stage: "fatal",
      runId: RUN_ID,
      authorId,
      error: `playwright_import_failed: ${err instanceof Error ? err.message : String(err)}`,
      elapsedMs: Date.now() - started,
    };
    await writeFile(
      path.join(OUT_DIR, "pipeline-result.json"),
      JSON.stringify(result, null, 2),
      "utf8"
    );
    console.log(JSON.stringify(result, null, 2));
    process.exit(1);
  }

  let browser;
  try {
    browser = await chromium.launch({
      headless: args.headless,
    });
  } catch (err) {
    const result = {
      ok: false,
      stage: "fatal",
      runId: RUN_ID,
      authorId,
      error: `browser_launch_failed: ${err instanceof Error ? err.message : String(err)}`,
      elapsedMs: Date.now() - started,
    };
    await writeFile(
      path.join(OUT_DIR, "pipeline-result.json"),
      JSON.stringify(result, null, 2),
      "utf8"
    );
    console.log(JSON.stringify(result, null, 2));
    process.exit(1);
  }
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "en-US",
  });
  const page = await context.newPage();

  let liveOcr = null;
  let fallbackOcr = null;

  try {
    console.error(
      `[pipeline] opening ${url} (headless=${args.headless}, platform=${process.platform}, display=${process.env.DISPLAY || ""}, runId=${RUN_ID || "-"})`
    );
    const response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    const status = response?.status() ?? 0;
    // Cloudflare challenges may settle after a short wait in headed mode.
    await page.waitForTimeout(3500);

    const finalUrl = page.url();
    const title = await page.title().catch(() => "");
    const bodyText = await page.locator("body").innerText().catch(() => "");

    if (isBlocked({ status, finalUrl, title, bodyText })) {
      let blockedShot = null;
      if (!args.textOnly) {
        blockedShot = path.join(OUT_DIR, `blocked-${Date.now()}.png`);
        await page
          .screenshot({ path: blockedShot, fullPage: false })
          .catch(() => undefined);
      }
      const result = {
        ok: false,
        stage: "navigation_blocked",
        runId: RUN_ID,
        url,
        authorId,
        httpStatus: status,
        finalUrl,
        title,
        blockedScreenshot: blockedShot,
        mode: args.textOnly ? "text_only" : "ocr_images",
        reason:
          "Stopped on 403/429/CAPTCHA/auth/access restriction — no bypass attempted",
        elapsedMs: Date.now() - started,
      };
      await writeFile(
        path.join(OUT_DIR, "pipeline-result.json"),
        JSON.stringify(result, null, 2),
        "utf8"
      );
      console.log(JSON.stringify(result, null, 2));
      process.exit(3);
    }

    await page
      .getByText(/Citations|Documents|h-index/i)
      .first()
      .waitFor({ timeout: 25_000 })
      .catch(() => undefined);
    await page.waitForTimeout(1500);

    // Refresh body text after metrics settle (Preview hydrates late).
    const settledText = await page.locator("body").innerText().catch(() => bodyText);
    const fromText = parseMetricsFromBodyText(settledText);
    console.error(
      `[pipeline] body_text parse: citations=${fromText.citations} documents=${fromText.documents} hIndex=${fromText.hIndex} citing=${fromText.citingDocuments}`
    );

    if (fromText.complete) {
      liveOcr = {
        stripPath: null,
        strip: null,
        citations: fromText.citations,
        documents: fromText.documents,
        hIndex: fromText.hIndex,
        citingDocuments: fromText.citingDocuments,
        details: { source: "body_text" },
        extraction: "body_text",
      };
      console.error(
        `[pipeline] metrics complete from body text (TXT path) — no screenshots`
      );
    } else if (args.textOnly) {
      console.error(
        `[pipeline] body text incomplete — DOM text only (no screenshots/OCR)`
      );
      liveOcr = await captureDomMetricsOnly(page);
      liveOcr.citations = liveOcr.citations ?? fromText.citations;
      liveOcr.documents = liveOcr.documents ?? fromText.documents;
      liveOcr.hIndex = liveOcr.hIndex ?? fromText.hIndex;
      liveOcr.citingDocuments =
        liveOcr.citingDocuments ?? fromText.citingDocuments;
      const complete =
        liveOcr.citations != null &&
        liveOcr.documents != null &&
        liveOcr.hIndex != null;
      liveOcr.extraction = complete
        ? fromText.citations != null
          ? "mixed"
          : "dom"
        : "dom";
    } else {
      console.error(`[pipeline] body text incomplete — capturing DOM/ROI…`);
      liveOcr = await captureAndOcrMetrics(page, authorId);
      // Fill any remaining gaps from body text.
      liveOcr.citations = liveOcr.citations ?? fromText.citations;
      liveOcr.documents = liveOcr.documents ?? fromText.documents;
      liveOcr.hIndex = liveOcr.hIndex ?? fromText.hIndex;
      liveOcr.citingDocuments =
        liveOcr.citingDocuments ?? fromText.citingDocuments;
      const sources = Object.values(liveOcr.details || {})
        .map((d) => d?.source)
        .filter(Boolean);
      liveOcr.extraction = sources.every((s) => s === "dom")
        ? "dom"
        : sources.some((s) => s === "ocr")
          ? sources.some((s) => s === "dom")
            ? "mixed"
            : "ocr"
          : fromText.citations != null
            ? "mixed"
            : "dom";
      console.error(`[pipeline] strip saved: ${liveOcr.stripPath}`);
    }
  } finally {
    await browser.close();
  }

  // Secondary pass: template ROI OCR on the strip (only if image fallback allowed).
  const needStripOcr =
    !args.textOnly &&
    liveOcr?.stripPath &&
    (liveOcr.citations == null ||
      liveOcr.documents == null ||
      liveOcr.hIndex == null);
  if (needStripOcr) {
    try {
      fallbackOcr = await runRoiOcr(liveOcr.stripPath, {
        authorId,
        outDir: path.join(OUT_DIR, "strip-template-ocr"),
      });
    } catch (e) {
      fallbackOcr = {
        error: e instanceof Error ? e.message : String(e),
      };
    }
  } else {
    fallbackOcr = {
      skipped: true,
      reason: args.textOnly ? "text_only_mode" : "body_text_or_dom_complete",
    };
  }

  const citations = liveOcr.citations ?? fallbackOcr?.citations ?? null;
  const documents = liveOcr.documents ?? fallbackOcr?.documents ?? null;
  const hIndex = liveOcr.hIndex ?? fallbackOcr?.hIndex ?? null;
  const citingDocuments = liveOcr.citingDocuments ?? null;
  const allFound = citations != null && documents != null && hIndex != null;
  const extraction =
    liveOcr?.extraction ||
    (fallbackOcr?.citations != null ? "ocr" : "mixed");

  const result = {
    ok: allFound,
    stage: allFound
      ? extraction === "body_text"
        ? "complete_body_text"
        : "complete"
      : args.textOnly
        ? "text_partial"
        : "ocr_partial",
    runId: RUN_ID,
    mode: args.textOnly ? "text_only" : "ocr_images",
    url,
    authorId,
    extraction,
    screenshot: liveOcr.stripPath
      ? {
          path: liveOcr.stripPath,
          mode: "metrics_strip_live_roi",
          clip: liveOcr.strip,
        }
      : {
          path: null,
          mode: "body_text_only",
          clip: null,
        },
    metrics: { citations, documents, hIndex, citingDocuments, extraction },
    liveOcr,
    fallbackTemplateOcr: fallbackOcr,
    elapsedMs: Date.now() - started,
  };

  // Persist JSON metrics summary only; images are disposable.
  const resultForDisk = {
    ...result,
    screenshot: {
      ...result.screenshot,
      path: args.cleanup ? null : result.screenshot.path,
    },
  };
  await writeFile(
    path.join(OUT_DIR, "pipeline-result.json"),
    JSON.stringify(resultForDisk, null, 2),
    "utf8"
  );

  // Print full result (with paths) so the parent process can OCR-parse then delete.
  console.log(JSON.stringify(result, null, 2));

  if (args.cleanup) {
    await cleanupCaptureArtifacts(result);
  }

  process.exit(allFound ? 0 : 4);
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
