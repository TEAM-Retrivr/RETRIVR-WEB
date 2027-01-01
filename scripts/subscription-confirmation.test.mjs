import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import ts from "typescript";
const source = await readFile(
  new URL("../src/utils/subscriptionConfirmation.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});
const m = await import(
  "data:text/javascript;base64," + Buffer.from(outputText).toString("base64")
);

const token = (scope) =>
  "f." +
  Buffer.from(
    JSON.stringify({ sub: scope, exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString("base64url") +
  ".f";
function browser(t, locks) {
  const values = new Map([["accessToken", token("7")]]);
  const win = new EventTarget();
  const previous = ["window", "localStorage", "navigator"].map((k) => [
    k,
    Object.getOwnPropertyDescriptor(globalThis, k),
  ]);
  // Use browser-compatible mocks, not version-dependent native Node Web Locks.
  Object.defineProperty(globalThis, "navigator", {
    value: { locks },
    configurable: true,
  });
  Object.defineProperty(globalThis, "window", {
    value: win,
    configurable: true,
  });
  Object.defineProperty(globalThis, "localStorage", {
    value: {
      getItem: (k) => values.get(k) ?? null,
      setItem: (k, v) => values.set(k, v),
      removeItem: (k) => values.delete(k),
    },
    configurable: true,
  });
  t.after(() => {
    for (const [k, d] of previous)
      if (d) Object.defineProperty(globalThis, k, d);
      else Reflect.deleteProperty(globalThis, k);
  });
  return {
    values,
    win,
    login: (scope) => values.set("accessToken", token(scope)),
  };
}
const pending = {
  status: 202,
  data: { code: 12407, message: "결제 결과를 확인하고 있습니다." },
};
const active = {
  subscribed: true,
  subscriptionPlan: "MONTHLY",
  nextBillingAt: "2027-02-01",
};
const snapshot = () =>
  m.parseSubscriptionConfirmation(m.getSubscriptionConfirmationSnapshot());

test("202 start never reports success, keeps durable org marker and rejects repeat/other mutation", async (t) => {
  const b = browser(t);
  let calls = 0,
    notifies = 0;
  const stop = m.subscribeToSubscriptionConfirmation(() => notifies++);
  t.after(stop);
  assert.deepEqual(
    await m.runSubscriptionMutation("start", "MONTHLY", async () => {
      calls++;
      return pending;
    }),
    { outcome: "pending" },
  );
  assert.equal(snapshot().phase, "pending");
  assert.equal(snapshot().action, "start");
  assert.deepEqual(
    await m.runSubscriptionMutation("cancel", undefined, async () => {
      calls++;
      return pending;
    }),
    { outcome: "pending" },
  );
  assert.equal(calls, 1);
  assert.ok(notifies >= 2);
  b.win.dispatchEvent(new Event("storage"));
  assert.ok(notifies >= 3);
  const keys = [...b.values.keys()].filter((k) => k !== "accessToken");
  assert.deepEqual(keys, ["retrivr.subscription-confirmation.v1:7"]);
  assert.equal(
    JSON.stringify(
      [...b.values.entries()].filter(([k]) => k !== "accessToken"),
    ).includes("accessToken"),
    false,
  );
  b.login("8");
  assert.equal(m.getSubscriptionConfirmationSnapshot(), "");
  b.login("7");
  assert.equal(snapshot().phase, "pending");
});
test("same-tab concurrent submissions reserve before dispatch", async (t) => {
  browser(t);
  let calls = 0;
  let finish;
  const first = m.runSubscriptionMutation("start", "MONTHLY", () => {
    calls++;
    return new Promise((r) => (finish = r));
  });
  for (let i = 0; i < 100 && !finish; i++)
    await new Promise((r) => setTimeout(r, 1));
  assert.equal(typeof finish, "function");
  const next = await m.runSubscriptionMutation("start", "MONTHLY", async () => {
    calls++;
    return pending;
  });
  assert.deepEqual(next, { outcome: "pending" });
  assert.equal(snapshot().phase, "submitting");
  finish(pending);
  await first;
  assert.equal(calls, 1);
});
test("200 ACTIVE and CANCELED terminal responses release lock", async (t) => {
  browser(t);
  const start = {
    status: 200,
    data: { status: "ACTIVE", subscriptionId: "fixture" },
  };
  const cancel = {
    status: 200,
    data: { status: "CANCELED", subscriptionId: "fixture" },
  };
  assert.deepEqual(
    await m.runSubscriptionMutation("start", "MONTHLY", async () => start),
    { outcome: "completed", data: start.data },
  );
  assert.equal(snapshot(), null);
  assert.deepEqual(
    await m.runSubscriptionMutation("cancel", undefined, async () => cancel),
    { outcome: "completed", data: cancel.data },
  );
  assert.equal(snapshot(), null);
});
test("402 or other definitive 4xx failure releases lock and remains error", async (t) => {
  browser(t);
  const err = { response: { status: 402, data: { code: 12400 } } };
  await assert.rejects(
    m.runSubscriptionMutation("start", "MONTHLY", async () => {
      throw err;
    }),
    (e) => e === err,
  );
  assert.equal(snapshot(), null);
});
test("202, code 12407, 200 unexpected shape and network ambiguity remain locked", async (t) => {
  const b = browser(t);
  for (const [index, response] of [
    { status: 202, data: {} },
    { status: 200, data: { code: 12407 } },
    { status: 200, data: { status: "START_PENDING" } },
    { status: 200, data: {} },
    null,
  ].entries()) {
    b.login(String(index + 20));
    const result = await m.runSubscriptionMutation(
      "start",
      "MONTHLY",
      async () => {
        if (!response) throw Error("network");
        return response;
      },
    );
    assert.equal(result.outcome, "pending");
    assert.equal(snapshot().phase, "pending");
  }
});
test("fresh positive start evidence clears only exact marker and matching org/plan", async (t) => {
  const b = browser(t);
  await m.runSubscriptionMutation("start", "MONTHLY", async () => pending);
  const mark = snapshot();
  for (const value of [
    { subscribed: false, subscriptionPlan: "MONTHLY", nextBillingAt: null },
    { ...active, subscriptionPlan: "YEARLY" },
    { ...active, nextBillingAt: null },
    {},
  ]) {
    assert.equal(
      await m.confirmStartedSubscriptionFromRead("7", mark, value),
      false,
    );
    assert.equal(snapshot().id, mark.id);
  }
  b.login("8");
  assert.equal(
    await m.confirmStartedSubscriptionFromRead("7", mark, active),
    false,
  );
  b.login("7");
  assert.equal(
    await m.confirmStartedSubscriptionFromRead(
      "7",
      { ...mark, id: "stale" },
      active,
    ),
    false,
  );
  assert.equal(
    await m.confirmStartedSubscriptionFromRead("7", mark, active),
    true,
  );
  assert.equal(snapshot(), null);
});
test("cancel 202 stays locked despite negative membership summary or apparent cancellation", async (t) => {
  browser(t);
  await m.runSubscriptionMutation("cancel", undefined, async () => pending);
  const mark = snapshot();
  for (const x of [
    active,
    { subscribed: false, subscriptionPlan: null, nextBillingAt: null },
    { subscribed: false, subscriptionPlan: "MONTHLY", nextBillingAt: null },
  ]) {
    assert.equal(
      await m.confirmStartedSubscriptionFromRead("7", mark, x),
      false,
    );
    assert.equal(snapshot().id, mark.id);
  }
});
test("corrupt marker, unavailable storage and missing authenticated org fail closed", async (t) => {
  const b = browser(t);
  let calls = 0;
  const send = async () => {
    calls++;
    return pending;
  };
  b.values.set("retrivr.subscription-confirmation.v1:7", "invalid");
  assert.deepEqual(await m.runSubscriptionMutation("start", "MONTHLY", send), {
    outcome: "pending",
  });
  b.values.delete("retrivr.subscription-confirmation.v1:7");
  const original = localStorage.setItem;
  localStorage.setItem = () => {
    throw Error("storage quota");
  };
  await assert.rejects(m.runSubscriptionMutation("start", "MONTHLY", send));
  localStorage.setItem = original;
  b.values.delete("accessToken");
  await assert.rejects(m.runSubscriptionMutation("start", "MONTHLY", send));
  assert.equal(calls, 0);
});

test("ambiguous 4xx conflicts are pending; only documented rejection codes unlock", async (t) => {
  const b = browser(t);
  for (const [index, status, code] of [
    [1, 409, 12302],
    [2, 409, 12304],
    [3, 409, 12405],
    [4, 400, 12403],
    [5, 404, 12305],
    [6, 429, 0],
  ].map((x) => x)) {
    b.login(String(index + 100));
    const result = await m.runSubscriptionMutation(
      "start",
      "MONTHLY",
      async () => {
        throw { response: { status, data: { code } } };
      },
    );
    assert.equal(result.outcome, "pending");
    assert.equal(snapshot().phase, "pending");
  }
  b.login("200");
  const err = { response: { status: 400, data: { code: 12406 } } };
  await assert.rejects(
    m.runSubscriptionMutation("start", "MONTHLY", async () => {
      throw err;
    }),
    (e) => e === err,
  );
  assert.equal(snapshot(), null);
});

test("positive GET cannot release a submitting marker during an active dispatch", async (t) => {
  browser(t);
  let release;
  const first = m.runSubscriptionMutation(
    "start",
    "MONTHLY",
    () => new Promise((resolve) => (release = resolve)),
  );
  for (let i = 0; i < 100 && !release; i++)
    await new Promise((r) => setTimeout(r, 1));
  assert.equal(typeof release, "function");
  const mark = snapshot();
  assert.equal(mark.phase, "submitting");
  assert.equal(
    await m.confirmStartedSubscriptionFromRead("7", mark, active),
    false,
  );
  assert.equal(snapshot().id, mark.id);
  release(pending);
  await first;
  assert.equal(snapshot().phase, "pending");
});

test("restored submitting can confirm from a fresh active GET only with idle browser dispatch proof", async (t) => {
  const held = new Set();
  const locks = {
    request: async (name, options, callback) => {
      if (typeof options === "function") {
        callback = options;
        options = {};
      }
      if (held.has(name) && options.ifAvailable) return callback(null);
      assert.equal(held.has(name), false);
      held.add(name);
      try {
        return await callback({ name });
      } finally {
        held.delete(name);
      }
    },
  };
  const b = browser(t, locks);
  const mark = {
    id: "restored",
    action: "start",
    phase: "submitting",
    plan: "MONTHLY",
  };
  const key = "retrivr.subscription-confirmation.v1:7";
  b.values.set(key, JSON.stringify(mark));
  held.add(key + ":dispatch");
  assert.equal(
    await m.confirmStartedSubscriptionFromRead("7", mark, active),
    false,
  );
  assert.equal(snapshot().id, mark.id);
  held.delete(key + ":dispatch");
  assert.equal(
    await m.confirmStartedSubscriptionFromRead("7", mark, {
      ...active,
      subscribed: false,
    }),
    false,
  );
  assert.equal(
    await m.confirmStartedSubscriptionFromRead("7", mark, active),
    true,
  );
  assert.equal(snapshot(), null);
});
