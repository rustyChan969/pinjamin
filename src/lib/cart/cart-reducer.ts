import { MAX_ACTIVE_UNITS, type ItemCategory } from "@/lib/domain/constants";

export interface CartItemSnapshot {
  itemId: string;
  name: string;
  category: ItemCategory | string;
  photoUrl: string | null;
  quantityAvailable: number;
}

export interface CartEntry extends CartItemSnapshot {
  quantity: number;
}

export type CartErrorCode = "QUOTA_LIMIT" | "STOCK_LIMIT";

export interface CartError {
  code: CartErrorCode;
  message: string;
  at: number;
}

export type CartFeedbackKind = "bump" | "shake" | null;

export interface CartState {
  items: Record<string, CartEntry>;
  lastError: CartError | null;
  lastAddedId: string | null;
  feedbackSeq: number;
  feedbackKind: CartFeedbackKind;
  hydrated: boolean;
}

export interface StockUpdateEntry {
  quantityAvailable: number;
  name?: string;
  category?: ItemCategory | string;
  photoUrl?: string | null;
}

export type CartAction =
  | {
      type: "ADD_OR_INCREMENT";
      item: CartItemSnapshot;
      activeBorrowedUnits: number;
      now?: number;
    }
  | { type: "DECREMENT"; itemId: string }
  | {
      type: "SET_QUANTITY";
      itemId: string;
      quantity: number;
      activeBorrowedUnits: number;
      now?: number;
    }
  | { type: "REMOVE_ITEM"; itemId: string }
  | { type: "CLEAR_CART" }
  | {
      type: "SYNC_STOCK";
      stockById: Record<string, StockUpdateEntry>;
      pruneMissing?: boolean;
    }
  | { type: "HYDRATE_CART"; items: Record<string, CartEntry> }
  | { type: "CLEAR_ERROR" };

export const initialCartState: CartState = {
  items: {},
  lastError: null,
  lastAddedId: null,
  feedbackSeq: 0,
  feedbackKind: null,
  hydrated: false,
};

export function getTotalCartUnits(items: Record<string, CartEntry>): number {
  let total = 0;
  for (const entry of Object.values(items)) {
    total += entry.quantity;
  }
  return total;
}

export function getCartItemCount(items: Record<string, CartEntry>): number {
  return Object.keys(items).length;
}

export function getCartEntries(items: Record<string, CartEntry>): CartEntry[] {
  return Object.values(items);
}

export function getRemainingQuota(
  items: Record<string, CartEntry>,
  activeBorrowedUnits: number,
): number {
  const safeBorrowed = Math.max(0, Math.floor(activeBorrowedUnits));
  return Math.max(0, MAX_ACTIVE_UNITS - safeBorrowed - getTotalCartUnits(items));
}

function isValidCartEntry(value: unknown): value is CartEntry {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.itemId === "string" &&
    candidate.itemId.length > 0 &&
    typeof candidate.name === "string" &&
    candidate.name.length > 0 &&
    typeof candidate.category === "string" &&
    (candidate.photoUrl === null || typeof candidate.photoUrl === "string") &&
    typeof candidate.quantityAvailable === "number" &&
    Number.isFinite(candidate.quantityAvailable) &&
    candidate.quantityAvailable > 0 &&
    typeof candidate.quantity === "number" &&
    Number.isFinite(candidate.quantity) &&
    candidate.quantity > 0
  );
}

function sanitizeCartItems(
  rawItems: Record<string, unknown>,
): Record<string, CartEntry> {
  const next: Record<string, CartEntry> = {};
  for (const [key, value] of Object.entries(rawItems)) {
    if (!isValidCartEntry(value)) {
      continue;
    }
    const maxStock = Math.floor(value.quantityAvailable);
    const clampedQty = Math.min(Math.floor(value.quantity), maxStock);
    if (clampedQty <= 0) {
      continue;
    }
    next[key] = {
      itemId: value.itemId,
      name: value.name,
      category: value.category,
      photoUrl: value.photoUrl,
      quantityAvailable: maxStock,
      quantity: clampedQty,
    };
  }
  return next;
}

export function parsePersistedCart(raw: string | null): Record<string, CartEntry> {
  if (!raw) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return sanitizeCartItems(parsed as Record<string, unknown>);
  } catch {
    return {};
  }
}

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case "ADD_OR_INCREMENT": {
      const { item, activeBorrowedUnits } = action;
      const now = action.now ?? Date.now();
      const maxStock = Math.max(0, Math.floor(item.quantityAvailable));
      const existing = state.items[item.itemId];
      const currentQty = existing?.quantity ?? 0;

      if (maxStock <= 0 || currentQty >= maxStock) {
        return {
          ...state,
          lastError: {
            code: "STOCK_LIMIT",
            message: `Stok ${item.name} hanya tersisa ${maxStock} unit.`,
            at: now,
          },
          feedbackKind: "shake",
          feedbackSeq: state.feedbackSeq + 1,
        };
      }

      const safeBorrowed = Math.max(0, Math.floor(activeBorrowedUnits));
      const totalCartUnits = getTotalCartUnits(state.items);
      if (safeBorrowed + totalCartUnits + 1 > MAX_ACTIVE_UNITS) {
        return {
          ...state,
          lastError: {
            code: "QUOTA_LIMIT",
            message: `Batas maksimal ${MAX_ACTIVE_UNITS} unit aktif tercapai.`,
            at: now,
          },
          feedbackKind: "shake",
          feedbackSeq: state.feedbackSeq + 1,
        };
      }

      return {
        ...state,
        items: {
          ...state.items,
          [item.itemId]: {
            itemId: item.itemId,
            name: item.name,
            category: item.category,
            photoUrl: item.photoUrl,
            quantityAvailable: maxStock,
            quantity: currentQty + 1,
          },
        },
        lastError: null,
        lastAddedId: item.itemId,
        feedbackKind: "bump",
        feedbackSeq: state.feedbackSeq + 1,
      };
    }

    case "DECREMENT": {
      const existing = state.items[action.itemId];
      if (!existing) {
        return state;
      }
      if (existing.quantity <= 1) {
        const rest = { ...state.items };
        delete rest[action.itemId];
        return {
          ...state,
          items: rest,
          lastError: null,
          feedbackKind: null,
        };
      }
      return {
        ...state,
        items: {
          ...state.items,
          [action.itemId]: {
            ...existing,
            quantity: existing.quantity - 1,
          },
        },
        lastError: null,
        feedbackKind: null,
      };
    }

    case "SET_QUANTITY": {
      const existing = state.items[action.itemId];
      if (!existing) {
        return state;
      }
      const nextQty = Math.floor(action.quantity);
      if (nextQty <= 0) {
        const rest = { ...state.items };
        delete rest[action.itemId];
        return {
          ...state,
          items: rest,
          lastError: null,
          feedbackKind: null,
        };
      }

      const now = action.now ?? Date.now();
      if (nextQty > existing.quantityAvailable) {
        return {
          ...state,
          lastError: {
            code: "STOCK_LIMIT",
            message: `Stok ${existing.name} hanya tersisa ${existing.quantityAvailable} unit.`,
            at: now,
          },
          feedbackKind: "shake",
          feedbackSeq: state.feedbackSeq + 1,
        };
      }

      const safeBorrowed = Math.max(0, Math.floor(action.activeBorrowedUnits));
      const otherUnits = getTotalCartUnits(state.items) - existing.quantity;
      if (safeBorrowed + otherUnits + nextQty > MAX_ACTIVE_UNITS) {
        return {
          ...state,
          lastError: {
            code: "QUOTA_LIMIT",
            message: `Batas maksimal ${MAX_ACTIVE_UNITS} unit aktif tercapai.`,
            at: now,
          },
          feedbackKind: "shake",
          feedbackSeq: state.feedbackSeq + 1,
        };
      }

      return {
        ...state,
        items: {
          ...state.items,
          [action.itemId]: {
            ...existing,
            quantity: nextQty,
          },
        },
        lastError: null,
        feedbackKind: null,
      };
    }

    case "REMOVE_ITEM": {
      if (!(action.itemId in state.items)) {
        return state;
      }
      const rest = { ...state.items };
      delete rest[action.itemId];
      return {
        ...state,
        items: rest,
        lastError: null,
        feedbackKind: null,
      };
    }

    case "CLEAR_CART": {
      return {
        ...initialCartState,
        feedbackSeq: state.feedbackSeq,
        hydrated: state.hydrated,
      };
    }

    case "SYNC_STOCK": {
      let changed = false;
      const nextItems: Record<string, CartEntry> = {};

      for (const [itemId, entry] of Object.entries(state.items)) {
        const update = action.stockById[itemId];
        if (!update) {
          if (action.pruneMissing) {
            changed = true;
            continue;
          }
          nextItems[itemId] = entry;
          continue;
        }

        const nextStock = Math.max(0, Math.floor(update.quantityAvailable));
        if (nextStock <= 0) {
          changed = true;
          continue;
        }

        const nextQty = Math.min(entry.quantity, nextStock);
        const nextName = update.name ?? entry.name;
        const nextCategory = update.category ?? entry.category;
        const nextPhotoUrl =
          update.photoUrl !== undefined ? update.photoUrl : entry.photoUrl;

        if (
          nextQty !== entry.quantity ||
          nextStock !== entry.quantityAvailable ||
          nextName !== entry.name ||
          nextCategory !== entry.category ||
          nextPhotoUrl !== entry.photoUrl
        ) {
          changed = true;
        }

        nextItems[itemId] = {
          ...entry,
          name: nextName,
          category: nextCategory,
          photoUrl: nextPhotoUrl,
          quantityAvailable: nextStock,
          quantity: nextQty,
        };
      }

      if (!changed) {
        return state;
      }
      return {
        ...state,
        items: nextItems,
      };
    }

    case "HYDRATE_CART": {
      return {
        ...state,
        items: sanitizeCartItems(action.items),
        hydrated: true,
      };
    }

    case "CLEAR_ERROR": {
      if (!state.lastError && !state.feedbackKind) {
        return state;
      }
      return {
        ...state,
        lastError: null,
        feedbackKind: null,
      };
    }

    default:
      return state;
  }
}
