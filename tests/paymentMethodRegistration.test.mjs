import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

// The project already depends on TypeScript. Transpile the pure request and
// redirect-context module so this test works on the existing CI Node version.
const source = await readFile(
  new URL("../src/lib/paymentMethodRegistration.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext },
});
const {
  clearPaymentMethodRegistration,
  createPaymentMethodRequest,
  getPaymentMethodRegistration,
  savePaymentMethodRegistration,
  takePaymentMethodRegistration,
} = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

const key = "retrivr.portone.paymentMethodOption";
const fakeStorage = () => {
  const data = new Map();
  return {
    getItem: (name) => data.get(name) ?? null,
    setItem: (name, value) => data.set(name, value),
    removeItem: (name) => data.delete(name),
  };
};
const org = "test-org";
const now = 1_000_000;
const phoneNumber = "010-0000-0000";

describe("payment method POST contract", () => {
  it("sends the normalized card contact for KG Inicis", () => {
    assert.deepEqual(
      createPaymentMethodRequest(
        getPaymentMethodRegistration("card", "01000000000"),
        "fixture-key",
        true,
      ),
      {
        provider: "KGINICIS",
        billingKey: "fixture-key",
        isDefault: true,
        phoneNumber,
      },
    );
  });
  it("normalizes a ten-digit contact accepted by the backend", () => {
    assert.equal(
      getPaymentMethodRegistration("card", "031 000 0000").phoneNumber,
      "031-000-0000",
    );
  });
  it("rejects missing and invalid contacts before opening PG", () => {
    for (const value of [
      "",
      "010",
      "abc01000000000",
      "11111111111",
      "010000000000",
    ]) {
      assert.equal(getPaymentMethodRegistration("card", value), null);
    }
  });
  it("never sends a previously typed card contact for Kakao Pay", () => {
    assert.deepEqual(
      createPaymentMethodRequest(
        getPaymentMethodRegistration("kakao", phoneNumber),
        "fixture-key",
        false,
      ),
      { provider: "KAKAOPAY", billingKey: "fixture-key", isDefault: false },
    );
  });
});

describe("mobile payment method redirect", () => {
  it("preserves the validated contact across redirect and consumes it once", () => {
    const storage = fakeStorage();
    savePaymentMethodRegistration(
      getPaymentMethodRegistration("card", phoneNumber),
      org,
      storage,
      now,
    );
    const registration = takePaymentMethodRegistration(org, storage, now + 1);
    assert.deepEqual(
      createPaymentMethodRequest(registration, "fixture-key", true),
      {
        provider: "KGINICIS",
        billingKey: "fixture-key",
        isDefault: true,
        phoneNumber,
      },
    );
    assert.equal(storage.getItem(key), null);
    assert.equal(takePaymentMethodRegistration(org, storage, now + 2), null);
  });
  it("does not store card contact when switching to Kakao", () => {
    const storage = fakeStorage();
    savePaymentMethodRegistration(
      getPaymentMethodRegistration("card", phoneNumber),
      org,
      storage,
      now,
    );
    savePaymentMethodRegistration(
      getPaymentMethodRegistration("kakao", phoneNumber),
      org,
      storage,
      now,
    );
    assert.ok(!storage.getItem(key).includes(phoneNumber));
    assert.deepEqual(takePaymentMethodRegistration(org, storage, now + 1), {
      option: "kakao",
    });
  });
  it("discards expired, invalid and other-organization contexts", () => {
    const storage = fakeStorage();
    savePaymentMethodRegistration(
      getPaymentMethodRegistration("card", phoneNumber),
      org,
      storage,
      now,
    );
    assert.equal(
      takePaymentMethodRegistration(org, storage, now + 30 * 60 * 1000),
      null,
    );
    savePaymentMethodRegistration(
      getPaymentMethodRegistration("card", phoneNumber),
      org,
      storage,
      now,
    );
    assert.equal(
      takePaymentMethodRegistration("other-org", storage, now + 1),
      null,
    );
    for (const value of [
      "not-json",
      "null",
      '{"registration":{"option":"card"},"expiresAt":1000001,"organizationId":"test-org"}',
    ]) {
      storage.setItem(key, value);
      assert.equal(takePaymentMethodRegistration(org, storage, now), null);
      assert.equal(storage.getItem(key), null);
    }
  });
  it("clears the contact on abandonment", () => {
    const storage = fakeStorage();
    savePaymentMethodRegistration(
      getPaymentMethodRegistration("card", phoneNumber),
      org,
      storage,
      now,
    );
    clearPaymentMethodRegistration(storage);
    assert.equal(takePaymentMethodRegistration(org, storage, now), null);
  });
  it("accepts the existing legacy Kakao return format but rejects legacy card without contact", () => {
    const storage = fakeStorage();
    storage.setItem(key, "kakao");
    assert.deepEqual(takePaymentMethodRegistration(org, storage, now), {
      option: "kakao",
    });
    storage.setItem(key, "card");
    assert.equal(takePaymentMethodRegistration(org, storage, now), null);
  });
});
