"use client";

import { Check, X } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { inputCls } from "./ui";

type Opt = { id: string; name: string; group?: string };

/** Pick several items from a searchable list; selected ones show as removable chips. */
export function MultiPick({
  options,
  value,
  onChange,
  placeholder = "Search…",
  loading,
}: {
  options: Opt[];
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  loading?: boolean;
}) {
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);
  const filtered = options.filter((o) => o.name.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <div className="rounded-lg border border-ink-900/15 bg-white">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-ink-900/8 p-2">
          {value.map((id) => (
            <span key={id} className="inline-flex items-center gap-1 rounded-md bg-navy-900 py-0.5 pl-2 pr-1 text-xs font-medium text-white">
              {byId.get(id)?.name ?? "Unknown"}
              <button type="button" onClick={() => toggle(id)} className="rounded p-0.5 hover:bg-white/20" aria-label={`Remove ${byId.get(id)?.name ?? "item"}`}>
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="p-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={loading ? "Loading…" : placeholder} className={cn(inputCls, "h-9")} />
        <ul className="mt-1.5 max-h-44 overflow-y-auto" role="listbox" aria-multiselectable>
          {filtered.map((o) => {
            const on = value.includes(o.id);
            return (
              <li key={o.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => toggle(o.id)}
                  className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition", on ? "bg-saffron-50 font-semibold text-ink-900" : "text-ink-700 hover:bg-sand-50")}
                >
                  <span className={cn("flex size-4 shrink-0 items-center justify-center rounded border", on ? "border-saffron-500 bg-saffron-500 text-white" : "border-ink-900/25")}>
                    {on && <Check className="size-3" />}
                  </span>
                  <span className="flex-1 truncate">{o.name}</span>
                  {o.group && <span className="text-xs capitalize text-ink-500">{o.group}</span>}
                </button>
              </li>
            );
          })}
          {!loading && filtered.length === 0 && <li className="px-2 py-3 text-center text-xs text-ink-500">No matches</li>}
        </ul>
      </div>
    </div>
  );
}
