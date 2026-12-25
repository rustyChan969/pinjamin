"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { CatalogSortMode } from "@/components/catalog/filter-items";
import {
  cartReducer,
  getCartEntries,
  getCartItemCount,
  getRemainingQuota,
  getTotalCartUnits,
  initialCartState,
  parsePersistedCart,
  type CartEntry,
  type CartError,
  type CartFeedbackKind,
  type CartItemSnapshot,
  type StockUpdateEntry,
} from "@/lib/cart/cart-reducer";
import type { ItemCategory } from "@/lib/domain/constants";

export type CatalogViewMode = "grid" | "list";
export type CategoryFilter = "Semua" | ItemCategory;

const CART_STORAGE_KEY = "pinjamin.cart.v1";
const VIEW_MODE_STORAGE_KEY = "pinjamin.viewMode.v1";
const VIEW_MODE_EVENT = "pinjamin:view-mode-change";

let fallbackViewMode: CatalogViewMode | null = null;

function subscribeNoop() {
  return () => {};
}

function subscribeViewMode(onStoreChange: () => void) {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === VIEW_MODE_STORAGE_KEY || event.key === null) {
      fallbackViewMode = null;
      onStoreChange();
    }
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(VIEW_MODE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(VIEW_MODE_EVENT, onStoreChange);
  };
}

function getViewModeSnapshot(): CatalogViewMode {
  if (fallbackViewMode !== null) {
    return fallbackViewMode;
  }
  try {
    const raw = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (raw === "list" || raw === "grid") {
      return raw;
    }
  } catch {
    // Fallback memori digunakan bila storage browser diblokir.
  }
  return "grid";
}

function getViewModeServerSnapshot(): CatalogViewMode {
  return "grid";
}

function persistCartItems(items: Record<string, CartEntry>) {
  try {
    if (Object.keys(items).length === 0) {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } else {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    }
  } catch {
    // Abaikan kegagalan quota penyimpanan browser.
  }
}

interface ResetFilterOptions {
  includeSearch?: boolean;
}

export interface CartStateContextValue {
  items: Record<string, CartEntry>;
  entries: CartEntry[];
  totalUnits: number;
  distinctCount: number;
  remainingQuota: number;
  activeBorrowedUnits: number;
  setActiveBorrowedUnits: (units: number) => void;
  lastError: CartError | null;
  lastAddedId: string | null;
  cartFeedback: { kind: CartFeedbackKind; seq: number };
  addItem: (item: CartItemSnapshot) => void;
  decrementItem: (itemId: string) => void;
  setItemQuantity: (itemId: string, quantity: number) => void;
  removeItem: (itemId: string) => void;
  clearCart: () => void;
  syncStock: (
    stockById: Record<string, StockUpdateEntry>,
    pruneMissing?: boolean,
  ) => void;
  clearError: () => void;
  isHydrated: boolean;
  cartHydrated: boolean;
}

export interface CatalogFilterContextValue {
  viewMode: CatalogViewMode;
  setViewMode: (mode: CatalogViewMode) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedCategory: CategoryFilter;
  setSelectedCategory: (category: CategoryFilter) => void;
  onlyAvailable: boolean;
  setOnlyAvailable: (onlyAvailable: boolean) => void;
  sortBy: CatalogSortMode;
  setSortBy: (sortBy: CatalogSortMode) => void;
  hasActiveFilters: boolean;
  hasOverlayFilters: boolean;
  resetFilters: (options?: ResetFilterOptions) => void;
}

export type CartContextValue = CartStateContextValue & CatalogFilterContextValue;

const CartStateContext = createContext<CartStateContextValue | null>(null);
const CatalogFilterContext = createContext<CatalogFilterContextValue | null>(
  null,
);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, initialCartState);
  const [activeBorrowedUnits, setActiveBorrowedUnitsState] = useState(0);
  const viewMode = useSyncExternalStore(
    subscribeViewMode,
    getViewModeSnapshot,
    getViewModeServerSnapshot,
  );
  const isHydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("Semua");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [sortBy, setSortBy] = useState<CatalogSortMode>("newest");
  const hydratedRef = useRef(false);
  const skipNextPersistRef = useRef(false);

  useEffect(() => {
    let storedCart: Record<string, CartEntry> = {};
    try {
      storedCart = parsePersistedCart(
        window.localStorage.getItem(CART_STORAGE_KEY),
      );
    } catch {
      // Storage tidak tersedia pada konteks privat tertentu.
    } finally {
      hydratedRef.current = true;
      skipNextPersistRef.current = true;
      dispatch({ type: "HYDRATE_CART", items: storedCart });
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === CART_STORAGE_KEY) {
        skipNextPersistRef.current = true;
        dispatch({
          type: "HYDRATE_CART",
          items: parsePersistedCart(event.newValue),
        });
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) {
      return;
    }
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    persistCartItems(state.items);
  }, [state.items]);

  const setActiveBorrowedUnits = useCallback((units: number) => {
    setActiveBorrowedUnitsState(Math.max(0, Math.floor(units)));
  }, []);

  const setViewMode = useCallback((mode: CatalogViewMode) => {
    fallbackViewMode = mode;
    try {
      window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // Abaikan kegagalan penyimpanan browser dan gunakan fallback memori.
    }
    window.dispatchEvent(new Event(VIEW_MODE_EVENT));
  }, []);

  const addItem = useCallback(
    (item: CartItemSnapshot) => {
      dispatch({ type: "ADD_OR_INCREMENT", item, activeBorrowedUnits });
    },
    [activeBorrowedUnits],
  );

  const decrementItem = useCallback((itemId: string) => {
    dispatch({ type: "DECREMENT", itemId });
  }, []);

  const setItemQuantity = useCallback(
    (itemId: string, quantity: number) => {
      dispatch({
        type: "SET_QUANTITY",
        itemId,
        quantity,
        activeBorrowedUnits,
      });
    },
    [activeBorrowedUnits],
  );

  const removeItem = useCallback((itemId: string) => {
    dispatch({ type: "REMOVE_ITEM", itemId });
  }, []);

  const clearCart = useCallback(() => {
    dispatch({ type: "CLEAR_CART" });
  }, []);

  const syncStock = useCallback(
    (stockById: Record<string, StockUpdateEntry>, pruneMissing = false) => {
      dispatch({ type: "SYNC_STOCK", stockById, pruneMissing });
    },
    [],
  );

  const clearError = useCallback(() => {
    dispatch({ type: "CLEAR_ERROR" });
  }, []);

  const resetFilters = useCallback((options?: ResetFilterOptions) => {
    setSelectedCategory("Semua");
    setOnlyAvailable(false);
    setSortBy("newest");
    if (options?.includeSearch) {
      setSearchQuery("");
    }
  }, []);

  const entries = useMemo(() => getCartEntries(state.items), [state.items]);
  const totalUnits = useMemo(
    () => getTotalCartUnits(state.items),
    [state.items],
  );
  const distinctCount = useMemo(
    () => getCartItemCount(state.items),
    [state.items],
  );
  const remainingQuota = useMemo(
    () => getRemainingQuota(state.items, activeBorrowedUnits),
    [state.items, activeBorrowedUnits],
  );
  const hasOverlayFilters = onlyAvailable || sortBy !== "newest";
  const hasActiveFilters = selectedCategory !== "Semua" || hasOverlayFilters;

  const cartValue = useMemo<CartStateContextValue>(
    () => ({
      items: state.items,
      entries,
      totalUnits,
      distinctCount,
      remainingQuota,
      activeBorrowedUnits,
      setActiveBorrowedUnits,
      lastError: state.lastError,
      lastAddedId: state.lastAddedId,
      cartFeedback: {
        kind: state.feedbackKind,
        seq: state.feedbackSeq,
      },
      addItem,
      decrementItem,
      setItemQuantity,
      removeItem,
      clearCart,
      syncStock,
      clearError,
      isHydrated,
      cartHydrated: state.hydrated,
    }),
    [
      state.items,
      state.hydrated,
      entries,
      totalUnits,
      distinctCount,
      remainingQuota,
      activeBorrowedUnits,
      setActiveBorrowedUnits,
      state.lastError,
      state.lastAddedId,
      state.feedbackKind,
      state.feedbackSeq,
      addItem,
      decrementItem,
      setItemQuantity,
      removeItem,
      clearCart,
      syncStock,
      clearError,
      isHydrated,
    ],
  );

  const filterValue = useMemo<CatalogFilterContextValue>(
    () => ({
      viewMode,
      setViewMode,
      searchQuery,
      setSearchQuery,
      selectedCategory,
      setSelectedCategory,
      onlyAvailable,
      setOnlyAvailable,
      sortBy,
      setSortBy,
      hasActiveFilters,
      hasOverlayFilters,
      resetFilters,
    }),
    [
      viewMode,
      setViewMode,
      searchQuery,
      selectedCategory,
      onlyAvailable,
      sortBy,
      hasActiveFilters,
      hasOverlayFilters,
      resetFilters,
    ],
  );

  return (
    <CartStateContext.Provider value={cartValue}>
      <CatalogFilterContext.Provider value={filterValue}>
        {children}
      </CatalogFilterContext.Provider>
    </CartStateContext.Provider>
  );
}

export function useCartState(): CartStateContextValue {
  const ctx = useContext(CartStateContext);
  if (!ctx) {
    throw new Error("useCartState must be used within CartProvider");
  }
  return ctx;
}

export function useCatalogFilters(): CatalogFilterContextValue {
  const ctx = useContext(CatalogFilterContext);
  if (!ctx) {
    throw new Error("useCatalogFilters must be used within CartProvider");
  }
  return ctx;
}

export function useCart(): CartContextValue {
  const cart = useCartState();
  const filters = useCatalogFilters();
  return useMemo(() => ({ ...cart, ...filters }), [cart, filters]);
}
