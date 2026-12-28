/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isIsolatedLockerMockDestination,
  isLockerReadMethod,
} from "./locker-write-policy";

test("명시적 동일 출처 로컬 모의 환경만 변경 요청을 허용", () => {
  const page = "http://127.0.0.1:5194/renewal";
  const origin = "http://127.0.0.1:5194";
  assert.equal(isIsolatedLockerMockDestination("true", page, origin), true);
  assert.equal(isIsolatedLockerMockDestination("false", page, origin), false);
  for (const value of [
    "https://retrivr-server.kr",
    "http://127.0.0.1:5195",
    origin + "/api",
    origin + "?mock=true",
    "/api",
    undefined,
  ]) {
    assert.equal(isIsolatedLockerMockDestination("true", page, value), false);
  }
  assert.equal(
    isIsolatedLockerMockDestination(
      "true",
      "https://retrivr.kr/renewal",
      "https://retrivr.kr",
    ),
    false,
  );
  assert.equal(
    isIsolatedLockerMockDestination(
      "true",
      "https://localhost.example.com",
      "https://localhost.example.com",
    ),
    false,
  );
  assert.equal(
    isIsolatedLockerMockDestination(
      "true",
      page,
      "http://test:pass@127.0.0.1:5194",
    ),
    false,
  );
  assert.equal(isLockerReadMethod("get"), true);
  assert.equal(isLockerReadMethod("POST"), false);
});
