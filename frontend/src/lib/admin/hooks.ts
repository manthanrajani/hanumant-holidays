"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

/**
 * List filters kept in the URL, so they survive reloads, can be shared, and dashboard links can
 * open a pre-filtered list. Changing any filter except `page` resets to page 1.
 */
export function useUrlFilters<K extends string>(keys: readonly K[]) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const values = useMemo(() => {
    const out = {} as Record<K | "page", string>;
    for (const k of [...keys, "page" as const]) out[k] = params.get(k) ?? "";
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keys is a constant tuple
  }, [params]);

  const set = useCallback(
    (patch: Partial<Record<K | "page", string | number | boolean | null>>) => {
      const sp = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === undefined || v === "" || v === false) sp.delete(k);
        else sp.set(k, String(v));
      }
      if (!("page" in patch)) sp.delete("page");
      const s = sp.toString();
      router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
    },
    [params, router, pathname],
  );

  return { values, page: Math.max(1, Number(values.page) || 1), set };
}
