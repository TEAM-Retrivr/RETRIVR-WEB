import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const importPureModule = async (path) => {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext },
  });
  return import(
    `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
  );
};

const {
  toPaymentMethodView,
  toActivePaymentMethods,
  getPrimaryPaymentMethodId,
} = await importPureModule("../src/types/paymentMethod.ts");
const { formatPaymentMethodDisplayLabel, formatPaymentMethodOptionLabel } =
  await importPureModule("../src/utils/paymentMethodLabel.ts");

const fixture = {
  paymentMethodId: "card-fixture",
  provider: "KGINICIS",
  status: "ACTIVE",
  isDefault: true,
  registeredAt: "2026-12-31T12:34:56",
  cardIssuer: "SHINHAN_CARD",
  maskedCardNumber: "**** 9876",
};

const view = (overrides) => toPaymentMethodView({ ...fixture, ...overrides });

describe("payment method response display", () => {
  it("maps PortOne issuer codes to Korean names without losing full issuer name", () => {
    const method = view({});
    assert.equal(method.name, "신한카드");
    assert.equal(method.maskedNumber, "**** 9876");
    assert.equal(method.isDefault, true);
    assert.equal(method.registeredAt, fixture.registeredAt);
    assert.equal(formatPaymentMethodDisplayLabel(method), "신한카드 **** 9876");
    assert.equal(
      formatPaymentMethodOptionLabel(method, true),
      "신한카드 **** 9876 (대표)",
    );
    assert.equal(
      formatPaymentMethodOptionLabel(method, false),
      "신한카드 **** 9876",
    );
  });
  it("accepts an issuer name already supplied in Korean", () => {
    assert.equal(view({ cardIssuer: " 현대카드 " }).name, "현대카드");
    assert.equal(view({ cardIssuer: "미래카드" }).name, "미래카드");
    assert.equal(view({ cardIssuer: "KB국민카드" }).name, "KB국민카드");
    assert.equal(view({ cardIssuer: "366" }).name, "신한카드");
    assert.equal(view({ cardIssuer: "381" }).name, "국민카드");
  });
  it("never displays a full synthetic unmasked card number", () => {
    const method = view({ maskedCardNumber: "0000-0000-0000-9876" });
    assert.equal(method.maskedNumber, undefined);
    assert.equal(formatPaymentMethodDisplayLabel(method), "신한카드");
  });
  it("preserves the backend masking and separators exactly", () => {
    assert.equal(
      view({ maskedCardNumber: "0000-****-****-98XX" }).maskedNumber,
      "0000-****-****-98XX",
    );
    assert.equal(
      view({ maskedCardNumber: "0000-00**-****-****" }).maskedNumber,
      "0000-00**-****-****",
    );
    assert.equal(
      view({ maskedCardNumber: "****-0000-****-****" }).maskedNumber,
      "****-0000-****-****",
    );
  });
  it("keeps valid leading and trailing digits, spaces and mask characters", () => {
    for (const number of ["123456-******-9876", "1234 •••• •••• 9876", "XX1234", "9876"]) {
      assert.equal(view({ maskedCardNumber: number }).maskedNumber, number);
      assert.equal(formatPaymentMethodDisplayLabel(view({ maskedCardNumber: number })), `신한카드 ${number}`);
    }
  });
  it("hides unexpectedly unmasked or excessively exposed numbers", () => {
    for (const number of ["1234567890123456", "1234 5678 9012 3456", "123456789012345*", "123456"]) {
      assert.equal(view({ maskedCardNumber: number }).maskedNumber, undefined);
    }
  });
  it("handles null, empty, absent, or malformed card metadata without leaking it", () => {
    for (const number of [
      null,
      undefined,
      " ",
      "****************",
      "invalid-card-number",
      9876,
    ]) {
      assert.equal(view({ maskedCardNumber: number }).maskedNumber, undefined);
      assert.equal(
        formatPaymentMethodDisplayLabel(view({ maskedCardNumber: number })),
        "신한카드",
      );
    }
    for (const issuer of [null, undefined, "  "]) {
      assert.equal(view({ cardIssuer: issuer }).name, "카드");
      assert.equal(
        formatPaymentMethodDisplayLabel(view({ cardIssuer: issuer })),
        "카드 **** 9876",
      );
    }
    assert.equal(
      formatPaymentMethodDisplayLabel(
        view({ cardIssuer: undefined, maskedCardNumber: undefined }),
      ),
      "카드",
    );
  });
  it("keeps KakaoPay and TossPay labels unchanged even when metadata is present", () => {
    for (const [provider, expected] of [
      ["KAKAOPAY", "카카오페이"],
      ["TOSSPAY", "토스페이"],
    ]) {
      const method = view({ provider });
      assert.equal(formatPaymentMethodDisplayLabel(method), expected);
      assert.equal(method.maskedNumber, undefined);
    }
  });
  it("keeps active-list filtering and primary payment selection intact", () => {
    const methods = toActivePaymentMethods([
      { ...fixture, paymentMethodId: "old", status: "DISABLED" },
      {
        ...fixture,
        paymentMethodId: "secondary",
        provider: "KAKAOPAY",
        isDefault: false,
      },
      fixture,
    ]);
    assert.deepEqual(
      methods.map((method) => method.id),
      ["secondary", "card-fixture"],
    );
    assert.equal(getPrimaryPaymentMethodId(methods), "card-fixture");
    assert.equal(toActivePaymentMethods(undefined).length, 0);
  });
});
