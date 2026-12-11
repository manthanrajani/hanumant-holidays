"use client";

import * as Accordion from "@radix-ui/react-accordion";
import { Plus } from "lucide-react";
import type { Faq } from "@/lib/types";

export function FaqAccordion({ items }: { items: Faq[] }) {
  return (
    <Accordion.Root type="single" collapsible defaultValue="0" className="divide-y divide-sand-200 overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-navy-900/5">
      {items.map((f, i) => (
        <Accordion.Item key={f.question} value={String(i)} className="group">
          <Accordion.Header>
            <Accordion.Trigger className="flex w-full items-center justify-between gap-6 px-6 py-5 text-left text-[1.05rem] font-semibold text-navy-900 transition hover:text-saffron-600 md:px-8">
              {f.question}
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sand-100 transition-all duration-300 group-data-[state=open]:rotate-45 group-data-[state=open]:bg-saffron-500 group-data-[state=open]:text-white">
                <Plus className="size-4" />
              </span>
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content className="overflow-hidden data-[state=closed]:animate-[accUp_.3s_ease-out] data-[state=open]:animate-[accDown_.35s_cubic-bezier(.22,1,.36,1)]">
            <p className="px-6 pb-6 leading-relaxed text-ink-700 md:px-8">{f.answer}</p>
          </Accordion.Content>
        </Accordion.Item>
      ))}
      <style>{`
        @keyframes accDown{from{height:0;opacity:0}to{height:var(--radix-accordion-content-height);opacity:1}}
        @keyframes accUp{from{height:var(--radix-accordion-content-height);opacity:1}to{height:0;opacity:0}}
      `}</style>
    </Accordion.Root>
  );
}
