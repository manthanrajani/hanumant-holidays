"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export function NewsletterForm() {
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex w-full max-w-md gap-2 rounded-full bg-white/5 p-1.5 ring-1 ring-white/15 focus-within:ring-saffron-400"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const email = new FormData(form).get("email");
        if (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email)) {
          toast.error("Please enter a valid email");
          return;
        }
        setBusy(true);
        await new Promise((r) => setTimeout(r, 700)); // POST /api/v1/newsletter
        setBusy(false);
        form.reset();
        toast.success("You're subscribed! Please check your inbox to confirm.");
      }}
    >
      <label htmlFor="nl-email" className="sr-only">
        Email address
      </label>
      <input
        id="nl-email"
        name="email"
        type="email"
        required
        placeholder="Your email address"
        className="min-w-0 flex-1 bg-transparent px-4 text-white outline-none placeholder:text-white/40"
      />
      <button
        type="submit"
        disabled={busy}
        className="inline-flex h-11 items-center gap-2 rounded-full bg-saffron-600 px-5 font-semibold text-white transition hover:bg-saffron-500"
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <>Subscribe <ArrowRight className="size-4" /></>}
      </button>
    </form>
  );
}
