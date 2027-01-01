import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";
import axios from "axios";

const toModule = async (path, replacements = {}) => {
  let source = await readFile(new URL(path, import.meta.url), "utf8");
  for (const [from, to] of Object.entries(replacements)) {
    source = source.replaceAll(`"${from}"`, `"${to}"`);
  }
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  });
  return (
    "data:text/javascript;base64," + Buffer.from(outputText).toString("base64")
  );
};

const utility = await import(await toModule("../src/utils/passwordReset.ts"));
const sessionModule = await toModule("../src/utils/adminSession.ts");
const coreModule = await toModule("../src/api/core.ts", {
  axios: import.meta.resolve("axios"),
  "../utils/adminSession": sessionModule,
});
const { apiClient, isPasswordResetApi } = await import(coreModule);
const { sendPasswordResetCode, verifyPasswordResetCode, requestPasswordReset } =
  await import(
    await toModule("../src/api/auth/passwordReset.api.ts", {
      "../core": coreModule,
    })
  );

test("OTP and verification deadlines use wall-clock time (including sleep)", () => {
  assert.equal(utility.remainingSeconds(1_600_000, 1_000_001), 600);
  assert.equal(utility.remainingSeconds(1_600_000, 1_600_001), 0);
  assert.equal(utility.formatResetTime(159), "02:39");
  assert.equal(utility.resendCooldownSeconds("42"), 42);
  assert.equal(utility.resendCooldownSeconds(""), 60);
  assert.equal(utility.positiveSeconds(0), false);
});

test("only a valid email, six-digit code and scoped nonempty expiring token qualify", () => {
  assert.equal(utility.isResetEmailValid(" fixture@example.invalid "), true);
  assert.equal(utility.isResetEmailValid("fixture"), false);
  assert.equal(utility.isResetCodeValid("001234"), true);
  assert.equal(utility.isResetCodeValid("00123x"), false);
  const verification = {
    tokenType: "PASSWORD_RESET",
    token: "fixture-only",
    expiresInSeconds: 300,
  };
  assert.equal(utility.validResetVerification(verification), true);
  for (const bad of [
    { tokenType: "SIGNUP" },
    { token: "" },
    { expiresInSeconds: 0 },
  ]) {
    assert.equal(
      utility.validResetVerification({ ...verification, ...bad }),
      false,
    );
  }
  for (const code of [8000, 8001, 8002, 8003]) {
    assert.equal(utility.isInvalidResetTokenCode(code), true);
  }
  assert.equal(utility.isInvalidResetTokenCode(8005), false);
});

test("verified OTP remains visible and disabled; expired OTP is hidden and retry is editable", () => {
  const code = "001234";
  assert.deepEqual(utility.getResetCodeInputState(code, false, 180, false), {
    value: code,
    disabled: false,
  });
  assert.deepEqual(utility.getResetCodeInputState(code, false, 180, true), {
    value: code,
    disabled: true,
  });
  // Successful verification clears the code timer but keeps the entered code.
  assert.deepEqual(utility.getResetCodeInputState(code, true, 0, false), {
    value: code,
    disabled: true,
  });
  // After token or OTP expiry, old values are no longer shown.
  assert.deepEqual(utility.getResetCodeInputState(code, false, 0, false), {
    value: "",
    disabled: true,
  });
  assert.deepEqual(utility.getResetCodeInputState("", false, 600, false), {
    value: "",
    disabled: false,
  });
});

const fixtureBrowser = (t, token = "") => {
  const values = new Map(token ? [["accessToken", token]] : []);
  const events = new EventTarget();
  events.location = { origin: "https://example.invalid" };
  const storage = {
    getItem: (k) => values.get(k) ?? null,
    removeItem: (k) => values.delete(k),
  };
  for (const [key, value] of Object.entries({
    window: events,
    localStorage: storage,
  })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() =>
      before
        ? Object.defineProperty(globalThis, key, before)
        : Reflect.deleteProperty(globalThis, key),
    );
  }
  const adapterBefore = apiClient.defaults.adapter;
  t.after(() => {
    apiClient.defaults.adapter = adapterBefore;
  });
  return { values, events };
};

test("reset uses exact Swagger contract and sends no Authorization even with stale login", async (t) => {
  const b = fixtureBrowser(t, "stale-token");
  const requests = [];
  apiClient.defaults.adapter = async (config) => {
    requests.push({
      url: config.url,
      method: config.method,
      data: JSON.parse(config.data),
      auth: config.headers.Authorization,
    });
    return {
      data: { success: true },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    };
  };
  const email = "fixture@example.invalid";
  const signal = new AbortController().signal;
  await sendPasswordResetCode(email, signal);
  await verifyPasswordResetCode(email, "012345", signal);
  await requestPasswordReset(
    {
      email,
      token: "mock-token",
      newPassword: "MockPass1!",
      confirmPassword: "MockPass1!",
    },
    signal,
  );
  assert.deepEqual(requests, [
    {
      url: "/api/public/v1/email/verification",
      method: "post",
      data: { email, purpose: "PASSWORD_RESET" },
      auth: undefined,
    },
    {
      url: "/api/public/v1/email/verification/verify",
      method: "post",
      data: { email, code: "012345", purpose: "PASSWORD_RESET" },
      auth: undefined,
    },
    {
      url: "/api/admin/v1/auth/password",
      method: "patch",
      data: {
        email,
        purpose: "PASSWORD_RESET",
        token: "mock-token",
        newPassword: "MockPass1!",
        confirmPassword: "MockPass1!",
      },
      auth: undefined,
    },
  ]);
  assert.equal(b.values.get("accessToken"), "stale-token");
});

test("only the exact PATCH password-reset endpoint is treated as unauthenticated", async (t) => {
  fixtureBrowser(t);
  assert.equal(
    isPasswordResetApi("/api/admin/v1/auth/password", "patch"),
    true,
  );
  assert.equal(
    isPasswordResetApi("/api/admin/v1/auth/password", "post"),
    false,
  );
  assert.equal(
    isPasswordResetApi("/api/admin/v1/profile/password", "patch"),
    false,
  );
  assert.equal(
    isPasswordResetApi(
      "https://other.example.invalid/api/admin/v1/auth/password",
      "patch",
    ),
    false,
  );
  let calls = 0;
  apiClient.defaults.adapter = async (config) => {
    calls++;
    return {
      data: { success: true },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    };
  };
  await apiClient.patch(
    "/api/admin/v1/auth/password",
    {},
    { headers: { Authorization: "Bearer stale" } },
  );
  await assert.rejects(
    apiClient.post("/api/admin/v1/auth/password"),
    axios.isCancel,
  );
  await assert.rejects(
    apiClient.patch("/api/admin/v1/profile/password"),
    axios.isCancel,
  );
  assert.equal(calls, 1);
});

test("reset 401 does not invalidate an existing session", async (t) => {
  const b = fixtureBrowser(t, "existing-token");
  apiClient.defaults.adapter = async (config) => {
    throw new axios.AxiosError(
      "fixture",
      "ERR_BAD_REQUEST",
      config,
      undefined,
      {
        status: 401,
        data: {},
        config,
        statusText: "Unauthorized",
        headers: {},
      },
    );
  };
  await assert.rejects(apiClient.patch("/api/admin/v1/auth/password", {}));
  assert.equal(b.values.get("accessToken"), "existing-token");
});
