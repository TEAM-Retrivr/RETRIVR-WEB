/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ItemResponse } from "../../../../../api/client/client.type";
import type { RentalItem } from "../../listing/types";
import {
  addCartEntry,
  cartEntryKey,
  confirmedCartRemovalKey,
  createCartRequestGuard,
  createCartEntry,
  getCartTypeCount,
  getExistingCartEntryKey,
  hasAvailableSelectedUnit,
  isConfirmedRentalResponse,
  prepareCartRental,
  removeCartEntry,
} from "./cart";

const item: RentalItem = {
  itemId: 9,
  name: "충전기",
  availableQuantity: 3,
  totalQuantity: 5,
  isActive: true,
  rentalDuration: 3,
  description: "",
  guaranteedGoods: "학생증",
};
const unit = { itemUnitId: 21, label: "1번", status: "AVAILABLE" };
const other = { itemUnitId: 22, label: "2번", status: "AVAILABLE" };
const page = (
  items: RentalItem[],
  organizationId = 1,
  nextCursor: number | null = null,
): ItemResponse => ({
  organizationId,
  organizationName: "대여지",
  profileImageUrl: null,
  items,
  nextCursor,
});

test("장바구니의 중복 키 및 UNIT 종류 수", () => {
  const a = createCartEntry(item, unit);
  const b = createCartEntry(item, other);
  const c = createCartEntry({ ...item, itemId: 10 });
  const first = addCartEntry([], a);
  assert.equal(addCartEntry(first, a), first);
  const entries = addCartEntry(addCartEntry(first, b), c);
  assert.equal(entries.length, 3);
  assert.equal(getCartTypeCount(entries), 2);
  assert.deepEqual(removeCartEntry(entries, a.key), [b, c]);
  assert.equal(cartEntryKey(9, 21), a.key);
});

test("다음 페이지의 물품을 찾아 최신 세부 물품과 필수 정보 사용", async () => {
  const updated = { ...item, guaranteedGoods: "신분증" };
  const calls: (number | undefined)[] = [];
  const result = await prepareCartRental(
    {
      list: async (_, params) => {
        calls.push(params?.cursor);
        return params?.cursor ? page([updated]) : page([], 1, 10);
      },
      detail: async () => ({ itemManagementType: "UNIT", itemUnits: [unit] }),
    },
    1,
    createCartEntry(item, unit),
  );
  assert.deepEqual(calls, [undefined, 10]);
  assert.equal(result.item.guaranteedGoods, "신분증");
  assert.equal(result.unit?.itemUnitId, unit.itemUnitId);
});

test("NON-UNIT 단일 물품 요청 준비", async () => {
  const result = await prepareCartRental(
    {
      list: async () => page([item]),
      detail: async () => ({ itemManagementType: "NON_UNIT" }),
    },
    1,
    createCartEntry(item),
  );
  assert.equal(result.unit, undefined);
});

test("다른 기관의 응답, 소진 물품, 만료 유닛 및 관리 타입 변경은 신청을 막는다", async () => {
  const entry = createCartEntry(item, unit);
  const api = {
    list: async () => page([item]),
    detail: async () => ({ itemManagementType: "UNIT", itemUnits: [unit] }),
  };
  await assert.rejects(
    prepareCartRental({ ...api, list: async () => page([item], 2) }, 1, entry),
    /대여 기관/,
  );
  await assert.rejects(
    prepareCartRental(
      { ...api, list: async () => page([{ ...item, availableQuantity: 0 }]) },
      1,
      entry,
    ),
    /대여할 수 없는/,
  );
  await assert.rejects(
    prepareCartRental(
      {
        ...api,
        detail: async () => ({
          itemManagementType: "UNIT",
          itemUnits: [{ ...unit, status: "RENTED" }],
        }),
      },
      1,
      entry,
    ),
    /세부 물품/,
  );
  await assert.rejects(
    prepareCartRental(
      { ...api, detail: async () => ({ itemManagementType: "NON_UNIT" }) },
      1,
      entry,
    ),
    /대여 방식/,
  );
});

test("삭제된 물품과 반복 커서 방어", async () => {
  const entry = createCartEntry(item);
  const detail = async () => ({ itemManagementType: "NON_UNIT" });
  await assert.rejects(
    prepareCartRental({ list: async () => page([]), detail }, 1, entry),
    /더 이상/,
  );
  await assert.rejects(
    prepareCartRental({ list: async () => page([], 1, 5), detail }, 1, entry),
    /목록을 확인/,
  );
});

test("바로 대여할 때 현재 기관 장바구니의 정확한 종류 및 유닛만 연결", () => {
  const entries = [
    createCartEntry(item, unit),
    createCartEntry({ ...item, itemId: 10 }),
  ];
  assert.equal(getExistingCartEntryKey(entries, 9, 21), cartEntryKey(9, 21));
  assert.equal(getExistingCartEntryKey(entries, 10), cartEntryKey(10));
  assert.equal(getExistingCartEntryKey(entries, 9, 22), undefined);
  assert.equal(getExistingCartEntryKey(entries, 9), undefined);
  assert.equal(getExistingCartEntryKey([], 9, 21), undefined);
});

test("응답의 대여 ID·물품 ID·유닛 ID가 일치한 경우에만 접수 확인", () => {
  const response = {
    rentalId: 1,
    itemId: 9,
    itemUnitId: 21,
    requestedAt: "2026-12-28",
  };
  assert.equal(isConfirmedRentalResponse(response, 9, 21), true);
  assert.equal(isConfirmedRentalResponse(response, 9, 22), false);
  assert.equal(isConfirmedRentalResponse(response, 10, 21), false);
  assert.equal(
    isConfirmedRentalResponse({ ...response, rentalId: 0 }, 9, 21),
    false,
  );
  assert.equal(isConfirmedRentalResponse(null, 9, 21), false);
  assert.equal(
    isConfirmedRentalResponse({ ...response, itemUnitId: null }, 9),
    true,
  );
  assert.equal(
    isConfirmedRentalResponse({ ...response, itemUnitId: undefined }, 9),
    true,
  );
  assert.equal(isConfirmedRentalResponse(response, 9), false);
});

test("바로 대여 성공시에만 현재 기관의 일치한 장바구니 키 제거", () => {
  const response = { rentalId: 33, itemId: 9, itemUnitId: 21 };
  const entries = [createCartEntry(item, unit), createCartEntry(item, other)];
  const key = getExistingCartEntryKey(entries, 9, 21);
  const confirmed = confirmedCartRemovalKey(response, 1, 9, 21, key);
  assert.equal(confirmed, key);
  assert.deepEqual(removeCartEntry(entries, confirmed!), [entries[1]]);
  assert.equal(confirmedCartRemovalKey(null, 1, 9, 21, key), undefined);
  assert.equal(confirmedCartRemovalKey(response, 0, 9, 21, key), undefined);
  assert.equal(confirmedCartRemovalKey(response, 1, 9, 22, key), undefined);
  assert.equal(
    confirmedCartRemovalKey(response, 1, 9, 21, entries[1].key),
    undefined,
  );
  assert.equal(
    confirmedCartRemovalKey(response, 1, 9, 21, undefined),
    undefined,
  );
});

test("기관 전환으로 무효화된 이전 요청의 응답과 종료는 무시하고 신규 요청만 진행", async () => {
  const guard = createCartRequestGuard();
  const old = guard.begin()!;
  assert.equal(guard.begin(), null);
  let resolve!: () => void;
  const deferred = new Promise<void>((done) => {
    resolve = done;
  });
  const oldNavigation = deferred.then(() => guard.isCurrent(old));
  guard.invalidate();
  const next = guard.begin()!;
  assert.notEqual(next, old);
  resolve();
  assert.equal(await oldNavigation, false);
  assert.equal(guard.finish(old), false);
  assert.equal(guard.isCurrent(next), true);
  assert.equal(guard.finish(next), true);
  assert.notEqual(guard.begin(), null);
});

test("대여 정보에서 최신 UNIT 상태가 AVAILABLE일 때만 신청 허용", () => {
  assert.equal(
    hasAvailableSelectedUnit(
      { itemManagementType: "UNIT", itemUnits: [unit] },
      21,
    ),
    true,
  );
  assert.equal(
    hasAvailableSelectedUnit(
      { itemManagementType: "UNIT", itemUnits: [unit] },
      22,
    ),
    false,
  );
  assert.equal(
    hasAvailableSelectedUnit(
      {
        itemManagementType: "UNIT",
        itemUnits: [{ ...unit, status: "RENTED" }],
      },
      21,
    ),
    false,
  );
  assert.equal(
    hasAvailableSelectedUnit(
      {
        itemManagementType: "UNIT",
        itemUnits: [{ ...unit, status: undefined }],
      },
      21,
    ),
    false,
  );
  assert.equal(
    hasAvailableSelectedUnit({ itemManagementType: "NON_UNIT" }, 0),
    true,
  );
});
