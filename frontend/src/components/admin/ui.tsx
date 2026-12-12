"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, LoaderCircle, Search, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import {
  forwardRef,
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";
import { label } from "@/lib/admin/format";

// ---------------------------------------------------------------- buttons

type BtnVariant = "primary" | "dark" | "outline" | "ghost" | "danger";
const btnVariants: Record<BtnVariant, string> = {
  primary: "bg-saffron-500 text-white hover:bg-saffron-600 shadow-sm",
  dark: "bg-navy-900 text-white hover:bg-navy-800 shadow-sm",
  outline: "border border-ink-900/15 bg-white text-ink-900 hover:border-ink-900/30 hover:bg-sand-50",
  ghost: "text-ink-700 hover:bg-ink-900/5 hover:text-ink-900",
  danger: "bg-red-600 text-white hover:bg-red-700 shadow-sm",
};

export function btn(variant: BtnVariant = "outline", size: "sm" | "md" = "md", className?: string) {
  return cn(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",
    size === "sm" ? "h-8 px-3 text-[0.8rem]" : "h-10 px-4 text-sm",
    btnVariants[variant],
    className,
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant;
  size?: "sm" | "md";
  loading?: boolean;
};

export const Btn = forwardRef<HTMLButtonElement, BtnProps>(function Btn(
  { variant = "outline", size = "md", loading, className, children, disabled, type = "button", ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={btn(variant, size, className)} disabled={disabled || loading} {...rest}>
      {loading && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

export function IconBtn({ label: text, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={text}
      title={text}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-lg text-ink-500 transition-colors hover:bg-ink-900/5 hover:text-ink-900 disabled:opacity-40",
        className,
      )}
      {...rest}
    />
  );
}

// ---------------------------------------------------------------- layout

export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-ink-500 hover:text-ink-900">
            <ChevronLeft className="size-4" /> {back.label}
          </Link>
        )}
        <h1 className="truncate text-2xl font-semibold text-navy-900 md:text-[1.7rem]">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, children, title, actions }: { className?: string; children: ReactNode; title?: ReactNode; actions?: ReactNode }) {
  return (
    <section className={cn("min-w-0 rounded-xl border border-ink-900/8 bg-white shadow-[0_1px_2px_rgb(11_42_67/0.04)]", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-ink-900/8 px-5 py-3.5">
          <h2 className="min-w-0 font-sans text-[0.95rem] font-semibold text-ink-900">{title}</h2>
          {actions}
        </header>
      )}
      <div className={cn(title || actions ? "p-5" : "")}>{children}</div>
    </section>
  );
}

// ---------------------------------------------------------------- badges

type Tone = "gray" | "blue" | "green" | "amber" | "red" | "violet" | "teal";
const tones: Record<Tone, string> = {
  gray: "bg-ink-900/6 text-ink-700",
  blue: "bg-blue-50 text-blue-700 ring-blue-600/15",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
  red: "bg-red-50 text-red-700 ring-red-600/15",
  violet: "bg-violet-50 text-violet-700 ring-violet-600/15",
  teal: "bg-teal-50 text-teal-700 ring-teal-600/15",
};

export function Badge({ tone = "gray", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ring-transparent", tones[tone], className)}>
      {children}
    </span>
  );
}

const statusTones: Record<string, Tone> = {
  // enquiries
  new: "blue",
  contacted: "violet",
  quoted: "amber",
  won: "green",
  lost: "gray",
  spam: "red",
  // bookings
  pending_payment: "amber",
  partially_paid: "violet",
  confirmed: "green",
  cancelled: "gray",
  refunded: "red",
  completed: "teal",
  // departures / payments
  open: "green",
  filling_fast: "amber",
  sold_out: "red",
  closed: "gray",
  created: "gray",
  captured: "green",
  failed: "red",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={statusTones[status] ?? "gray"}>{label(status)}</Badge>;
}

// ---------------------------------------------------------------- form fields

export const inputCls =
  "w-full rounded-lg border border-ink-900/15 bg-white px-3 text-sm text-ink-900 shadow-[inset_0_1px_1px_rgb(0_0_0/0.02)] outline-none transition placeholder:text-ink-500/60 focus:border-saffron-500 focus:ring-3 focus:ring-saffron-500/15 disabled:bg-sand-50 disabled:text-ink-500 aria-invalid:border-red-500 aria-invalid:ring-red-500/10";

export function Field({
  label: text,
  hint,
  error,
  required,
  children,
  className,
  htmlFor,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {text && (
        <label htmlFor={htmlFor} className="text-[0.8rem] font-semibold text-ink-700">
          {text}
          {required && <span className="ml-0.5 text-red-600">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-ink-500">{hint}</p>
      )}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input(
  { className, invalid, ...rest },
  ref,
) {
  return <input ref={ref} aria-invalid={invalid || undefined} className={cn(inputCls, "h-10", className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(
  function Textarea({ className, invalid, rows = 4, ...rest }, ref) {
    return <textarea ref={ref} rows={rows} aria-invalid={invalid || undefined} className={cn(inputCls, "py-2 leading-relaxed", className)} {...rest} />;
  },
);

export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean; options: readonly (string | { value: string; label: string })[]; placeholder?: string }
>(function Select({ className, invalid, options, placeholder, ...rest }, ref) {
  return (
    <select ref={ref} aria-invalid={invalid || undefined} className={cn(inputCls, "h-10 pr-8", className)} {...rest}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => {
        const v = typeof o === "string" ? o : o.value;
        return (
          <option key={v} value={v}>
            {typeof o === "string" ? label(o) : o.label}
          </option>
        );
      })}
    </select>
  );
});

export function Toggle({
  checked,
  onChange,
  label: text,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 inline-flex h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50",
          checked ? "bg-saffron-500" : "bg-ink-900/15",
        )}
      >
        <span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition-transform", checked ? "translate-x-4.5" : "translate-x-0.5")} />
      </button>
      <label htmlFor={id} className="cursor-pointer text-sm">
        <span className="font-medium text-ink-900">{text}</span>
        {hint && <span className="block text-xs text-ink-500">{hint}</span>}
      </label>
    </div>
  );
}

/** A list of short strings edited as chips. Enter or comma adds; paste of several lines adds them all. */
export function TagsInput({
  value,
  onChange,
  placeholder = "Type and press Enter",
  invalid,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  invalid?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const add = (raw: string) => {
    const parts = raw.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    onChange([...value, ...parts.filter((p) => !value.includes(p))]);
    setDraft("");
  };
  return (
    <div
      aria-invalid={invalid || undefined}
      className={cn(inputCls, "flex min-h-10 flex-wrap items-center gap-1.5 px-2 py-1.5 focus-within:border-saffron-500 focus-within:ring-3 focus-within:ring-saffron-500/15")}
    >
      {value.map((tag, i) => (
        <span key={`${tag}-${i}`} className="inline-flex items-center gap-1 rounded-md bg-navy-50 py-0.5 pl-2 pr-1 text-xs font-medium text-navy-900">
          {tag}
          <button type="button" aria-label={`Remove ${tag}`} className="rounded p-0.5 hover:bg-navy-100" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add(draft);
          } else if (e.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (/[\n,]/.test(text)) {
            e.preventDefault();
            add(text);
          }
        }}
        onBlur={() => add(draft)}
        placeholder={value.length ? "" : placeholder}
        className="min-w-[8rem] flex-1 bg-transparent py-0.5 text-sm outline-none placeholder:text-ink-500/60"
      />
    </div>
  );
}

const clean = (t: string) =>
  t
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .join("\n");

/** A list of sentences edited one per line (inclusions, highlights…). */
export function LinesInput({
  value,
  onChange,
  rows = 5,
  placeholder,
  invalid,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  rows?: number;
  placeholder?: string;
  invalid?: boolean;
}) {
  const joined = value.join("\n");
  const [text, setText] = useState(joined);
  const [synced, setSynced] = useState(joined);
  // The form was reset from outside: show the new value (but keep blank lines the user is typing).
  if (joined !== synced) {
    setSynced(joined);
    if (clean(text) !== joined) setText(joined);
  }
  return (
    <Textarea
      rows={rows}
      value={text}
      invalid={invalid}
      placeholder={placeholder}
      onChange={(e) => {
        setText(e.target.value);
        const next = clean(e.target.value);
        setSynced(next);
        onChange(next ? next.split("\n") : []);
      }}
    />
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search…",
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    // The URL changed from outside (back button, cleared filter).
    setSeen(value);
    setDraft(value);
  }
  useEffect(() => {
    if (draft === value) return;
    const t = setTimeout(() => onChange(draft), 300);
    return () => clearTimeout(t);
  }, [draft, value, onChange]);
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-500" />
      <input
        type="search"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={placeholder}
        className={cn(inputCls, "h-10 pl-9")}
      />
    </div>
  );
}

// ---------------------------------------------------------------- dialogs

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-navy-950/40 backdrop-blur-[2px]" />
        <Dialog.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl bg-white shadow-2xl outline-none",
            { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl" }[size],
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-ink-900/8 px-6 py-4">
            <div>
              <Dialog.Title className="font-sans text-lg font-semibold text-ink-900">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-0.5 text-sm text-ink-500">{description}</Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{typeof title === "string" ? title : "Dialog"}</Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <IconBtn label="Close">
                <X className="size-4" />
              </IconBtn>
            </Dialog.Close>
          </div>
          {children && <div className="overflow-y-auto px-6 py-5">{children}</div>}
          {footer && <div className="flex justify-end gap-2 border-t border-ink-900/8 px-6 py-3.5">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Right-hand drawer for create/edit forms. */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-navy-950/40 backdrop-blur-[2px]" />
        <Dialog.Content
          className={cn(
            "fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-white shadow-2xl outline-none",
            wide ? "max-w-3xl" : "max-w-xl",
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-ink-900/8 px-6 py-4">
            <div>
              <Dialog.Title className="font-sans text-lg font-semibold text-ink-900">{title}</Dialog.Title>
              <Dialog.Description className={description ? "mt-0.5 text-sm text-ink-500" : "sr-only"}>
                {description ?? (typeof title === "string" ? title : "Editor")}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <IconBtn label="Close">
                <X className="size-4" />
              </IconBtn>
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-ink-900/8 bg-sand-50/60 px-6 py-3.5">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** A button that asks before doing something destructive. No browser confirm() dialogs. */
export function ConfirmButton({
  children,
  title,
  description,
  confirmLabel = "Delete",
  onConfirm,
  variant = "danger",
  trigger,
}: {
  children?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  onConfirm: () => Promise<unknown> | void;
  variant?: BtnVariant;
  trigger?: (open: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      {trigger ? (
        trigger(() => setOpen(true))
      ) : (
        <Btn variant="outline" size="sm" onClick={() => setOpen(true)}>
          {children}
        </Btn>
      )}
      <Modal
        open={open}
        onOpenChange={setOpen}
        size="sm"
        title={title}
        description={description}
        footer={
          <>
            <Btn variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Btn>
            <Btn
              variant={variant}
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onConfirm();
                  setOpen(false);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {confirmLabel}
            </Btn>
          </>
        }
      />
    </>
  );
}

// ---------------------------------------------------------------- tables & states

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative overflow-x-auto rounded-xl border border-ink-900/8 bg-white", className)}>
      <table className="w-full min-w-[44rem] border-collapse text-left text-sm">{children}</table>
    </div>
  );
}
export const th = "whitespace-nowrap border-b border-ink-900/8 bg-sand-50/70 px-4 py-2.5 text-[0.72rem] font-semibold uppercase tracking-wide text-ink-500";
export const td = "border-b border-ink-900/6 px-4 py-3 align-middle";
export const tr = "transition-colors hover:bg-sand-50/70 [&:last-child>td]:border-b-0";

export function Pagination({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  if (total === 0) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-ink-500">
      <span>
        {total.toLocaleString("en-IN")} result{total === 1 ? "" : "s"}
      </span>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <IconBtn label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <ChevronLeft className="size-4" />
          </IconBtn>
          <span className="tabular-nums">
            Page {page} of {pages}
          </span>
          <IconBtn label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)}>
            <ChevronRight className="size-4" />
          </IconBtn>
        </div>
      )}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cn("size-5 animate-spin text-saffron-500", className)} aria-label="Loading" />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-ink-900/6", className)} />;
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2 rounded-xl border border-ink-900/8 bg-white p-4">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-10" />
      ))}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-ink-900/15 bg-white px-6 py-14 text-center">
      <p className="font-semibold text-ink-900">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-ink-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : "Something went wrong";
  return (
    <div className="flex flex-col items-center rounded-xl border border-red-200 bg-red-50/60 px-6 py-12 text-center">
      <TriangleAlert className="size-6 text-red-600" />
      <p className="mt-2 font-semibold text-ink-900">Couldn&apos;t load this</p>
      <p className="mt-1 max-w-md text-sm text-ink-700">{message}</p>
      {onRetry && (
        <Btn className="mt-4" size="sm" onClick={onRetry}>
          Try again
        </Btn>
      )}
    </div>
  );
}

/** Label/value pairs for detail pages. */
export function DefList({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2.5 text-sm">
      {items.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="text-ink-500">{k}</dt>
          <dd className="min-w-0 break-words font-medium text-ink-900">{v ?? "–"}</dd>
        </div>
      ))}
    </dl>
  );
}
