/// <reference types="node" />
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { rentalHomeClient } from "../../rental-home/api/client";
import { requestPlaceSuggestions } from "./placeSuggestions.api";
import {
  mergePlaceResults,
  normalizeSearchKeyword,
  visiblePlaceResults,
} from "./placeSearchResults";

const originalAdapter = rentalHomeClient.defaults.adapter;
afterEach(() => {
  rentalHomeClient.defaults.adapter = originalAdapter;
});
const mock = (data: unknown) => {
  const calls: InternalAxiosRequestConfig[] = [];
  const adapter: AxiosAdapter = async (config) => {
    calls.push(config);
    return { data, status: 200, statusText: "OK", headers: {}, config };
  };
  rentalHomeClient.defaults.adapter = adapter;
  return calls;
};

test("blank search never calls autocomplete", async () => {
  const calls = mock(["unexpected"]);
  assert.deepEqual(await requestPlaceSuggestions("  "), []);
  assert.equal(calls.length, 0);
});

test("autocomplete matches the Swagger GET contract and passes cancellation signal", async () => {
  const calls = mock(["건국학생회"]);
  const controller = new AbortController();
  assert.deepEqual(
    await requestPlaceSuggestions("  건국 ", controller.signal),
    ["건국학생회"],
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "get");
  assert.equal(calls[0].url, "/api/public/v1/organizations/search/suggestions");
  assert.deepEqual(calls[0].params, { keyword: "건국", size: 5 });
  assert.equal(calls[0].signal, controller.signal);
});

test("empty autocomplete response is valid", async () => {
  mock([]);
  assert.deepEqual(await requestPlaceSuggestions("없는 기관"), []);
});

test("malformed autocomplete response is rejected instead of rendered", async () => {
  mock(["건국", { name: "bad" }]);
  await assert.rejects(requestPlaceSuggestions("건국"), /응답을 확인/);
  mock({ suggestions: ["건국"] });
  await assert.rejects(requestPlaceSuggestions("건국"), /응답을 확인/);
});

test("network failure propagates separately from organization search", async () => {
  rentalHomeClient.defaults.adapter = async () => {
    throw Error("offline");
  };
  await assert.rejects(requestPlaceSuggestions("건국"), /offline/);
  assert.deepEqual(
    mergePlaceResults("건국", [{ name: "건국학생회", organizationId: 1 }], []),
    [{ name: "건국학생회", organizationId: 1 }],
  );
});

test("aborted signal prevents stale request dispatch", async () => {
  const calls = mock(["unexpected"]);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(requestPlaceSuggestions("건국", controller.signal), {
    code: "ERR_CANCELED",
  });
  assert.equal(calls.length, 0);
});

test("name-only suggestions remain search terms, not fabricated organization IDs", () => {
  assert.deepEqual(mergePlaceResults("건", [], ["건국학생회"]), [
    { name: "건국학생회" },
  ]);
});

test("deduplicates suggestions but preserves same-name real IDs and server results", () => {
  const real = [
    { name: "건국학생회", organizationId: 1 },
    { name: "건국학생회", organizationId: 2 },
  ];
  assert.deepEqual(
    mergePlaceResults("건국", real, [
      "건국학생회",
      " 건국학생회 ",
      "건국대학교",
      "건국대학교",
      "",
      "건국",
    ]),
    [{ name: "건국대학교" }, ...real],
  );
});

test("normalizes composed Hangul and does not show the current keyword as its own suggestion", () => {
  assert.equal(normalizeSearchKeyword(" 건국 ".normalize("NFD")), "건국");
  assert.deepEqual(
    mergePlaceResults("건국", [], ["건국".normalize("NFD")]),
    [],
  );
});

test("hides previous search and autocomplete results during debounce and clear", () => {
  const real = [{ name: "건국학생회", organizationId: 1 }];
  assert.deepEqual(
    visiblePlaceResults("서울", "건국", real, ["건국대학교"]),
    [],
  );
  assert.deepEqual(visiblePlaceResults("", "건국", real, ["건국대학교"]), []);
  assert.deepEqual(visiblePlaceResults("건국", "건국", real, ["건국대학교"]), [
    { name: "건국대학교" },
    ...real,
  ]);
});
