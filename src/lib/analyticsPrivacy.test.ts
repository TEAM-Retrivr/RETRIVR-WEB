/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { initializeGA4, isRenewalPath, trackPageView } from "./analytics";

test("renewal URL은 대여 식별자를 포함해도 GA 초기화·페이지 이벤트를 보내지 않는다", () => {
  assert.equal(isRenewalPath("/renewal"), true);
  assert.equal(isRenewalPath("/RENEWAL/rental-submit"), true);
  assert.equal(isRenewalPath("/renewal-other"), false);
  const mockWindow = {
    location: new URL(
      "https://retrivr.kr/renewal/rental-submit?publicId=fake-id",
    ),
    history: { pushState() {}, replaceState() {} },
    addEventListener() {},
    gtag() {
      assert.fail("GA call forbidden for renewal");
    },
  };
  Object.defineProperty(globalThis, "window", {
    value: mockWindow,
    configurable: true,
  });
  Object.defineProperty(globalThis, "document", {
    value: {
      getElementById() {
        assert.fail("GA script forbidden for renewal");
      },
    },
    configurable: true,
  });
  try {
    initializeGA4();
    trackPageView("/renewal/rental-submit?publicId=fake-id");
    assert.equal(Reflect.get(mockWindow, "ga-disable-G-TEST-ONLY"), true);
  } finally {
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "document");
  }
});
