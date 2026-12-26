import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, open, readFile, unlink, writeFile } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { buildGoogleScholarProfileUrl } from "@/lib/research/externalProfileMetrics";
import { hasXvfbRun, logCaptureEvent, resolveXvfbRunPath } from "./captureRuntime";
import { isScholarProfileHtml } from "./googleScholarValidity";

const SCHOLAR_PAGE_SIZE = 100;
const PROFILE_DIR = path.join(
  process.cwd(),
  "scripts",
  "poc-google-scholar-screenshot",
  ".browser-profile"
);
const PROFILE_LOCK = `${PROFILE_DIR}.lock`;
const MAX_SESSION_MS = 12 * 60 * 1000;
const KILL_GRACE_MS = 800;

export type ScholarChromePageState = {
  url: string;
  title: string;
  html: string;
  text: string;
  profileVisible: boolean;
  challengeVisible: boolean;
  httpStatus: number | null;
  retryAfter: string | null;
};

type CdpResponse = {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { message?: string };
};

type LiveSession = {
  child: ChildProcess;
  close: () => Promise<void>;
};

const liveSessions = new Set<LiveSession>();
let cleanupRegistered = false;
let profileLockHeld = false;

function scholarProfileDir(): string {
  return PROFILE_DIR;
}

export function scholarChromeProfileDir(): string {
  return scholarProfileDir();
}

function findOnPath(command: string): string | null {
  for (const dir of (process.env.PATH || "").split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, command);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function playwrightChromiumPath(): string | null {
  const roots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH?.trim(),
    path.join(os.homedir(), ".cache", "ms-playwright"),
    path.join(process.cwd(), "node_modules", "playwright-core", ".local-browsers"),
  ].filter((value): value is string => Boolean(value));
  for (const root of roots) {
    if (!existsSync(root)) continue;
    let entries: string[] = [];
    try {
      entries = readdirSync(root);
    } catch {
      continue;
    }
    const matches = entries
      .filter((name) => name.startsWith("chromium-") || name.startsWith("chrome-"))
      .sort()
      .reverse();
    for (const name of matches) {
      const found = [
        path.join(root, name, "chrome-linux", "chrome"),
        path.join(root, name, "chrome-linux64", "chrome"),
        path.join(root, name, "chrome-win", "chrome.exe"),
      ].find((candidate) => existsSync(candidate));
      if (found) return found;
    }
  }
  return null;
}

export function findSystemChromePath(): string | null {
  const fromEnv = process.env.GS_BROWSER_PATH?.trim();
  const candidates = [
    fromEnv,
    ...(process.platform === "win32"
      ? [
          path.join(
            process.env.ProgramFiles || "C:\\Program Files",
            "Google",
            "Chrome",
            "Application",
            "chrome.exe"
          ),
          path.join(
            process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)",
            "Google",
            "Chrome",
            "Application",
            "chrome.exe"
          ),
          path.join(
            process.env.LOCALAPPDATA || "",
            "Google",
            "Chrome",
            "Application",
            "chrome.exe"
          ),
        ]
      : [
          "/usr/bin/google-chrome-stable",
          "/usr/bin/google-chrome",
          "/usr/bin/chromium",
          "/usr/bin/chromium-browser",
          "/usr/lib/chromium/chromium",
          "/usr/lib/chromium-browser/chromium-browser",
          "/opt/google/chrome/google-chrome",
          "/opt/google/chrome/chrome",
          "/snap/bin/chromium",
          findOnPath("google-chrome-stable"),
          findOnPath("google-chrome"),
          findOnPath("chromium"),
          findOnPath("chromium-browser"),
        ]),
    playwrightChromiumPath(),
  ];
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return null;
}

export function isScholarChallengePage(input: {
  url?: string;
  title?: string;
  html?: string;
  text?: string;
}): boolean {
  if (isScholarProfileHtml(input.html || "")) return false;
  const blob = `${input.url || ""}\n${input.title || ""}\n${input.html || ""}\n${input.text || ""}`.toLowerCase();
  return /\/sorry\/|captcha|unusual traffic|not a robot|please show you/.test(blob);
}

function allocatePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
    server.on("error", reject);
  });
}

async function waitForJson<T>(url: string, timeoutMs: number): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let lastError = "chrome_debug_unavailable";
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return (await res.json()) as T;
      lastError = `http_${res.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(lastError);
}

function ipv4Parts(host: string): number[] | null {
  const match = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return null;
  return match.slice(1).map((part) => Number(part));
}

export function isBlockedScholarBrowserUrl(raw: string): boolean {
  let url: URL;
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
  const ipv4 = ipv4Parts(host);
  if (!ipv4) return false;
  const [a, b] = ipv4;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31)
  );
}

function listProcessTable(): Array<{ pid: number; ppid: number; args: string }> {
  if (process.platform === "win32") return [];
  try {
    const out = execFileSync("ps", ["-eo", "pid=,ppid=,args="], {
      encoding: "utf8",
    });
    return out
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const match = line.match(/^(\d+)\s+(\d+)\s+(.*)$/);
        if (!match) return null;
        return {
          pid: Number(match[1]),
          ppid: Number(match[2]),
          args: match[3] || "",
        };
      })
      .filter((row): row is { pid: number; ppid: number; args: string } =>
        Boolean(row)
      );
  } catch {
    return [];
  }
}

function collectDescendants(rootPid: number): number[] {
  const rows = listProcessTable();
  const found = new Set<number>([rootPid]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const row of rows) {
      if (found.has(row.ppid) && !found.has(row.pid)) {
        found.add(row.pid);
        grew = true;
      }
    }
  }
  return [...found];
}

function profileProcessIds(): number[] {
  const marker = PROFILE_DIR.replace(/\\/g, "/");
  return listProcessTable()
    .filter((row) => row.args.replace(/\\/g, "/").includes(marker))
    .map((row) => row.pid);
}

function signalPid(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(pid, signal);
  } catch {
    // العملية انتهت مسبقاً
  }
}

export function killScholarProcessTree(child: ChildProcess | null | undefined): void {
  const pid = child?.pid;
  logCaptureEvent("gs_chrome", "cleanup_begin", {
    pid: pid ?? null,
    platform: process.platform,
  });
  if (process.platform === "win32") {
    if (pid) {
      spawn("taskkill", ["/PID", String(pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
    }
    return;
  }
  const pids = new Set<number>([
    ...(pid ? collectDescendants(pid) : []),
    ...profileProcessIds(),
  ]);
  if (pid) {
    try {
      process.kill(-pid, "SIGTERM");
    } catch {
      signalPid(pid, "SIGTERM");
    }
  }
  for (const target of pids) signalPid(target, "SIGTERM");
}

async function killScholarProcessTreeAndWait(
  child: ChildProcess | null | undefined
): Promise<void> {
  killScholarProcessTree(child);
  await new Promise((resolve) => setTimeout(resolve, KILL_GRACE_MS));
  if (process.platform === "win32") {
    logCaptureEvent("gs_chrome", "cleanup_done", { pid: child?.pid ?? null });
    return;
  }
  const leftover = new Set<number>([
    ...(child?.pid ? collectDescendants(child.pid) : []),
    ...profileProcessIds(),
  ]);
  if (child?.pid) {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      signalPid(child.pid, "SIGKILL");
    }
  }
  for (const target of leftover) signalPid(target, "SIGKILL");
  logCaptureEvent("gs_chrome", "cleanup_done", {
    pid: child?.pid ?? null,
    leftover: leftover.size,
  });
}

async function acquireProfileLock(): Promise<void> {
  await mkdir(path.dirname(PROFILE_LOCK), { recursive: true });
  try {
    const handle = await open(PROFILE_LOCK, "wx");
    await handle.writeFile(`${process.pid}-${Date.now()}`, "utf8");
    await handle.close();
    profileLockHeld = true;
    return;
  } catch {
    // القفل موجود: إن مات صاحبه نسرقه، وإلا نرفض التزامن.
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
    if (alive) {
      throw new Error("scholar_browser_busy");
    }
    await writeFile(PROFILE_LOCK, `${process.pid}-${Date.now()}`, "utf8");
    profileLockHeld = true;
  } catch (err) {
    if (err instanceof Error && err.message === "scholar_browser_busy") throw err;
    throw new Error("scholar_browser_busy");
  }
}

async function releaseProfileLock(): Promise<void> {
  if (!profileLockHeld) return;
  profileLockHeld = false;
  await unlink(PROFILE_LOCK).catch(() => undefined);
}

function registerProcessCleanup(): void {
  if (cleanupRegistered) return;
  cleanupRegistered = true;
  const shutdown = () => {
    logCaptureEvent("gs_chrome", "signal_cleanup", {
      sessions: liveSessions.size,
    });
    for (const session of [...liveSessions]) {
      killScholarProcessTree(session.child);
    }
    if (process.platform !== "win32") {
      for (const pid of profileProcessIds()) signalPid(pid, "SIGKILL");
    }
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
  process.on("exit", shutdown);
}

class CdpClient {
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (value: Record<string, unknown>) => void; reject: (err: Error) => void }
  >();
  onEvent: ((msg: CdpResponse) => void) | null = null;

  private constructor(private readonly ws: WebSocket) {
    this.ws.addEventListener("message", (event) => {
      const raw = typeof event.data === "string" ? event.data : "";
      if (!raw) return;
      let msg: CdpResponse;
      try {
        msg = JSON.parse(raw) as CdpResponse;
      } catch {
        return;
      }
      if (typeof msg.id !== "number") {
        this.onEvent?.(msg);
        return;
      }
      const waiter = this.pending.get(msg.id);
      if (!waiter) return;
      this.pending.delete(msg.id);
      if (msg.error) {
        waiter.reject(new Error(msg.error.message || "cdp_error"));
        return;
      }
      waiter.resolve(msg.result || {});
    });
    this.ws.addEventListener("close", () => {
      for (const waiter of this.pending.values()) {
        waiter.reject(new Error("cdp_closed"));
      }
      this.pending.clear();
    });
  }

  static async connect(wsUrl: string): Promise<CdpClient> {
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("cdp_connect_timeout")), 10_000);
      ws.addEventListener("open", () => {
        clearTimeout(timer);
        resolve();
      });
      ws.addEventListener("error", () => {
        clearTimeout(timer);
        reject(new Error("cdp_connect_failed"));
      });
    });
    return new CdpClient(ws);
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`cdp_timeout:${method}`));
      }, 20_000);
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close(): void {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

export type ScholarChromeSession = {
  port: number;
  readState: () => Promise<ScholarChromePageState>;
  screenshotJpeg: () => Promise<Buffer>;
  click: (x: number, y: number) => Promise<void>;
  typeText: (text: string) => Promise<void>;
  pressKey: (key: string) => Promise<void>;
  navigate: (url: string) => Promise<void>;
  close: () => Promise<void>;
};

async function connectToPage(port: number): Promise<CdpClient> {
  const targets = await waitForJson<Array<{ type?: string; webSocketDebuggerUrl?: string }>>(
    `http://127.0.0.1:${port}/json/list`,
    20_000
  );
  const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
  if (!page?.webSocketDebuggerUrl) {
    throw new Error("chrome_page_target_missing");
  }
  const cdp = await CdpClient.connect(page.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");
  await cdp.send("Fetch.enable", {
    patterns: [{ urlPattern: "*", requestStage: "Request" }],
  });
  return cdp;
}

async function evaluateJson<T>(cdp: CdpClient, expression: string): Promise<T> {
  const result = await cdp.send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  const value = (result.result as { value?: T } | undefined)?.value;
  return value as T;
}

export async function openScholarChromeSession(opts?: {
  startUrl?: string;
}): Promise<ScholarChromeSession> {
  registerProcessCleanup();
  if (liveSessions.size >= 1) {
    throw new Error("scholar_browser_busy");
  }
  const chromePath = findSystemChromePath();
  if (!chromePath) {
    throw new Error("chrome_not_found");
  }
  await mkdir(PROFILE_DIR, { recursive: true });
  await acquireProfileLock();
  const port = await allocatePort();
  const linuxNoDisplay =
    process.platform === "linux" &&
    !(process.env.DISPLAY || "").trim() &&
    !(process.env.WAYLAND_DISPLAY || "").trim();
  const xvfbPath = linuxNoDisplay ? resolveXvfbRunPath() : null;
  const useXvfb = Boolean(linuxNoDisplay && xvfbPath && hasXvfbRun());
  const useHeadless = linuxNoDisplay && !useXvfb;

  const buildArgs = (headless: boolean) => [
    `--user-data-dir=${PROFILE_DIR}`,
    `--remote-debugging-port=${port}`,
    "--remote-debugging-address=127.0.0.1",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-dev-shm-usage",
    "--disable-background-networking",
    "--disable-sync",
    "--disable-extensions",
    "--window-size=1280,900",
    ...(headless ? ["--headless=new", "--disable-gpu"] : []),
    opts?.startUrl || "about:blank",
  ];

  const launchOnce = async (headless: boolean) => {
    const chromeArgs = buildArgs(headless);
    logCaptureEvent("gs_chrome", "launch_begin", {
      chromePath,
      headless,
      xvfb: useXvfb && !headless,
      port,
      sandbox: true,
    });
    const child = spawn(
      useXvfb && !headless ? xvfbPath! : chromePath,
      useXvfb && !headless
        ? ["-a", "-s", "-screen 0 1920x1080x24", chromePath, ...chromeArgs]
        : chromeArgs,
      {
        stdio: ["ignore", "ignore", "pipe"],
        windowsHide: false,
        detached: process.platform !== "win32",
      }
    );

    let stderr = "";
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
      if (stderr.length > 4000) stderr = stderr.slice(-4000);
    });

    const launched = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(true), 1500);
      child.once("error", () => {
        clearTimeout(timer);
        resolve(false);
      });
      child.once("exit", () => {
        clearTimeout(timer);
        resolve(false);
      });
    });
    if (!launched) {
      await killScholarProcessTreeAndWait(child);
      throw new Error(stderr.trim().slice(0, 240) || "chrome_launch_failed");
    }

    try {
      await waitForJson(`http://127.0.0.1:${port}/json/version`, 20_000);
      const cdp = await connectToPage(port);
      logCaptureEvent("gs_chrome", "launch_ok", {
        pid: child.pid ?? null,
        port,
        sandbox: true,
      });
      return { child, cdp };
    } catch (err) {
      await killScholarProcessTreeAndWait(child);
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(
        `${detail}${stderr ? ` | ${stderr.trim().slice(0, 160)}` : ""}`
      );
    }
  };

  let launchedSession: { child: ChildProcess; cdp: CdpClient };
  try {
    launchedSession = await launchOnce(useHeadless);
  } catch (err) {
    if (useHeadless || process.platform !== "linux") {
      await releaseProfileLock();
      throw err;
    }
    try {
      launchedSession = await launchOnce(true);
    } catch (headlessErr) {
      await releaseProfileLock();
      throw headlessErr;
    }
  }
  const child = launchedSession.child;
  const cdp = launchedSession.cdp;
  let lastHttpStatus: number | null = null;
  let lastRetryAfter: string | null = null;
  let closed = false;

  cdp.onEvent = (msg) => {
    if (msg.method === "Fetch.requestPaused") {
      const requestId = String(msg.params?.requestId || "");
      const request = msg.params?.request as { url?: string } | undefined;
      const url = String(request?.url || "");
      if (!requestId) return;
      if (isBlockedScholarBrowserUrl(url)) {
        logCaptureEvent("gs_chrome", "blocked_internal_url", {
          url: url.slice(0, 180),
        });
        void cdp
          .send("Fetch.failRequest", {
            requestId,
            errorReason: "AddressUnreachable",
          })
          .catch(() => undefined);
        return;
      }
      void cdp.send("Fetch.continueRequest", { requestId }).catch(() => undefined);
      return;
    }
    if (msg.method === "Network.responseReceived") {
      const response = msg.params?.response as
        | { url?: string; status?: number; headers?: Record<string, string> }
        | undefined;
      const type = String(msg.params?.type || "");
      if (type && type !== "Document") return;
      if (typeof response?.status === "number") {
        lastHttpStatus = response.status;
        const headers = response.headers || {};
        lastRetryAfter =
          headers["retry-after"] || headers["Retry-After"] || lastRetryAfter;
      }
    }
  };

  const session: ScholarChromeSession = {
    port,
    async navigate(url: string) {
      if (isBlockedScholarBrowserUrl(url)) {
        throw new Error("scholar_url_blocked");
      }
      lastHttpStatus = null;
      lastRetryAfter = null;
      await cdp.send("Page.navigate", { url });
    },
    async readState() {
      const state = await evaluateJson<{
        url: string;
        title: string;
        html: string;
        text: string;
      }>(
        cdp,
        `({
          url: location.href,
          title: document.title || "",
          html: document.documentElement ? document.documentElement.outerHTML : "",
          text: document.body ? document.body.innerText : ""
        })`
      );
      const html = String(state?.html || "");
      const url = String(state?.url || "");
      const title = String(state?.title || "");
      const text = String(state?.text || "");
      return {
        url,
        title,
        html,
        text,
        profileVisible: isScholarProfileHtml(html),
        challengeVisible: isScholarChallengePage({ url, title, html, text }),
        httpStatus: lastHttpStatus,
        retryAfter: lastRetryAfter,
      };
    },
    async screenshotJpeg() {
      const shot = await cdp.send("Page.captureScreenshot", {
        format: "jpeg",
        quality: 55,
      });
      const data = typeof shot.data === "string" ? shot.data : "";
      return Buffer.from(data, "base64");
    },
    async click(x: number, y: number) {
      const px = Math.max(0, Math.round(x));
      const py = Math.max(0, Math.round(y));
      await cdp.send("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: px,
        y: py,
      });
      await cdp.send("Input.dispatchMouseEvent", {
        type: "mousePressed",
        x: px,
        y: py,
        button: "left",
        clickCount: 1,
      });
      await cdp.send("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        x: px,
        y: py,
        button: "left",
        clickCount: 1,
      });
    },
    async typeText(text: string) {
      await cdp.send("Input.insertText", { text });
    },
    async pressKey(key: string) {
      await cdp.send("Input.dispatchKeyEvent", {
        type: "keyDown",
        key,
      });
      await cdp.send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key,
      });
    },
    async close() {
      if (closed) return;
      closed = true;
      logCaptureEvent("gs_chrome", "close_begin", { pid: child.pid ?? null });
      cdp.close();
      await killScholarProcessTreeAndWait(child);
      await releaseProfileLock();
      logCaptureEvent("gs_chrome", "close_done", { pid: child.pid ?? null });
    },
  };

  const live: LiveSession = { child, close: () => session.close() };
  liveSessions.add(live);
  const maxTimer = setTimeout(() => {
    logCaptureEvent("gs_chrome", "session_max_duration", {
      maxSessionMs: MAX_SESSION_MS,
    });
    void session.close();
  }, MAX_SESSION_MS);
  const originalClose = session.close.bind(session);
  session.close = async () => {
    clearTimeout(maxTimer);
    liveSessions.delete(live);
    await originalClose();
  };
  live.close = () => session.close();

  return session;
}

export function buildScholarCaptureUrl(userId: string): string {
  return `${buildGoogleScholarProfileUrl(userId)}&pagesize=${SCHOLAR_PAGE_SIZE}`;
}

export async function waitForScholarChromeState(
  session: ScholarChromeSession,
  timeoutMs: number
): Promise<ScholarChromePageState> {
  const deadline = Date.now() + timeoutMs;
  let last = await session.readState();
  while (Date.now() < deadline) {
    if (last.httpStatus === 429) return last;
    if (last.profileVisible || last.challengeVisible) return last;
    await new Promise((r) => setTimeout(r, 400));
    last = await session.readState();
  }
  return last;
}

export async function readScholarProfileWithSystemChrome(
  userId: string
): Promise<ScholarChromePageState> {
  const session = await openScholarChromeSession();
  try {
    await session.navigate(buildScholarCaptureUrl(userId));
    const state = await waitForScholarChromeState(session, 25_000);
    if (state.httpStatus === 429) {
      throw new Error(
        `http_429 retry_after=${state.retryAfter || "unspecified"}`
      );
    }
    return state;
  } finally {
    await session.close();
  }
}

export async function closeAllScholarChromeSessions(): Promise<void> {
  for (const session of [...liveSessions]) {
    await session.close().catch(() => undefined);
  }
}
