import { describe, expect, it } from "vitest";
import { MAX_ACTIVE_UNITS } from "@/lib/domain/constants";
import {
  cartReducer,
  getRemainingQuota,
  getTotalCartUnits,
  initialCartState,
  parsePersistedCart,
  type CartItemSnapshot,
} from "../cart-reducer";

const itemA: CartItemSnapshot = {
  itemId: "item-a",
  name: "Kabel USB-C",
  category: "Elektronik & Kabel",
  photoUrl: null,
  quantityAvailable: 5,
};

const itemB: CartItemSnapshot = {
  itemId: "item-b",
  name: "Kalkulator Ilmiah",
  category: "Alat Tulis & Kuliah",
  photoUrl: null,
  quantityAvailable: 1,
};

const itemOutOfStock: CartItemSnapshot = {
  itemId: "item-c",
  name: "Payung Lipat",
  category: "Perlengkapan Harian",
  photoUrl: null,
  quantityAvailable: 0,
};

describe("cartReducer", () => {
  it("adds a new item and increments existing quantity up to available stock and quota", () => {
    const step1 = cartReducer(initialCartState, {
      type: "ADD_OR_INCREMENT",
      item: itemA,
      activeBorrowedUnits: 0,
      now: 100,
    });
    expect(step1.items["item-a"]?.quantity).toBe(1);
    expect(step1.lastError).toBeNull();
    expect(step1.lastAddedId).toBe("item-a");
    expect(step1.feedbackKind).toBe("bump");
    expect(step1.feedbackSeq).toBe(1);

    const step2 = cartReducer(step1, {
      type: "ADD_OR_INCREMENT",
      item: itemA,
      activeBorrowedUnits: 0,
      now: 200,
    });
    expect(step2.items["item-a"]?.quantity).toBe(2);
    expect(getTotalCartUnits(step2.items)).toBe(2);
    expect(getRemainingQuota(step2.items, 0)).toBe(MAX_ACTIVE_UNITS - 2);
    expect(step2.feedbackSeq).toBe(2);
  });

  it("enforces combined activeBorrowedUnits + cartUnits <= MAX_ACTIVE_UNITS returning QUOTA_LIMIT", () => {
    const oneInCart = cartReducer(initialCartState, {
      type: "ADD_OR_INCREMENT",
      item: itemA,
      activeBorrowedUnits: 2,
      now: 100,
    });
    expect(oneInCart.items["item-a"]?.quantity).toBe(1);
    expect(getRemainingQuota(oneInCart.items, 2)).toBe(0);

    const blocked = cartReducer(oneInCart, {
      type: "ADD_OR_INCREMENT",
      item: itemB,
      activeBorrowedUnits: 2,
      now: 200,
    });
    expect(blocked.items["item-b"]).toBeUndefined();
    expect(getTotalCartUnits(blocked.items)).toBe(1);
    expect(blocked.lastError).toEqual({
      code: "QUOTA_LIMIT",
      message: `Batas maksimal ${MAX_ACTIVE_UNITS} unit aktif tercapai.`,
      at: 200,
    });
    expect(blocked.feedbackKind).toBe("shake");
    expect(blocked.feedbackSeq).toBe(oneInCart.feedbackSeq + 1);
  });

  it("blocks adding when activeBorrowedUnits is already at MAX_ACTIVE_UNITS", () => {
    const blocked = cartReducer(initialCartState, {
      type: "ADD_OR_INCREMENT",
      item: itemA,
      activeBorrowedUnits: MAX_ACTIVE_UNITS,
      now: 300,
    });
    expect(blocked.items).toEqual({});
    expect(blocked.lastError?.code).toBe("QUOTA_LIMIT");
    expect(blocked.feedbackKind).toBe("shake");
  });

  it("enforces item quantityAvailable returning STOCK_LIMIT for out-of-stock and max-stock items", () => {
    const outBlocked = cartReducer(initialCartState, {
      type: "ADD_OR_INCREMENT",
      item: itemOutOfStock,
      activeBorrowedUnits: 0,
      now: 100,
    });
    expect(outBlocked.items["item-c"]).toBeUndefined();
    expect(outBlocked.lastError?.code).toBe("STOCK_LIMIT");
    expect(outBlocked.feedbackKind).toBe("shake");

    const oneB = cartReducer(initialCartState, {
      type: "ADD_OR_INCREMENT",
      item: itemB,
      activeBorrowedUnits: 0,
      now: 150,
    });
    const maxB = cartReducer(oneB, {
      type: "ADD_OR_INCREMENT",
      item: itemB,
      activeBorrowedUnits: 0,
      now: 200,
    });
    expect(maxB.items["item-b"]?.quantity).toBe(1);
    expect(maxB.lastError).toEqual({
      code: "STOCK_LIMIT",
      message: "Stok Kalkulator Ilmiah hanya tersisa 1 unit.",
      at: 200,
    });
    expect(maxB.feedbackKind).toBe("shake");
  });

  it("decrements quantity and removes the item when reaching 0", () => {
    let state = cartReducer(initialCartState, {
      type: "ADD_OR_INCREMENT",
      item: itemA,
      activeBorrowedUnits: 0,
    });
    state = cartReducer(state, {
      type: "ADD_OR_INCREMENT",
      item: itemA,
      activeBorrowedUnits: 0,
    });
    expect(state.items["item-a"]?.quantity).toBe(2);

    state = cartReducer(state, { type: "DECREMENT", itemId: "item-a" });
    expect(state.items["item-a"]?.quantity).toBe(1);

    state = cartReducer(state, { type: "DECREMENT", itemId: "item-a" });
    expect(state.items["item-a"]).toBeUndefined();
    expect(getTotalCartUnits(state.items)).toBe(0);
  });

  it("supports SET_QUANTITY with removal at 0 and quota/stock caps", () => {
    const start = cartReducer(initialCartState, {
      type: "ADD_OR_INCREMENT",
      item: itemA,
      activeBorrowedUnits: 0,
    });

    const overQuota = cartReducer(start, {
      type: "SET_QUANTITY",
      itemId: "item-a",
      quantity: 3,
      activeBorrowedUnits: 1,
      now: 500,
    });
    expect(overQuota.items["item-a"]?.quantity).toBe(1);
    expect(overQuota.lastError?.code).toBe("QUOTA_LIMIT");

    const updated = cartReducer(start, {
      type: "SET_QUANTITY",
      itemId: "item-a",
      quantity: 2,
      activeBorrowedUnits: 1,
      now: 600,
    });
    expect(updated.items["item-a"]?.quantity).toBe(2);
    expect(updated.lastError).toBeNull();

    const removed = cartReducer(updated, {
      type: "SET_QUANTITY",
      itemId: "item-a",
      quantity: 0,
      activeBorrowedUnits: 1,
    });
    expect(removed.items["item-a"]).toBeUndefined();
  });

  it("syncs live stock, clamping reduced quantities and removing depleted or pruned items", () => {
    let state = cartReducer(initialCartState, {
      type: "ADD_OR_INCREMENT",
      item: itemA,
      activeBorrowedUnits: 0,
    });
    state = cartReducer(state, {
      type: "ADD_OR_INCREMENT",
      item: itemA,
      activeBorrowedUnits: 0,
    });
    state = cartReducer(state, {
      type: "ADD_OR_INCREMENT",
      item: itemB,
      activeBorrowedUnits: 0,
    });

    const synced = cartReducer(state, {
      type: "SYNC_STOCK",
      stockById: {
        "item-a": { quantityAvailable: 1, name: "Kabel USB-C Baru" },
      },
      pruneMissing: true,
    });

    expect(synced.items["item-a"]?.quantity).toBe(1);
    expect(synced.items["item-a"]?.quantityAvailable).toBe(1);
    expect(synced.items["item-a"]?.name).toBe("Kabel USB-C Baru");
    expect(synced.items["item-b"]).toBeUndefined();
  });

  it("safely removes, clears items, clears errors, and parses persisted cart JSON", () => {
    const withA = cartReducer(initialCartState, {
      type: "ADD_OR_INCREMENT",
      item: itemA,
      activeBorrowedUnits: 0,
    });
    const removed = cartReducer(withA, { type: "REMOVE_ITEM", itemId: "item-a" });
    expect(removed.items).toEqual({});

    const cleared = cartReducer(withA, { type: "CLEAR_CART" });
    expect(cleared.items).toEqual({});
    expect(cleared.lastAddedId).toBeNull();

    const errored = cartReducer(initialCartState, {
      type: "ADD_OR_INCREMENT",
      item: itemOutOfStock,
      activeBorrowedUnits: 0,
    });
    expect(errored.lastError).not.toBeNull();
    const errorCleared = cartReducer(errored, { type: "CLEAR_ERROR" });
    expect(errorCleared.lastError).toBeNull();
    expect(errorCleared.feedbackKind).toBeNull();

    expect(parsePersistedCart("not-json")).toEqual({});
    expect(parsePersistedCart(null)).toEqual({});
    const parsed = parsePersistedCart(
      JSON.stringify({
        "item-a": { ...itemA, quantity: 9 },
        "bad-item": { itemId: "bad-item", quantity: 0, quantityAvailable: 1 },
      }),
    );
    expect(parsed["item-a"]?.quantity).toBe(5);
    expect(parsed["bad-item"]).toBeUndefined();
  });

  it("tracks hydrated state across HYDRATE_CART and preserves it on CLEAR_CART", () => {
    expect(initialCartState.hydrated).toBe(false);

    const hydratedEmpty = cartReducer(initialCartState, {
      type: "HYDRATE_CART",
      items: {},
    });
    expect(hydratedEmpty.hydrated).toBe(true);
    expect(hydratedEmpty.items).toEqual({});

    const hydratedWithItem = cartReducer(initialCartState, {
      type: "HYDRATE_CART",
      items: {
        "item-a": { ...itemA, quantity: 1 },
      },
    });
    expect(hydratedWithItem.hydrated).toBe(true);
    expect(hydratedWithItem.items["item-a"]?.quantity).toBe(1);

    const cleared = cartReducer(hydratedWithItem, { type: "CLEAR_CART" });
    expect(cleared.hydrated).toBe(true);
    expect(cleared.items).toEqual({});
  });
});
