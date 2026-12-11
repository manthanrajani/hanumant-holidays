"use client";

import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export interface EnquiryPrefill {
  destination?: string;
  package_slug?: string;
  travel_month?: string;
  travellers?: number;
  message?: string;
  title?: string;
}

interface Ctx {
  open: (prefill?: EnquiryPrefill) => void;
}

const EnquiryCtx = createContext<Ctx>({ open: () => {} });

const EnquiryDrawer = dynamic(() => import("./EnquiryDrawer"), { ssr: false });

export function EnquiryProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; prefill?: EnquiryPrefill; loaded: boolean }>({
    open: false,
    loaded: false,
  });
  const open = useCallback((prefill?: EnquiryPrefill) => setState({ open: true, prefill, loaded: true }), []);
  const value = useMemo(() => ({ open }), [open]);
  return (
    <EnquiryCtx.Provider value={value}>
      {children}
      {state.loaded && (
        <EnquiryDrawer
          open={state.open}
          prefill={state.prefill}
          onOpenChange={(o) => setState((s) => ({ ...s, open: o }))}
        />
      )}
    </EnquiryCtx.Provider>
  );
}

export const useEnquiry = () => useContext(EnquiryCtx);
