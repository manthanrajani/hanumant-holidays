"use client";

import { Bold, Heading2, Heading3, Italic, Link2, List, Pilcrow, Plus, Trash2 } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Controller, type Control, type FieldErrors, type FieldValues, type UseFormRegister } from "react-hook-form";
import { cn } from "@/lib/utils";
import { GalleryEditor, ImageField } from "./images";
import { MultiPick } from "./MultiPick";
import { usePackageOptions } from "./queries";
import { Field, IconBtn, Input, LinesInput, Select, TagsInput, Textarea, Toggle } from "./ui";

export type FieldDef = {
  name: string;
  label: string;
  type:
    | "text"
    | "textarea"
    | "number"
    | "slug"
    | "select"
    | "toggle"
    | "image"
    | "gallery"
    | "tags"
    | "lines"
    | "datetime"
    | "html"
    | "slabs"
    | "package"
    | "packages"
    | "packageSlugs"
    | "rating";
  required?: boolean;
  hint?: ReactNode;
  placeholder?: string;
  options?: readonly (string | { value: string; label: string })[];
  /** Empty input is sent as null (optional numbers, optional text). */
  nullable?: boolean;
  wide?: boolean;
  rows?: number;
  min?: number;
  max?: number;
  maxLength?: number;
  uppercase?: boolean;
};

export type FieldGroup = { title?: string; fields: FieldDef[] };

const TOOLS: [typeof Bold, string, string, string, string][] = [
  [Heading2, "Heading", "<h2>", "</h2>\n", "Heading"],
  [Heading3, "Sub-heading", "<h3>", "</h3>\n", "Sub-heading"],
  [Pilcrow, "Paragraph", "<p>", "</p>\n", "Paragraph"],
  [Bold, "Bold", "<strong>", "</strong>", "text"],
  [Italic, "Italic", "<em>", "</em>", "text"],
  [List, "Bullet list", "<ul>\n  <li>", "</li>\n</ul>\n", "Item"],
  [Link2, "Link", '<a href="https://">', "</a>", "link text"],
];

function HtmlEditor({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [tab, setTab] = useState<"write" | "preview">("write");

  const wrap = (before: string, after: string, placeholder = "text") => {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const selected = value.slice(s, e) || placeholder;
    const next = value.slice(0, s) + before + selected + after + value.slice(e);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + before.length, s + before.length + selected.length);
    });
  };

  return (
    <div className={cn("overflow-hidden rounded-lg border bg-white", invalid ? "border-red-500" : "border-ink-900/15")}>
      <div className="flex items-center justify-between border-b border-ink-900/8 bg-sand-50/70 px-1.5">
        <div className="flex">
          {TOOLS.map(([Icon, text, before, after, placeholder]) => (
            <IconBtn key={text} label={text} disabled={tab === "preview"} onClick={() => wrap(before, after, placeholder)}>
              <Icon className="size-4" />
            </IconBtn>
          ))}
        </div>
        <div className="flex text-xs font-semibold">
          {(["write", "preview"] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)} className={cn("px-2.5 py-2 capitalize", tab === t ? "text-ink-900" : "text-ink-500 hover:text-ink-900")}>
              {t}
            </button>
          ))}
        </div>
      </div>
      {tab === "write" ? (
        <textarea ref={ref} value={value} onChange={(e) => onChange(e.target.value)} rows={16} className="block w-full resize-y px-3 py-2 font-mono text-[0.8rem] leading-relaxed outline-none" />
      ) : (
        // Sandboxed: no scripts, no same-origin access. The API cleans the HTML again on save.
        <iframe
          title="Preview"
          sandbox=""
          className="h-[26rem] w-full"
          srcDoc={`<!doctype html><meta charset="utf-8"><style>body{font:15px/1.7 system-ui,sans-serif;color:#13212e;max-width:42rem;margin:1rem auto;padding:0 1rem}h2,h3{font-family:Georgia,serif;line-height:1.2}img{max-width:100%;border-radius:8px}a{color:#b45309}</style>${value}`}
        />
      )}
    </div>
  );
}

function SlabsEditor({ value, onChange }: { value: { days_before: number; refund_percent: number }[]; onChange: (v: { days_before: number; refund_percent: number }[]) => void }) {
  const set = (i: number, k: "days_before" | "refund_percent", v: number) => onChange(value.map((s, j) => (j === i ? { ...s, [k]: v } : s)));
  const sorted = [...value].sort((a, b) => b.days_before - a.days_before);
  return (
    <div className="space-y-2">
      {value.map((s, i) => (
        <div key={i} className="flex items-center gap-2 text-sm">
          <Input type="number" min={0} className="w-24" value={s.days_before} onChange={(e) => set(i, "days_before", Number(e.target.value))} aria-label="Days before departure" />
          <span className="whitespace-nowrap text-ink-500">days or more before →</span>
          <Input type="number" min={0} max={100} className="w-24" value={s.refund_percent} onChange={(e) => set(i, "refund_percent", Number(e.target.value))} aria-label="Refund percent" />
          <span className="text-ink-500">% refund</span>
          <IconBtn label="Remove slab" className="hover:text-red-600" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <Trash2 className="size-4" />
          </IconBtn>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...value, { days_before: 0, refund_percent: 0 }])} className="inline-flex items-center gap-1 text-sm font-semibold text-saffron-600 hover:underline">
        <Plus className="size-4" /> Add slab
      </button>
      {sorted.length > 0 && (
        <p className="rounded-lg bg-sand-50 px-3 py-2 text-xs text-ink-700">
          {sorted.map((s, i) => (
            <span key={i} className="block">
              Cancel {s.days_before}+ days before departure: {s.refund_percent}% back
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

function PackagePicker({ value, onChange, multi, bySlug }: { value: string | string[] | null; onChange: (v: unknown) => void; multi?: boolean; bySlug?: boolean }) {
  const pkgs = usePackageOptions();
  const options = (pkgs.data ?? []).map((p) => ({ id: bySlug ? p.slug : p.id, name: `${p.name} (${p.code})` }));
  if (multi) return <MultiPick options={options} loading={pkgs.isPending} value={(value as string[]) ?? []} onChange={onChange} placeholder="Search packages" />;
  return <Select value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value || null)} options={options.map((o) => ({ value: o.id, label: o.name }))} placeholder="None" />;
}

/** Render one configured field bound to react-hook-form. */
export function FormField<T extends FieldValues>({
  def,
  control,
  register,
  errors,
}: {
  def: FieldDef;
  control: Control<T>;
  register: UseFormRegister<T>;
  errors: FieldErrors<T>;
}) {
  const name = def.name as never;
  const error = (errors as Record<string, { message?: string }>)[def.name]?.message;
  const rules = { required: def.required ? `${def.label} is required` : false };
  let input: ReactNode;

  switch (def.type) {
    case "text":
    case "slug":
      input = (
        <Input
          {...register(name, {
            ...rules,
            ...(def.type === "slug" ? { pattern: { value: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, message: "Lowercase letters, numbers and dashes" } } : {}),
            ...(def.uppercase ? { setValueAs: (v: string) => (v ?? "").toUpperCase().trim() } : {}),
          })}
          placeholder={def.placeholder}
          maxLength={def.maxLength}
          className={cn((def.type === "slug" || def.uppercase) && "font-mono", def.uppercase && "uppercase")}
          invalid={!!error}
        />
      );
      break;
    case "textarea":
      input = <Textarea rows={def.rows ?? 3} {...register(name, rules)} placeholder={def.placeholder} maxLength={def.maxLength} invalid={!!error} />;
      break;
    case "number":
    case "rating":
      input = (
        <Input
          type="number"
          min={def.type === "rating" ? 1 : def.min}
          max={def.type === "rating" ? 5 : def.max}
          step={def.type === "rating" ? 1 : "any"}
          {...register(name, { ...rules, setValueAs: (v) => (v === "" || v === null || v === undefined ? (def.nullable ? null : 0) : Number(v)) })}
          placeholder={def.placeholder}
          invalid={!!error}
        />
      );
      break;
    case "select":
      input = <Select {...register(name, rules)} options={def.options ?? []} placeholder={def.nullable ? "None" : undefined} invalid={!!error} />;
      break;
    case "datetime":
      input = <Input type="datetime-local" {...register(name, rules)} invalid={!!error} />;
      break;
    default:
      input = (
        <Controller
          control={control}
          name={name}
          rules={rules}
          render={({ field }) => {
            const v = field.value as unknown;
            switch (def.type) {
              case "toggle":
                return <Toggle checked={!!v} onChange={field.onChange} label={def.label} hint={def.hint} />;
              case "image":
                return <ImageField value={(v as string) ?? ""} onChange={field.onChange} invalid={!!error} />;
              case "gallery":
                return <GalleryEditor value={((v as string[]) ?? []).map((url) => ({ url, alt: "" }))} onChange={(imgs) => field.onChange(imgs.map((i) => i.url))} />;
              case "tags":
                return <TagsInput value={(v as string[]) ?? []} onChange={field.onChange} placeholder={def.placeholder} />;
              case "lines":
                return <LinesInput rows={def.rows} value={(v as string[]) ?? []} onChange={field.onChange} placeholder={def.placeholder} />;
              case "html":
                return <HtmlEditor value={(v as string) ?? ""} onChange={field.onChange} invalid={!!error} />;
              case "slabs":
                return <SlabsEditor value={(v as { days_before: number; refund_percent: number }[]) ?? []} onChange={field.onChange} />;
              case "package":
                return <PackagePicker value={v as string | null} onChange={field.onChange} />;
              case "packages":
                return <PackagePicker value={v as string[]} onChange={field.onChange} multi />;
              case "packageSlugs":
                return <PackagePicker value={v as string[]} onChange={field.onChange} multi bySlug />;
              default:
                return <></>;
            }
          }}
        />
      );
  }

  if (def.type === "toggle") return <div className={cn(def.wide && "sm:col-span-2")}>{input}</div>;
  return (
    <Field label={def.label} required={def.required} hint={def.hint} error={error} className={cn(def.wide && "sm:col-span-2")}>
      {input}
    </Field>
  );
}
