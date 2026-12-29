import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const source = await readFile(
  new URL("../src/utils/adminSession.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});
const {
  ADMIN_SESSION_INVALIDATED_EVENT,
  clearAdminSession,
  getAdminSessionExpiresAt,
  hasValidAdminSession,
  invalidateAdminSession,
  subscribeToAdminSession,
} = await import(
  "data:text/javascript;base64," + Buffer.from(outputText).toString("base64")
);

const startTime = 1_800_000_000_000;
const tokenFor = (expiresAt) =>
  "header." +
  Buffer.from(JSON.stringify({ exp: expiresAt / 1000 })).toString("base64url") +
  ".signature";

// Simulate browser lifecycle events and elapsed wall-clock time independently
// of timer execution, including the case where timers are frozen during sleep.
const browser = (t, expiresAt = startTime + 60_000) => {
  let now = startTime;
  let nextTimerId = 0;
  const timers = new Map();
  const values = new Map([["accessToken", tokenFor(expiresAt)]]);
  const win = new EventTarget();
  const doc = new EventTarget();
  doc.visibilityState = "visible";
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "setTimeout", (callback, delay) => {
    const id = ++nextTimerId;
    timers.set(id, { callback, delay });
    return id;
  });
  t.mock.method(globalThis, "clearTimeout", (id) => timers.delete(id));

  const previous = ["window", "document", "localStorage"].map((key) => [
    key,
    Object.getOwnPropertyDescriptor(globalThis, key),
  ]);
  for (const [key, value] of Object.entries({
    window: win,
    document: doc,
    localStorage: storage,
  })) {
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  const cleanups = [];
  t.after(() => {
    for (const cleanup of cleanups) cleanup();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  });

  const states = [];
  const subscribe = () => {
    const cleanup = subscribeToAdminSession(() => {
      states.push(hasValidAdminSession());
    });
    cleanups.push(cleanup);
    return cleanup;
  };
  return {
    win,
    doc,
    storage,
    timers,
    states,
    subscribe,
    advance: (ms) => {
      now += ms;
    },
    fireTimer: () => {
      const [id, timer] = timers.entries().next().value;
      timers.delete(id);
      timer.callback();
    },
  };
};

test("JWT expiry is compared to wall-clock time even after sleep", (t) => {
  const b = browser(t);
  assert.equal(getAdminSessionExpiresAt(), startTime + 60_000);
  assert.equal(hasValidAdminSession(), true);
  b.advance(60_000);
  assert.equal(hasValidAdminSession(), false);
  b.storage.setItem("accessToken", "malformed");
  assert.equal(hasValidAdminSession(), false);
  clearAdminSession();
  assert.equal(hasValidAdminSession(), false);
});

test("focus after sleep immediately detects expired session", (t) => {
  const b = browser(t);
  b.subscribe();
  b.advance(60_000);
  b.win.dispatchEvent(new Event("focus"));
  assert.deepEqual(b.states, [true, false]);
  assert.equal(b.timers.size, 0);
});

test("returning to a visible tab rechecks expiry without waiting for timers", (t) => {
  const b = browser(t);
  b.subscribe();
  b.doc.visibilityState = "hidden";
  b.advance(60_000);
  b.doc.dispatchEvent(new Event("visibilitychange"));
  assert.deepEqual(b.states, [true]);
  b.doc.visibilityState = "visible";
  b.doc.dispatchEvent(new Event("visibilitychange"));
  assert.deepEqual(b.states, [true, false]);
  assert.equal(b.timers.size, 0);
});

test("pageshow checks a restored page even without a focus event", (t) => {
  const b = browser(t);
  b.subscribe();
  b.advance(60_000);
  b.win.dispatchEvent(new Event("pageshow"));
  assert.deepEqual(b.states, [true, false]);
});

test("periodic wall-clock fallback detects sleep without lifecycle events", (t) => {
  const b = browser(t, startTime + 3_600_000);
  b.subscribe();
  assert.equal([...b.timers.values()][0].delay, 30_000);
  b.advance(3_600_000);
  b.fireTimer();
  assert.deepEqual(b.states, [true, false]);
  assert.equal(b.timers.size, 0);
});

test("valid session remains active on resume and is checked at its expiry", (t) => {
  const b = browser(t, startTime + 20_000);
  b.subscribe();
  b.advance(10_000);
  b.win.dispatchEvent(new Event("pageshow"));
  assert.deepEqual(b.states, [true, true]);
  assert.equal(b.timers.size, 1);
  assert.equal([...b.timers.values()][0].delay, 10_001);
  b.advance(10_001);
  b.fireTimer();
  assert.deepEqual(b.states, [true, true, false]);
});

test("session invalidation and cross-tab storage updates are detected", (t) => {
  const b = browser(t);
  b.subscribe();
  for (const key of ["refreshToken", "orgId", "email"]) {
    b.storage.setItem(key, "session-data");
  }
  invalidateAdminSession();
  assert.deepEqual(b.states, [true, false]);
  for (const key of ["accessToken", "refreshToken", "orgId", "email"]) {
    assert.equal(b.storage.getItem(key), null);
  }
  b.storage.setItem("accessToken", tokenFor(startTime + 60_000));
  b.win.dispatchEvent(new Event("storage"));
  assert.deepEqual(b.states, [true, false, true]);
});

test("cleanup removes all lifecycle listeners and the timeout", (t) => {
  const b = browser(t);
  const cleanup = b.subscribe();
  cleanup();
  assert.equal(b.timers.size, 0);
  for (const name of [
    "focus",
    "pageshow",
    "storage",
    ADMIN_SESSION_INVALIDATED_EVENT,
  ])
    b.win.dispatchEvent(new Event(name));
  b.doc.dispatchEvent(new Event("visibilitychange"));
  assert.deepEqual(b.states, [true]);
  assert.equal(b.timers.size, 0);
});
