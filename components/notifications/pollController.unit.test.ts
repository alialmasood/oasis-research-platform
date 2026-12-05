import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { startNotificationPollController } from "./pollController";
import {
  NOTIFICATION_COUNT_POLL_MS,
  NOTIFICATION_FOCUS_COOLDOWN_MS,
  NOTIFICATION_LIST_POLL_MS,
  NOTIFICATION_REFRESH_EVENT,
} from "./pollingConfig";

describe("notification polling config", () => {
  it("uses 30s intervals for count and open-list polling", () => {
    assert.equal(NOTIFICATION_COUNT_POLL_MS, 30_000);
    assert.equal(NOTIFICATION_LIST_POLL_MS, 30_000);
    assert.ok(NOTIFICATION_FOCUS_COOLDOWN_MS > 0);
  });
});

describe("notification pollController", () => {
  const timers: Array<{ id: number; ms: number; fn: () => void }> = [];
  let nextId = 1;
  let visibility: DocumentVisibilityState = "visible";
  const windowListeners = new Map<string, Set<(event?: Event) => void>>();
  const documentListeners = new Map<string, Set<(event?: Event) => void>>();

  function resetMocks() {
    timers.length = 0;
    nextId = 1;
    visibility = "visible";
    windowListeners.clear();
    documentListeners.clear();
  }

  afterEach(() => {
    resetMocks();
  });

  function createController(onTick: () => void | Promise<void>, opts: Partial<Parameters<typeof startNotificationPollController>[0]> = {}) {
    return startNotificationPollController({
      intervalMs: 30_000,
      onTick,
      focusCooldownMs: 1_500,
      getVisibilityState: () => visibility,
      setIntervalFn: (fn: () => void, ms: number) => {
        const id = nextId++;
        timers.push({ id, ms, fn });
        return id;
      },
      clearIntervalFn: (id: number) => {
        const idx = timers.findIndex((t) => t.id === id);
        if (idx >= 0) timers.splice(idx, 1);
      },
      addEventListener: (type: string, listener: () => void) => {
        const set = windowListeners.get(type) ?? new Set();
        set.add(listener);
        windowListeners.set(type, set);
      },
      removeEventListener: (type: string, listener: () => void) => {
        windowListeners.get(type)?.delete(listener);
      },
      addDocumentListener: (type: string, listener: () => void) => {
        const set = documentListeners.get(type) ?? new Set();
        set.add(listener);
        documentListeners.set(type, set);
      },
      removeDocumentListener: (type: string, listener: () => void) => {
        documentListeners.get(type)?.delete(listener);
      },
      ...opts,
    });
  }

  function fireInterval() {
    for (const timer of [...timers]) timer.fn();
  }

  function fire(map: Map<string, Set<(event?: Event) => void>>, type: string) {
    for (const listener of map.get(type) ?? []) listener();
  }

  it("creates a single interval and cleans it on stop", () => {
    let ticks = 0;
    const controller = createController(() => {
      ticks += 1;
    });
    assert.equal(timers.length, 1);
    assert.equal(timers[0]?.ms, 30_000);
    fireInterval();
    assert.equal(ticks, 1);
    controller.stop();
    assert.equal(timers.length, 0);
    fireInterval();
    assert.equal(ticks, 1);
  });

  it("does not start overlapping ticks while a previous tick is in flight", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let started = 0;
    const controller = createController(async () => {
      started += 1;
      await gate;
    });

    fireInterval();
    fireInterval();
    assert.equal(started, 1);
    release();
    await Promise.resolve();
    await Promise.resolve();
    fireInterval();
    assert.equal(started, 2);
    controller.stop();
  });

  it("skips interval ticks while document is hidden and resumes when visible", async () => {
    let ticks = 0;
    const controller = createController(() => {
      ticks += 1;
    });

    visibility = "hidden";
    fireInterval();
    assert.equal(ticks, 0);

    visibility = "visible";
    fire(documentListeners, "visibilitychange");
    await Promise.resolve();
    assert.equal(ticks, 1);
    controller.stop();
  });

  it("refreshes on window focus with cooldown against duplicate bursts", async () => {
    let ticks = 0;
    const controller = createController(() => {
      ticks += 1;
    });

    fire(windowListeners, "focus");
    fire(windowListeners, "pageshow");
    fire(windowListeners, "focus");
    await Promise.resolve();
    assert.equal(ticks, 1);
    controller.stop();
  });

  it("listens for future Firebase-compatible custom refresh event", async () => {
    let ticks = 0;
    const controller = createController(() => {
      ticks += 1;
    });
    fire(windowListeners, NOTIFICATION_REFRESH_EVENT);
    await Promise.resolve();
    assert.equal(ticks, 1);
    assert.equal(NOTIFICATION_REFRESH_EVENT, "oasis:notifications-refresh");
    controller.stop();
  });

  it("does not leave duplicate listeners after stop", () => {
    const controller = createController(() => undefined);
    assert.ok((documentListeners.get("visibilitychange")?.size ?? 0) >= 1);
    assert.ok((windowListeners.get("focus")?.size ?? 0) >= 1);
    controller.stop();
    assert.equal(documentListeners.get("visibilitychange")?.size ?? 0, 0);
    assert.equal(windowListeners.get("focus")?.size ?? 0, 0);
    assert.equal(windowListeners.get("pageshow")?.size ?? 0, 0);
    assert.equal(windowListeners.get(NOTIFICATION_REFRESH_EVENT)?.size ?? 0, 0);
  });
});
