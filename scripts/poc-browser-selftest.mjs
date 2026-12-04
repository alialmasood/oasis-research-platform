/**
 * Local browser compatibility self-test (no external network sources).
 * Validates Playwright launch + isolated temp dir on Windows/Ubuntu.
 *
 * Usage:
 *   node scripts/poc-browser-selftest.mjs
 *   SCREENSHOT_BROWSER_HEADLESS=1 node scripts/poc-browser-selftest.mjs
 */
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

function shouldHeadless() {
  const forced = (process.env.SCREENSHOT_BROWSER_HEADLESS || "").trim().toLowerCase();
  if (forced === "1" || forced === "true") return true;
  if (forced === "0" || forced === "false") return false;
  if (process.platform === "linux") {
    return !(process.env.DISPLAY || "").trim() && !(process.env.WAYLAND_DISPLAY || "").trim();
  }
  return false;
}

async function main() {
  const runId = `selftest-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
  const outDir = path.join(root, "scripts", "poc-scopus-screenshot-ocr", "output", `run-${runId}`);
  await mkdir(outDir, { recursive: true });

  const headless = shouldHeadless();
  const report = {
    ok: false,
    stage: "start",
    platform: process.platform,
    node: process.version,
    headless,
    display: process.env.DISPLAY || null,
    runId,
  };

  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch (err) {
    report.stage = "missing_deps";
    report.error = err instanceof Error ? err.message : String(err);
    await writeFile(path.join(outDir, "selftest-result.json"), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    process.exit(1);
  }

  let browser;
  try {
    browser = await chromium.launch({ headless });
    const page = await browser.newPage();
    await page.goto(
      "data:text/html,<html><body><h1>local-selftest</h1><p>Citations 12</p></body></html>",
      { waitUntil: "domcontentloaded", timeout: 15_000 }
    );
    const text = await page.locator("body").innerText();
    if (!/local-selftest/i.test(text)) {
      throw new Error("page_content_mismatch");
    }
    report.ok = true;
    report.stage = "complete";
    report.sampleText = text.slice(0, 80);
  } catch (err) {
    report.stage = "browser_launch";
    report.error = err instanceof Error ? err.message : String(err);
  } finally {
    if (browser) await browser.close().catch(() => undefined);
  }

  await writeFile(path.join(outDir, "selftest-result.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  await rm(outDir, { recursive: true, force: true }).catch(() => undefined);
  process.exit(report.ok ? 0 : 1);
}

main();
