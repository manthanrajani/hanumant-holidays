"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { inputCls } from "@/components/admin/ui";
import { ApiError, session } from "@/lib/admin/client";
import type { User } from "@/lib/admin/types";
import { cn } from "@/lib/utils";

/** Only allow redirects back into the admin panel. */
function safeNext(next: string | null) {
  return next && next.startsWith("/admin") && !next.startsWith("//") && !next.startsWith("/admin/login") ? next : "/admin";
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const user = await session.login<User>(String(form.get("email")), String(form.get("password")));
      qc.setQueryData(["me"], user);
      router.replace(safeNext(params.get("next")));
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.status === 429
            ? "Too many attempts. Wait a minute and try again."
            : err.status === 423
              ? err.message
              : err.status === 401
                ? "That email and password don't match."
                : err.message,
        );
      } else {
        setError("Can't reach the server. Check your connection.");
      }
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-sm">
      <div className="mb-8 flex flex-col items-center text-center">
        <span className="relative size-16 overflow-hidden rounded-full bg-white shadow-lg ring-4 ring-white/10">
          <Image src="/brand/logo-160.webp" alt="" fill sizes="64px" unoptimized className="scale-[1.12] object-cover" priority />
        </span>
        <h1 className="mt-5 text-3xl font-semibold text-white">Welcome back</h1>
        <p className="mt-1.5 text-sm text-white/60">Sign in to the Hanumant Holidays admin panel</p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700">
            {error}
          </p>
        )}
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-[0.8rem] font-semibold text-ink-700">
            Email
          </label>
          <input id="email" name="email" type="email" autoComplete="username" required autoFocus className={cn(inputCls, "h-11")} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="password" className="text-[0.8rem] font-semibold text-ink-700">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              required
              className={cn(inputCls, "h-11 pr-11")}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? "Hide password" : "Show password"}
              className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-ink-500 hover:bg-ink-900/5"
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-saffron-500 text-sm font-semibold text-white shadow-sm transition hover:bg-saffron-600 disabled:opacity-60"
        >
          {busy && <LoaderCircle className="size-4 animate-spin" />}
          Sign in
        </button>
        <p className="text-center text-xs text-ink-500">After 5 wrong attempts the account locks for 15 minutes.</p>
      </form>
    </div>
  );
}
