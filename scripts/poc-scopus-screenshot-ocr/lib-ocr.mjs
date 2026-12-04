/**
 * Shared ROI OCR helpers for the isolated Scopus PoC.
 */
import sharp from "sharp";
import { createWorker, PSM } from "tesseract.js";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

/** Calibrated for 1024×401 Scopus Preview screenshots (metrics row). */
export const ROI_TEMPLATE = {
  baseWidth: 1024,
  baseHeight: 401,
  regions: {
    citations: { left: 140, top: 228, width: 55, height: 34 },
    documents: { left: 245, top: 228, width: 55, height: 34 },
    hIndex: { left: 280, top: 228, width: 50, height: 34 },
  },
};

function scaleRoi(roi, meta) {
  const sx = meta.width / ROI_TEMPLATE.baseWidth;
  const sy = meta.height / ROI_TEMPLATE.baseHeight;
  const left = Math.max(0, Math.floor(roi.left * sx));
  const top = Math.max(0, Math.floor(roi.top * sy));
  const width = Math.min(
    meta.width - left,
    Math.max(1, Math.ceil(roi.width * sx))
  );
  const height = Math.min(
    meta.height - top,
    Math.max(1, Math.ceil(roi.height * sy))
  );
  return { left, top, width, height };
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

async function prepareRoiBuffer(srcPath, roi) {
  const scale = 4;
  return sharp(srcPath)
    .extract(roi)
    .resize({
      width: roi.width * scale,
      height: roi.height * scale,
      kernel: "lanczos3",
    })
    .grayscale()
    .normalize()
    .threshold(168)
    .png()
    .toBuffer();
}

async function ocrDigitRoi(worker, pngBuffer, psm) {
  await worker.setParameters({
    tessedit_char_whitelist: "0123456789,",
    tessedit_pageseg_mode: String(psm),
  });
  const {
    data: { text, confidence },
  } = await worker.recognize(pngBuffer);
  const value = parseDigitResult(text);
  const conf =
    typeof confidence === "number" && Number.isFinite(confidence)
      ? Number(confidence.toFixed(2))
      : null;
  if (value != null && conf != null && conf < 35) {
    return { value: null, confidence: conf, rawText: text.trim() };
  }
  return { value, confidence: conf, rawText: text.trim() };
}

/**
 * @param {string} imagePath
 * @param {{ authorId?: string|null, outDir: string }} opts
 */
export async function runRoiOcr(imagePath, opts) {
  const started = Date.now();
  await mkdir(opts.outDir, { recursive: true });
  const meta = await sharp(imagePath).metadata();
  const worker = await createWorker("eng");
  const cropPaths = {};
  const details = {};

  try {
    for (const [key, templateRoi] of Object.entries(ROI_TEMPLATE.regions)) {
      const roi = scaleRoi(templateRoi, meta);
      const prepared = await prepareRoiBuffer(imagePath, roi);
      const cropPath = path.join(opts.outDir, `roi-${key}.png`);
      await writeFile(cropPath, prepared);
      cropPaths[key] = cropPath;

      let read = await ocrDigitRoi(worker, prepared, PSM.SINGLE_WORD);
      if (read.value == null) {
        read = await ocrDigitRoi(worker, prepared, PSM.SINGLE_LINE);
      }

      details[key] = {
        roi,
        cropPath,
        value: read.value,
        confidence: read.confidence,
        rawText: read.rawText,
      };
    }

    return {
      source: "SCOPUS_SCREENSHOT_OCR",
      authorId: opts.authorId ?? null,
      citations: details.citations.value,
      documents: details.documents.value,
      hIndex: details.hIndex.value,
      details,
      cropPaths,
      image: imagePath,
      imageSize: { width: meta.width, height: meta.height },
      elapsedMs: Date.now() - started,
    };
  } finally {
    await worker.terminate();
  }
}
