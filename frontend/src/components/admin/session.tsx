"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { ApiError, session } from "@/lib/admin/client";
import type { User } from "@/lib/admin/types";

function makeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 20_000,
        refetchOnWindowFocus: true,
        // Don't hammer the API on 4xx: those won't fix themselves.
        retry: (n, err) => n < 2 && !(err instanceof ApiError && err.status < 500),
      },
    },
    queryCache: new QueryCache(),
    mutationCache: new MutationCache(),
  });
}

export function AdminProviders({ children }: { children: ReactNode }) {
  const [client] = useState(makeClient);
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster position="top-right" richColors closeButton />
    </QueryClientProvider>
  );
}

export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: () => session.me<User>(), staleTime: 5 * 60_000, retry: false });
}

/** The signed-in user. Only call below the panel shell, which renders once the user has loaded. */
export function useUser(): User & { isAdmin: boolean } {
  const { data } = useMe();
  if (!data) throw new Error("useUser() used outside the signed-in admin shell");
  return { ...data, isAdmin: data.role === "admin" };
}
