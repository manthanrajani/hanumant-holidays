"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, KeyRound, LogOut, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, session } from "@/lib/admin/client";
import type { Page } from "@/lib/admin/types";
import { cn } from "@/lib/utils";
import { adminNav } from "./nav";
import { useMe } from "./session";
import { ErrorState, IconBtn, Spinner } from "./ui";

function useNavCounts(enabled: boolean) {
  return useQuery({
    queryKey: ["nav-counts"],
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => {
      const [enquiries, custom, bookings] = await Promise.all([
        api<Page<unknown>>("enquiries?status=new&exclude_type=custom&page_size=1"),
        api<Page<unknown>>("enquiries?status=new&type=custom&page_size=1"),
        api<Page<unknown>>("bookings?needs_attention=true&page_size=1"),
      ]);
      return { "/admin/enquiries": enquiries.total, "/admin/custom-trips": custom.total, "/admin/bookings": bookings.total } as Record<string, number>;
    },
  });
}

function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-3 px-5 py-5">
      <span className="relative size-10 shrink-0 overflow-hidden rounded-full bg-white ring-1 ring-white/10">
        <Image src="/brand/logo-160.webp" alt="" fill sizes="40px" unoptimized className="scale-[1.12] object-cover" />
      </span>
      <span className="leading-none">
        <span className="font-display block text-[1.02rem] font-semibold uppercase tracking-[0.08em] text-white">Hanumant</span>
        <span className="mt-1 block text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-saffron-400">Admin panel</span>
      </span>
    </Link>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: user } = useMe();
  const isAdmin = user?.role === "admin";
  const { data: counts } = useNavCounts(!!user);
  const [signingOut, setSigningOut] = useState(false);

  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <div className="flex h-full flex-col bg-navy-950 text-white/75">
      <Brand />
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-6" aria-label="Admin">
        {adminNav.map((group) => {
          const items = group.items.filter((i) => !i.adminOnly || isAdmin);
          if (!items.length) return null;
          return (
            <div key={group.label}>
              <p className="px-3 pb-1.5 text-[0.65rem] font-bold uppercase tracking-[0.16em] text-white/35">{group.label}</p>
              <ul className="space-y-0.5">
                {items.map(({ href, label, icon: Icon }) => {
                  const on = active(href);
                  const badge = counts?.[href];
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        onClick={onNavigate}
                        aria-current={on ? "page" : undefined}
                        className={cn(
                          "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                          on ? "bg-white/10 text-white" : "hover:bg-white/5 hover:text-white",
                        )}
                      >
                        <Icon className={cn("size-4 shrink-0", on ? "text-saffron-400" : "text-white/45 group-hover:text-white/70")} />
                        <span className="flex-1 truncate">{label}</span>
                        {!!badge && (
                          <span className="rounded-full bg-saffron-500 px-1.5 py-px text-[0.68rem] font-bold tabular-nums text-white">{badge > 99 ? "99+" : badge}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <a href="/" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-white/5 hover:text-white">
          <ExternalLink className="size-4 text-white/45" /> View website
        </a>
        <Link href="/admin/account" onClick={onNavigate} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-white/5 hover:text-white">
          <KeyRound className="size-4 text-white/45" /> Account & password
        </Link>
        <div className="mt-2 flex items-center gap-3 rounded-lg bg-white/5 px-3 py-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-saffron-500 text-sm font-bold text-white">
            {user?.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-semibold text-white">{user?.name}</span>
            <span className="block text-xs capitalize text-white/50">{user?.role}</span>
          </span>
          <IconBtn
            label="Sign out"
            className="text-white/60 hover:bg-white/10 hover:text-white"
            disabled={signingOut}
            onClick={async () => {
              setSigningOut(true);
              await session.logout().catch(() => undefined);
              qc.clear();
              router.replace("/admin/login");
            }}
          >
            <LogOut className="size-4" />
          </IconBtn>
        </div>
      </div>
    </div>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const unauthenticated = me.error instanceof ApiError && me.error.status === 401;
  useEffect(() => {
    if (unauthenticated) router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
  }, [unauthenticated, router, pathname]);

  if (me.isPending || unauthenticated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-sand-50">
        <Spinner className="size-7" />
      </div>
    );
  }
  if (me.isError) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg items-center p-6">
        <ErrorState error={me.error} onRetry={() => me.refetch()} />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#f6f4f0]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <Sidebar />
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-ink-900/8 bg-white/90 px-4 backdrop-blur lg:hidden">
        <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
          <Dialog.Trigger asChild>
            <IconBtn label="Open menu">
              <Menu className="size-5" />
            </IconBtn>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-navy-950/50" />
            <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] outline-none">
              <Dialog.Title className="sr-only">Admin menu</Dialog.Title>
              <Dialog.Description className="sr-only">Navigate the admin panel</Dialog.Description>
              <Sidebar onNavigate={() => setMenuOpen(false)} />
              <Dialog.Close asChild>
                <IconBtn label="Close menu" className="absolute right-3 top-6 text-white/70 hover:bg-white/10 hover:text-white">
                  <X className="size-5" />
                </IconBtn>
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <span className="font-display text-base font-semibold uppercase tracking-[0.08em] text-navy-900">Hanumant Admin</span>
      </header>

      <main className="lg:pl-64">
        <div className="mx-auto max-w-[88rem] px-4 py-6 md:px-8 md:py-8">
          <Suspense
            fallback={
              <div className="flex justify-center py-24">
                <Spinner />
              </div>
            }
          >
            {children}
          </Suspense>
        </div>
      </main>
    </div>
  );
}
