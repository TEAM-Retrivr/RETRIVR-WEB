import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  addCartEntry,
  EMPTY_CART,
  removeCartEntry,
  type CartEntry,
} from "./cart";

type RentalCartState = {
  carts: Record<number, CartEntry[]>;
  add: (organizationId: number, entry: CartEntry) => void;
  remove: (organizationId: number, key: string) => void;
};

export const useRentalCart = create<RentalCartState>()(
  persist(
    (set) => ({
      carts: {},
      add: (organizationId, entry) =>
        set(({ carts }) => ({
          carts: {
            ...carts,
            [organizationId]: addCartEntry(
              carts[organizationId] ?? EMPTY_CART,
              entry,
            ),
          },
        })),
      remove: (organizationId, key) =>
        set(({ carts }) => ({
          carts: {
            ...carts,
            [organizationId]: removeCartEntry(
              carts[organizationId] ?? EMPTY_CART,
              key,
            ),
          },
        })),
    }),
    {
      // 같은 브라우저 탭의 리뉴얼 대여 흐름에서만 장바구니를 보존한다.
      name: "renewal-rental-cart",
      storage: createJSONStorage(() => sessionStorage),
      partialize: ({ carts }) => ({ carts }),
    },
  ),
);
