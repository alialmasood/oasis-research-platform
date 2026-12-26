import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { buildGoogleScholarProfileUrl } from "@/lib/research/externalProfileMetrics";
import { hasXvfbRun, resolveXvfbRunPath } from "./captureRuntime";
import { isScholarProfileHtml } from "./googleScholarValidity";

const SCHOLAR_PAGE_SIZE = 100;
const PROFILE_DIR = path.join(
  process.cwd(),
  "scripts",
  "poc-google-scholar-screenshot",
  ".browser-profile"
);

export type ScholarChromePageState = {
  url: string;
  title: string;
  html: string;
  text: string;
  profileVisible: boolean;
  challengeVisible: boolean;
};

type CdpResponse = {
  id?: number;
  result?: Record<string, unknown>;
  error?: { message?: string };
};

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

class CdpClient {
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (value: Record<string, unknown>) => void; reject: (err: Error) => void }
  >();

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
      if (typeof msg.id !== "number") return;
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

function killProcessTree(child: ChildProcess): void {
  if (!child.pid) return;
  try {
    if (process.platform === "win32") {
      spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
      return;
    }
    child.kill("SIGTERM");
  } catch {
    try {
      child.kill("SIGKILL");
    } catch {
      // ignore
    }
  }
}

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
  const chromePath = findSystemChromePath();
  if (!chromePath) {
    throw new Error("chrome_not_found");
  }
  await mkdir(PROFILE_DIR, { recursive: true });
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
    "--window-size=1280,900",
    ...(headless ? ["--headless=new", "--disable-gpu"] : []),
    opts?.startUrl || "about:blank",
  ];

  const launchOnce = async (headless: boolean) => {
    const chromeArgs = buildArgs(headless);
    const child = spawn(
      useXvfb && !headless ? xvfbPath! : chromePath,
      useXvfb && !headless
        ? ["-a", "-s", "-screen 0 1920x1080x24", chromePath, ...chromeArgs]
        : chromeArgs,
      {
        stdio: ["ignore", "ignore", "pipe"],
        windowsHide: false,
        detached: false,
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
      killProcessTree(child);
      throw new Error(stderr.trim().slice(0, 240) || "chrome_launch_failed");
    }

    try {
      await waitForJson(`http://127.0.0.1:${port}/json/version`, 20_000);
      const cdp = await connectToPage(port);
      return { child, cdp };
    } catch (err) {
      killProcessTree(child);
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
    if (useHeadless || process.platform !== "linux") throw err;
    launchedSession = await launchOnce(true);
  }
  const child = launchedSession.child;
  const cdp = launchedSession.cdp;

  const session: ScholarChromeSession = {
    port,
    async navigate(url: string) {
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
      cdp.close();
      killProcessTree(child);
      await new Promise((r) => setTimeout(r, 400));
    },
  };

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
    return await waitForScholarChromeState(session, 25_000);
  } finally {
    await session.close();
  }
}
