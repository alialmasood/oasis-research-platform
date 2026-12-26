import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";

/**
 * Shared helpers for screenshot/DOM capture fallbacks.
 * Never log secrets (API keys, cookies, Authorization, raw HTML dumps).
 */

export type CaptureFailureKind =
  | "browser_launch"
  | "network"
  | "access_denied"
  | "api_permission"
  | "extraction_failed"
  | "timeout"
  | "policy_gate"
  | "missing_deps"
  | "busy"
  | "unknown";

export type CaptureFailure = {
  kind: CaptureFailureKind;
  stage: string;
  detail?: string;
  httpStatus?: number | null;
  retryable: boolean;
};

const SECRET_KEY =
  /(api[_-]?key|authorization|cookie|set-cookie|password|token|secret|credential)/i;

export function isRetryableCaptureFailure(failure: CaptureFailure | null | undefined): boolean {
  if (!failure) return true;
  return failure.retryable;
}

export function shouldUseHeadlessBrowser(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  const forced = (
    env.SCREENSHOT_BROWSER_HEADLESS ||
    env.SCOPUS_POC_HEADLESS ||
    env.RG_POC_HEADLESS ||
    env.GS_POC_HEADLESS ||
    ""
  )
    .trim()
    .toLowerCase();
  if (forced === "1" || forced === "true" || forced === "yes" || forced === "on") {
    return true;
  }
  if (forced === "0" || forced === "false" || forced === "no" || forced === "off") {
    return false;
  }

  const forceHeaded = (
    env.SCREENSHOT_BROWSER_HEADED ||
    env.SCOPUS_POC_HEADED ||
    ""
  )
    .trim()
    .toLowerCase();
  if (
    forceHeaded === "1" ||
    forceHeaded === "true" ||
    forceHeaded === "yes" ||
    forceHeaded === "on"
  ) {
    return false;
  }

  // Ubuntu/Linux: prefer headed when a display exists.
  // Without DISPLAY, callers may still wrap with xvfb-run (see resolveCaptureProcess).
  if (process.platform === "linux") {
    const display = (env.DISPLAY || env.WAYLAND_DISPLAY || "").trim();
    if (display) return false;
    // Default headless only when xvfb-run is unavailable; otherwise prefer headed+xvfb.
    return !hasXvfbRun();
  }

  // Windows desktop: headed works; still allow headless when forced above.
  return false;
}

let xvfbCached: boolean | null = null;
let xvfbPathCached: string | null | undefined;

function findOnPath(command: string): string | null {
  for (const dir of (process.env.PATH || "").split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, command);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function resolveXvfbRunPath(): string | null {
  if (process.platform !== "linux") return null;
  if (xvfbPathCached !== undefined) return xvfbPathCached;
  xvfbPathCached =
    ["/usr/bin/xvfb-run", "/usr/local/bin/xvfb-run", findOnPath("xvfb-run")].find(
      (candidate) => candidate && existsSync(candidate)
    ) || null;
  return xvfbPathCached;
}

export function hasXvfbRun(): boolean {
  if (process.platform !== "linux") return false;
  if (xvfbCached != null) return xvfbCached;
  if (resolveXvfbRunPath()) {
    xvfbCached = true;
    return true;
  }
  try {
    execFileSync("xvfb-run", ["--help"], { stdio: "ignore" });
    xvfbCached = true;
  } catch {
    xvfbCached = false;
  }
  return xvfbCached;
}

/**
 * Choose how to spawn the capture child so Linux production mirrors Windows headed.
 * Uses xvfb-run + headed Chromium when no DISPLAY is available.
 *
 * `scriptArgs` should be pipeline args WITHOUT --headed/--headless; those are appended.
 */
export function resolveCaptureProcess(args: {
  scriptArgs: string[];
  env?: NodeJS.ProcessEnv;
}): {
  command: string;
  args: string[];
  headless: boolean;
  viaXvfb: boolean;
} {
  const env = args.env || process.env;
  const headless = shouldUseHeadlessBrowser(env);
  const nodeArgs = [
    ...args.scriptArgs,
    ...(headless ? ["--headless"] : ["--headed"]),
  ];

  // Prefer headed under Xvfb on Linux servers — closest to local Windows behavior.
  if (!headless && process.platform === "linux" && hasXvfbRun()) {
    const noDisplay =
      !(env.DISPLAY || "").trim() && !(env.WAYLAND_DISPLAY || "").trim();
    if (noDisplay) {
      return {
        command: resolveXvfbRunPath() || "xvfb-run",
        args: [
          "-a",
          "-s",
          "-screen 0 1920x1080x24",
          process.execPath,
          ...nodeArgs,
        ],
        headless: false,
        viaXvfb: true,
      };
    }
  }

  return {
    command: process.execPath,
    args: nodeArgs,
    headless,
    viaXvfb: false,
  };
}

export function createRunId(): string {
  return `${Date.now().toString(36)}-${randomBytes(4).toString("hex")}`;
}

export async function createIsolatedRunDir(
  baseOutputDir: string,
  runId: string
): Promise<string> {
  const dir = path.join(baseOutputDir, `run-${runId}`);
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function removeRunDir(runDir: string | null | undefined): Promise<void> {
  if (!runDir) return;
  try {
    await rm(runDir, { recursive: true, force: true });
  } catch {
    // ignore
  }
}

function redactValue(key: string, value: unknown): unknown {
  if (SECRET_KEY.test(key)) return "[redacted]";
  if (typeof value === "string") {
    if (value.length > 240) return `${value.slice(0, 240)}…`;
    return value;
  }
  return value;
}

export function logCaptureEvent(
  scope: string,
  event: string,
  fields: Record<string, unknown> = {}
): void {
  const safe: Record<string, unknown> = {
    scope,
    event,
    ts: new Date().toISOString(),
    platform: process.platform,
    node: process.version,
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    safe[key] = redactValue(key, value);
  }
  try {
    console.info(JSON.stringify(safe));
  } catch {
    console.info(`[${scope}] ${event}`);
  }
}

export function classifyPipelineFailure(raw: unknown): CaptureFailure {
  if (!raw || typeof raw !== "object") {
    return {
      kind: "unknown",
      stage: "empty_result",
      detail: "pipeline returned no parseable result",
      retryable: true,
    };
  }
  const obj = raw as Record<string, unknown>;
  const stage = typeof obj.stage === "string" ? obj.stage : "unknown";
  const httpStatus =
    typeof obj.httpStatus === "number" && Number.isFinite(obj.httpStatus)
      ? obj.httpStatus
      : null;
  const reason =
    typeof obj.reason === "string"
      ? obj.reason
      : typeof obj.error === "string"
        ? obj.error
        : undefined;
  const detail = reason;
  const lower = `${stage} ${reason || ""}`.toLowerCase();

  if (stage === "profile_not_shown") {
    return { kind: "extraction_failed", stage, detail, httpStatus, retryable: false };
  }
  if (stage === "policy_gate") {
    return { kind: "policy_gate", stage, detail, httpStatus, retryable: false };
  }
  if (
    stage === "navigation_blocked" ||
    httpStatus === 401 ||
    httpStatus === 403 ||
    httpStatus === 429 ||
    /captcha|cloudflare|access denied|forbidden|rate.?limit|unusual traffic|verification required|slide right|bot activity|automated \(bot\)/.test(
      lower
    )
  ) {
    return {
      kind: "access_denied",
      stage,
      detail,
      httpStatus,
      retryable: false,
    };
  }
  if (/timeout|timed out|etimedout/.test(lower)) {
    return { kind: "timeout", stage, detail, httpStatus, retryable: true };
  }
  if (
    /browser|launch|executable|display|missing x server|target closed/.test(lower)
  ) {
    return {
      kind: "browser_launch",
      stage,
      detail,
      httpStatus,
      retryable: true,
    };
  }
  if (/enotfound|econnrefused|econnreset|network|dns|fetch failed/.test(lower)) {
    return { kind: "network", stage, detail, httpStatus, retryable: true };
  }
  if (
    stage === "ocr_partial" ||
    stage === "text_partial" ||
    stage === "extraction" ||
    stage === "partial"
  ) {
    return {
      kind: "extraction_failed",
      stage,
      detail: detail || "metrics digits not found",
      httpStatus,
      retryable: true,
    };
  }
  if (stage === "fatal") {
    return {
      kind: /display|browser|launch/.test(lower)
        ? "browser_launch"
        : "unknown",
      stage,
      detail,
      httpStatus,
      retryable: true,
    };
  }
  return {
    kind: "unknown",
    stage,
    detail,
    httpStatus,
    retryable: true,
  };
}

export function classifyHttpStatus(status: number): CaptureFailure | null {
  if (status === 401) {
    return {
      kind: "api_permission",
      stage: "http",
      detail: "unauthorized",
      httpStatus: status,
      retryable: false,
    };
  }
  if (status === 403 || status === 429) {
    return {
      kind: "access_denied",
      stage: "http",
      detail: status === 429 ? "rate_limited" : "forbidden",
      httpStatus: status,
      retryable: false,
    };
  }
  return null;
}
