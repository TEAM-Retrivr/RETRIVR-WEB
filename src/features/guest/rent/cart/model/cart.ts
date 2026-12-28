import type {
  BorrowerInformationResponse,
  ItemDetailResponse,
  ItemResponse,
} from "../../../../../api/client/client.type";
import {
  isUnitAvailable,
  type RentalItem,
  type RentalUnit,
} from "../../listing/types";

export type CartEntry = {
  key: string;
  itemId: number;
  unitId?: number;
  name: string;
  unitLabel?: string;
  rentalDuration: number;
  guaranteedGoods?: string;
};

export const EMPTY_CART: CartEntry[] = [];

export const cartEntryKey = (itemId: number, unitId?: number) =>
  `${itemId}:${unitId ?? "non-unit"}`;

export const getExistingCartEntryKey = (
  entries: readonly CartEntry[],
  itemId: number,
  unitId?: number,
) => {
  const key = cartEntryKey(itemId, unitId);
  return entries.some((entry) => entry.key === key) ? key : undefined;
};

// A successful HTTP response is insufficient if it identifies a different item.
export const isConfirmedRentalResponse = (
  response:
    | (Pick<BorrowerInformationResponse, "rentalId" | "itemId"> & {
        itemUnitId?: number | null;
      })
    | null
    | undefined,
  itemId: number,
  unitId?: number,
) =>
  !!response &&
  Number.isSafeInteger(response.rentalId) &&
  response.rentalId > 0 &&
  response.itemId === itemId &&
  (response.itemUnitId ?? undefined) === unitId;

export const confirmedCartRemovalKey = (
  response: Parameters<typeof isConfirmedRentalResponse>[0],
  organizationId: number,
  itemId: number,
  unitId: number | undefined,
  routeKey: string | undefined,
) =>
  Number.isSafeInteger(organizationId) &&
  organizationId > 0 &&
  isConfirmedRentalResponse(response, itemId, unitId) &&
  routeKey === cartEntryKey(itemId, unitId)
    ? routeKey
    : undefined;

export const hasAvailableSelectedUnit = (
  detail: ItemDetailResponse | undefined,
  unitId: number,
) =>
  detail?.itemManagementType !== "UNIT" ||
  Boolean(
    detail.itemUnits?.some(
      (unit) => unit.itemUnitId === unitId && isUnitAvailable(unit),
    ),
  );

// A component instance owns only one request. Its layout cleanup invalidates
// pending work synchronously before a new organization/location instance mounts.
export const createCartRequestGuard = () => {
  let generation = 0;
  let active: number | null = null;
  return {
    begin: () => {
      if (active !== null) return null;
      active = ++generation;
      return active;
    },
    isCurrent: (request: number) => active === request,
    finish: (request: number) => {
      if (active !== request) return false;
      active = null;
      return true;
    },
    invalidate: () => {
      active = null;
    },
  };
};

export const createCartEntry = (
  item: RentalItem,
  unit?: RentalUnit,
): CartEntry => ({
  key: cartEntryKey(item.itemId, unit?.itemUnitId),
  itemId: item.itemId,
  unitId: unit?.itemUnitId,
  name: item.name,
  unitLabel: unit?.label,
  rentalDuration: item.rentalDuration,
  guaranteedGoods: item.guaranteedGoods,
});

export const getCartTypeCount = (entries: readonly CartEntry[]) =>
  new Set(entries.map(({ itemId }) => itemId)).size;

export const addCartEntry = (entries: CartEntry[], entry: CartEntry) =>
  entries.some(({ key }) => key === entry.key) ? entries : [...entries, entry];

export const removeCartEntry = (entries: CartEntry[], key: string) =>
  entries.filter((entry) => entry.key !== key);

type CartRentalApi = {
  list: (
    organizationId: number,
    params?: { cursor?: number; size?: number },
  ) => Promise<ItemResponse>;
  detail: (itemId: number) => Promise<ItemDetailResponse>;
};

// 보관 중인 정보는 장바구니 표시용이다. 신청 시 소속, 활성 상태, 수량과 유닛을 다시 확인한다.
export const prepareCartRental = async (
  api: CartRentalApi,
  organizationId: number,
  entry: CartEntry,
) => {
  if (!Number.isSafeInteger(organizationId) || organizationId <= 0)
    throw new Error("대여 기관을 다시 선택해주세요.");
  const cursors = new Set<number>();
  let cursor: number | undefined;
  for (;;) {
    const page = await api.list(organizationId, { cursor, size: 10 });
    if (page.organizationId !== organizationId)
      throw new Error("선택한 대여 기관의 물품 정보를 확인할 수 없습니다.");
    const item = page.items.find(({ itemId }) => itemId === entry.itemId);
    if (item) {
      if (!item.isActive || item.availableQuantity <= 0)
        throw new Error("현재 대여할 수 없는 물품입니다.");
      const detail = await api.detail(item.itemId);
      let unit: RentalUnit | undefined;
      if (detail.itemManagementType === "UNIT") {
        unit = detail.itemUnits?.find(
          (candidate) =>
            candidate.itemUnitId === entry.unitId && isUnitAvailable(candidate),
        );
        if (!unit)
          throw new Error("선택한 세부 물품은 현재 대여할 수 없습니다.");
      } else if (
        detail.itemManagementType !== "NON_UNIT" ||
        entry.unitId !== undefined
      ) {
        throw new Error(
          "물품의 대여 방식이 변경되었습니다. 다시 선택해주세요.",
        );
      }
      return { item, unit, detail, organizationName: page.organizationName };
    }
    const next = page.nextCursor;
    if (typeof next !== "number" || !Number.isSafeInteger(next) || next <= 0)
      throw new Error("해당 물품이 더 이상 대여 목록에 없습니다.");
    if (cursors.has(next) || cursors.size >= 100)
      throw new Error(
        "대여 물품 목록을 확인할 수 없습니다. 다시 시도해주세요.",
      );
    cursors.add(next);
    cursor = next;
  }
};
