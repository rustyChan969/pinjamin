"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

interface NavBadgeState {
  activeLoansCount: number;
  hasOverdue: boolean;
}

interface NavBadgeContextValue extends NavBadgeState {
  setNavBadge: (next: NavBadgeState) => void;
  resetNavBadge: () => void;
}

const DEFAULT_BADGE: NavBadgeState = {
  activeLoansCount: 0,
  hasOverdue: false,
};

const NavBadgeContext = createContext<NavBadgeContextValue>({
  ...DEFAULT_BADGE,
  setNavBadge: () => {},
  resetNavBadge: () => {},
});

export function NavBadgeProvider({ children }: { children: React.ReactNode }) {
  const [badge, setBadgeState] = useState<NavBadgeState>(DEFAULT_BADGE);

  const setNavBadge = useCallback((next: NavBadgeState) => {
    const normalizedCount = Math.max(0, Math.floor(next.activeLoansCount));
    const normalizedOverdue = Boolean(next.hasOverdue);
    setBadgeState((prev) => {
      if (
        prev.activeLoansCount === normalizedCount &&
        prev.hasOverdue === normalizedOverdue
      ) {
        return prev;
      }
      return {
        activeLoansCount: normalizedCount,
        hasOverdue: normalizedOverdue,
      };
    });
  }, []);

  const resetNavBadge = useCallback(() => {
    setBadgeState((prev) =>
      prev.activeLoansCount === 0 && !prev.hasOverdue ? prev : DEFAULT_BADGE,
    );
  }, []);

  const value = useMemo<NavBadgeContextValue>(
    () => ({
      activeLoansCount: badge.activeLoansCount,
      hasOverdue: badge.hasOverdue,
      setNavBadge,
      resetNavBadge,
    }),
    [badge.activeLoansCount, badge.hasOverdue, setNavBadge, resetNavBadge],
  );

  return (
    <NavBadgeContext.Provider value={value}>
      {children}
    </NavBadgeContext.Provider>
  );
}

export function useNavBadge(): NavBadgeContextValue {
  return useContext(NavBadgeContext);
}

export function NavBadgeSync({
  activeLoansCount,
  hasOverdue,
}: NavBadgeState) {
  const { setNavBadge } = useNavBadge();

  useEffect(() => {
    setNavBadge({ activeLoansCount, hasOverdue });
  }, [activeLoansCount, hasOverdue, setNavBadge]);

  return null;
}
