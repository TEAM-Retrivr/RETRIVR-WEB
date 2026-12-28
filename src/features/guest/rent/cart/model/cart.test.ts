/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ItemResponse } from "../../../../../api/client/client.type";
import type { RentalItem } from "../../listing/types";
import {
  addCartEntry,
  cartEntryKey,
  createCartEntry,
  getCartTypeCount,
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
