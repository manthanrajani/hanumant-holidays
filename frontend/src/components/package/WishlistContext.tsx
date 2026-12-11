"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const KEY = "hh:wishlist";

interface Ctx {
  items: string[];
  has: (slug: string) => boolean;
  toggle: (slug: string) => boolean;
}

const WishlistCtx = createContext<Ctx>({ items: [], has: () => false, toggle: () => false });

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Array.isArray(saved)) setItems(saved);
    } catch {}
  }, []);

  const toggle = useCallback((slug: string) => {
    let added = false;
    setItems((prev) => {
      added = !prev.includes(slug);
      const next = added ? [...prev, slug] : prev.filter((s) => s !== slug);
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
    return added;
  }, []);

  const value = useMemo(() => ({ items, has: (s: string) => items.includes(s), toggle }), [items, toggle]);
  return <WishlistCtx.Provider value={value}>{children}</WishlistCtx.Provider>;
}

export const useWishlist = () => useContext(WishlistCtx);
