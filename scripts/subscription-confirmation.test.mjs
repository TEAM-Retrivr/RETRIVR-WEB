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
const statuses = (start = null, cancel = null) => ({
  paymentConfirmationStatus: start,
  cancellationStatus: cancel,
});
const run = (action, plan, request, read = async () => statuses()) =>
  m.runSubscriptionMutation(action, plan, request, read);
const snapshot = () =>
  m.parseSubscriptionConfirmation(m.getSubscriptionConfirmationSnapshot());

test("202 start never reports success, keeps durable org marker and rejects repeat/other mutation", async (t) => {
  const b = browser(t);
  let calls = 0,
    notifies = 0;
  const stop = m.subscribeToSubscriptionConfirmation(() => notifies++);
  t.after(stop);
  assert.deepEqual(
    await run("start", "MONTHLY", async () => {
      calls++;
      return pending;
    }),
    { outcome: "pending" },
  );
  assert.equal(snapshot().phase, "pending");
  assert.equal(snapshot().action, "start");
  assert.deepEqual(
    await run("cancel", undefined, async () => {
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
  const first = run("start", "MONTHLY", () => {
    calls++;
    return new Promise((r) => (finish = r));
  });
  for (let i = 0; i < 100 && !finish; i++)
    await new Promise((r) => setTimeout(r, 1));
  assert.equal(typeof finish, "function");
  const next = await run("start", "MONTHLY", async () => {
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
  assert.deepEqual(await run("start", "MONTHLY", async () => start), {
    outcome: "completed",
    data: start.data,
  });
  assert.equal(snapshot(), null);
  assert.deepEqual(await run("cancel", undefined, async () => cancel), {
    outcome: "completed",
    data: cancel.data,
  });
  assert.equal(snapshot(), null);
});
test("402 or other definitive 4xx failure releases lock and remains error", async (t) => {
  browser(t);
  const err = { response: { status: 402, data: { code: 12400 } } };
  await assert.rejects(
    run("start", "MONTHLY", async () => {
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
    const result = await run("start", "MONTHLY", async () => {
      if (!response) throw Error("network");
      return response;
    });
    assert.equal(result.outcome, "pending");
    assert.equal(snapshot().phase, "pending");
  }
});
test("fresh terminal start evidence requires the right action and exact marker", async (t) => {
  const b = browser(t);
  await run("start", "MONTHLY", async () => pending);
  const mark = snapshot();
  for (const value of [
    active,
    statuses(null, "SUCCEEDED"),
    statuses(null, null),
    {},
  ]) {
    assert.equal(await m.reconcileSubscriptionFromRead("7", mark, value), null);
    assert.equal(snapshot().id, mark.id);
  }
  b.login("8");
  assert.equal(
    await m.reconcileSubscriptionFromRead("7", mark, statuses("SUCCEEDED")),
    null,
  );
  b.login("7");
  assert.equal(
    await m.reconcileSubscriptionFromRead(
      "7",
      { ...mark, id: "stale" },
      statuses("SUCCEEDED"),
    ),
    null,
  );
  assert.equal(
    await m.reconcileSubscriptionFromRead("7", mark, statuses("SUCCEEDED")),
    "SUCCEEDED",
  );
  assert.equal(snapshot(), null);
});

test("cancel 202 before acceptance retains its lock when cancellation state stays null or stale", async (t) => {
  browser(t);
  await run(
    "cancel",
    undefined,
    async () => pending,
    async () => statuses("SUCCEEDED", "SUCCEEDED"),
  );
  const mark = snapshot();
  for (const value of [
    active,
    statuses("PENDING", "SUCCEEDED"),
    statuses("FAILED", "SUCCEEDED"),
    statuses("SUCCEEDED", null),
  ]) {
    assert.equal(await m.reconcileSubscriptionFromRead("7", mark, value), null);
    assert.equal(snapshot().id, mark.id);
  }
  assert.equal(snapshot().observedPending, undefined);
});

test("a changed pre-existing terminal value is not proof of a new cancellation", async (t) => {
  browser(t);
  await run(
    "cancel",
    undefined,
    async () => pending,
    async () => statuses("SUCCEEDED", "FAILED"),
  );
  const mark = snapshot();
  assert.equal(
    await m.reconcileSubscriptionFromRead(
      "7",
      mark,
      statuses("SUCCEEDED", "SUCCEEDED"),
    ),
    null,
  );
  assert.equal(snapshot().id, mark.id);
});

test("accepted cancel pending can resolve to success even while pass stays active", async (t) => {
  browser(t);
  await run(
    "cancel",
    undefined,
    async () => pending,
    async () => statuses("SUCCEEDED", "SUCCEEDED"),
  );
  const mark = snapshot();
  assert.equal(
    await m.reconcileSubscriptionFromRead("7", mark, {
      ...active,
      ...statuses("SUCCEEDED", "PENDING"),
    }),
    null,
  );
  assert.equal(snapshot().observedPending, true);
  assert.equal(
    await m.reconcileSubscriptionFromRead("7", snapshot(), {
      ...active,
      ...statuses("SUCCEEDED", "SUCCEEDED"),
    }),
    "SUCCEEDED",
  );
  assert.equal(snapshot(), null);
});

test("pending evidence does not survive explicit status reset", async (t) => {
  browser(t);
  await run("cancel", undefined, async () => pending);
  await m.reconcileSubscriptionFromRead(
    "7",
    snapshot(),
    statuses("SUCCEEDED", "PENDING"),
  );
  assert.equal(snapshot().observedPending, true);
  await m.reconcileSubscriptionFromRead(
    "7",
    snapshot(),
    statuses("SUCCEEDED", null),
  );
  assert.equal(snapshot().observedPending, false);
  assert.equal(
    await m.reconcileSubscriptionFromRead(
      "7",
      snapshot(),
      statuses("SUCCEEDED", "SUCCEEDED"),
    ),
    null,
  );
  assert.ok(snapshot());
});

test("accepted cancellation or start terminal failure releases marker without claiming success", async (t) => {
  const b = browser(t);
  for (const [action, i] of [
    ["start", "81"],
    ["cancel", "82"],
  ]) {
    b.login(i);
    await run(
      action,
      action === "start" ? "MONTHLY" : undefined,
      async () => pending,
    );
    const next =
      action === "start"
        ? statuses("PENDING", null)
        : statuses("SUCCEEDED", "PENDING");
    assert.equal(
      await m.reconcileSubscriptionFromRead(i, snapshot(), next),
      null,
    );
    const terminal =
      action === "start"
        ? statuses("FAILED", null)
        : statuses("SUCCEEDED", "FAILED");
    assert.equal(
      await m.reconcileSubscriptionFromRead(i, snapshot(), terminal),
      "FAILED",
    );
    assert.equal(snapshot(), null);
  }
});

test("fresh browser detects server pending and preflight prevents both mutations", async (t) => {
  browser(t);
  let calls = 0;
  for (const v of [
    statuses("PENDING", null),
    statuses("SUCCEEDED", "PENDING"),
  ]) {
    assert.ok(m.getServerPendingAction(v));
    for (const action of ["start", "cancel"]) {
      assert.deepEqual(
        await run(
          action,
          "MONTHLY",
          async () => {
            calls++;
            return pending;
          },
          async () => v,
        ),
        { outcome: "pending" },
      );
      assert.equal(snapshot(), null);
    }
  }
  assert.equal(calls, 0);
});

test("missing fields and failed preflight deny dispatch; null fields are valid", async (t) => {
  browser(t);
  let calls = 0;
  const request = async () => {
    calls++;
    return pending;
  };
  for (const read of [
    async () => active,
    async () => ({ paymentConfirmationStatus: null }),
    async () => {
      throw Error("GET failed");
    },
  ]) {
    await assert.rejects(run("start", "MONTHLY", request, read));
    assert.equal(snapshot(), null);
  }
  assert.equal(calls, 0);
  assert.deepEqual(await run("start", "MONTHLY", request), {
    outcome: "pending",
  });
  assert.equal(calls, 1);
});

test("corrupt marker, unavailable storage and missing authenticated org fail closed", async (t) => {
  const b = browser(t);
  let calls = 0;
  const send = async () => {
    calls++;
    return pending;
  };
  b.values.set("retrivr.subscription-confirmation.v1:7", "invalid");
  assert.deepEqual(await run("start", "MONTHLY", send), {
    outcome: "pending",
  });
  b.values.delete("retrivr.subscription-confirmation.v1:7");
  const original = localStorage.setItem;
  localStorage.setItem = () => {
    throw Error("storage quota");
  };
  await assert.rejects(run("start", "MONTHLY", send));
  localStorage.setItem = original;
  b.values.delete("accessToken");
  await assert.rejects(run("start", "MONTHLY", send));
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
    const result = await run("start", "MONTHLY", async () => {
      throw { response: { status, data: { code } } };
    });
    assert.equal(result.outcome, "pending");
    assert.equal(snapshot().phase, "pending");
  }
  b.login("200");
  const err = { response: { status: 400, data: { code: 12406 } } };
  await assert.rejects(
    run("start", "MONTHLY", async () => {
      throw err;
    }),
    (e) => e === err,
  );
  assert.equal(snapshot(), null);
});

test("positive GET cannot release a submitting marker during an active dispatch", async (t) => {
  browser(t);
  let release;
  const first = run(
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
    await m.reconcileSubscriptionFromRead("7", mark, statuses("SUCCEEDED")),
    null,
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
    baseline: null,
  };
  const key = "retrivr.subscription-confirmation.v1:7";
  b.values.set(key, JSON.stringify(mark));
  held.add(key + ":dispatch");
  assert.equal(
    await m.reconcileSubscriptionFromRead("7", mark, statuses("SUCCEEDED")),
    null,
  );
  assert.equal(snapshot().id, mark.id);
  held.delete(key + ":dispatch");
  assert.equal(
    await m.reconcileSubscriptionFromRead("7", mark, statuses(null, null)),
    null,
  );
  assert.equal(
    await m.reconcileSubscriptionFromRead("7", mark, statuses("SUCCEEDED")),
    "SUCCEEDED",
  );
  assert.equal(snapshot(), null);
});
