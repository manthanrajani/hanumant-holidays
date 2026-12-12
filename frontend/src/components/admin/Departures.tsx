"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { api, download } from "@/lib/admin/client";
import { fmtDate, rupees, showError, todayIST } from "@/lib/admin/format";
import type { Departure, DepartureIn } from "@/lib/admin/types";
import { cn } from "@/lib/utils";
import { useUser } from "./session";
import { Btn, ConfirmButton, Empty, Field, IconBtn, Input, Sheet, Skeleton, StatusBadge, TagsInput, td, th, Toggle } from "./ui";

const PRICE_FIELDS: [keyof DepartureIn, string, number][] = [
  ["price_twin", "Twin sharing", 1],
  ["price_triple", "Triple sharing", 0.95],
  ["price_single", "Single room", 1.35],
  ["price_child_with_bed", "Child with bed", 0.8],
  ["price_child_no_bed", "Child without bed", 0.6],
  ["price_infant", "Infant", 0],
];

function roundTo(n: number, step = 100) {
  return Math.round(n / step) * step;
}

function DepartureForm({
  packageId,
  basePrice,
  durationDays,
  editing,
  onDone,
  onSaving,
}: {
  packageId: string;
  basePrice: number;
  durationDays: number;
  editing: Departure | null;
  onDone: () => void;
  onSaving: (v: boolean) => void;
}) {
  const qc = useQueryClient();
  const defaults: DepartureIn = editing
    ? {
        start_date: editing.start_date,
        end_date: editing.end_date,
        total_seats: editing.total_seats,
        price_twin: editing.price_twin,
        price_triple: editing.price_triple,
        price_single: editing.price_single,
        price_child_with_bed: editing.price_child_with_bed,
        price_child_no_bed: editing.price_child_no_bed,
        price_infant: editing.price_infant,
        tags: editing.tags,
        closed: editing.status === "closed",
      }
    : {
        start_date: "",
        end_date: null,
        total_seats: 30,
        price_twin: roundTo(basePrice),
        price_triple: roundTo(basePrice * 0.95),
        price_single: roundTo(basePrice * 1.35),
        price_child_with_bed: roundTo(basePrice * 0.8),
        price_child_no_bed: roundTo(basePrice * 0.6),
        price_infant: 0,
        tags: [],
        closed: false,
      };

  const { register, handleSubmit, control, setValue, setError, formState } = useForm<DepartureIn>({ defaultValues: defaults });
  const start = useWatch({ control, name: "start_date" });

  const save = useMutation({
    mutationFn: (v: DepartureIn) => {
      const json = { ...v, end_date: v.end_date || null };
      return editing
        ? api<Departure>(`departures/${editing.id}`, { method: "PATCH", json })
        : api<Departure>(`packages/${packageId}/departures`, { method: "POST", json });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["departures", packageId] });
      qc.invalidateQueries({ queryKey: ["packages"] });
      toast.success(editing ? "Departure updated" : "Departure added");
      onDone();
    },
    onError: (err) => showError(err, setError),
  });
  useEffect(() => onSaving(save.isPending), [save.isPending, onSaving]);

  const endHint = start
    ? (() => {
        const d = new Date(`${start}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + durationDays - 1);
        return `Leave empty for ${fmtDate(d.toISOString().slice(0, 10))} (${durationDays} days).`;
      })()
    : `Leave empty to use the package length (${durationDays} days).`;

  return (
    <form
      id="departure-form"
      // React events bubble through portals: keep this submit away from the package form around the sheet.
      onSubmit={(e) => {
        e.stopPropagation();
        void handleSubmit((v) => save.mutate(v))(e);
      }}
      className="space-y-5"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Start date" required error={formState.errors.start_date?.message}>
          <Input type="date" min={editing ? undefined : todayIST()} {...register("start_date", { required: "Pick a date" })} invalid={!!formState.errors.start_date} />
        </Field>
        <Field label="End date" hint={endHint} error={formState.errors.end_date?.message}>
          <Input type="date" min={start || undefined} {...register("end_date")} />
        </Field>
        <Field
          label="Total seats"
          required
          error={formState.errors.total_seats?.message}
          hint={editing ? `${editing.booked_seats} already booked; can't go lower than that.` : "Seats you can sell for this date."}
        >
          <Input type="number" min={editing?.booked_seats || 1} max={500} {...register("total_seats", { valueAsNumber: true, required: true, min: 1 })} />
        </Field>
        <Field label="Labels" hint="Optional, e.g. Diwali special, Women only">
          <Controller control={control} name="tags" render={({ field }) => <TagsInput value={field.value} onChange={field.onChange} placeholder="Add label" />} />
        </Field>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[0.8rem] font-semibold text-ink-700">Price per person (₹)</p>
          <button
            type="button"
            className="text-xs font-semibold text-saffron-600 hover:underline"
            onClick={() => PRICE_FIELDS.forEach(([k, , r]) => setValue(k, roundTo(basePrice * r) as never, { shouldDirty: true }))}
          >
            Fill from base price {rupees(basePrice)}
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {PRICE_FIELDS.map(([k, text]) => (
            <Field key={k} label={text} error={formState.errors[k]?.message as string | undefined}>
              <Input type="number" min={0} step={1} {...register(k, { valueAsNumber: true, required: true, min: 0 })} />
            </Field>
          ))}
        </div>
      </div>

      <Controller
        control={control}
        name="closed"
        render={({ field }) => (
          <Toggle checked={field.value} onChange={field.onChange} label="Stop bookings for this date" hint="Hides the date from customers without deleting it. Existing bookings stay." />
        )}
      />
      <input type="submit" hidden />
    </form>
  );
}

export function Departures({ packageId, basePrice, durationDays }: { packageId: string; basePrice: number; durationDays: number }) {
  const qc = useQueryClient();
  const user = useUser();
  const [includePast, setIncludePast] = useState(false);
  const [sheet, setSheet] = useState<{ open: boolean; editing: Departure | null }>({ open: false, editing: null });
  const [saving, setSaving] = useState(false);
  const list = useQuery({
    queryKey: ["departures", packageId, includePast],
    queryFn: () => api<Departure[]>(`packages/${packageId}/departures${includePast ? "?include_past=true" : ""}`),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`departures/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["departures", packageId] });
      qc.invalidateQueries({ queryKey: ["packages"] });
      toast.success("Departure deleted");
    },
    onError: (err) => showError(err),
  });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm text-ink-700">
          <input type="checkbox" checked={includePast} onChange={(e) => setIncludePast(e.target.checked)} className="size-4 accent-saffron-500" />
          Show past dates
        </label>
        <Btn variant="dark" size="sm" onClick={() => setSheet({ open: true, editing: null })}>
          <Plus className="size-4" /> Add departure
        </Btn>
      </div>

      {!list.data ? (
        <Skeleton className="h-32" />
      ) : list.data.length === 0 ? (
        <Empty title="No departure dates">Add fixed dates for group tours so customers can book seats online.</Empty>
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-ink-900/8">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead>
              <tr>
                <th className={th}>Dates</th>
                <th className={th}>Seats</th>
                <th className={cn(th, "text-right")}>Twin</th>
                <th className={th}>Status</th>
                <th className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((d) => {
                const pct = d.total_seats ? (d.booked_seats / d.total_seats) * 100 : 0;
                return (
                  <tr key={d.id} className="[&:last-child>td]:border-b-0">
                    <td className={td}>
                      <p className="font-semibold text-ink-900">{fmtDate(d.start_date)}</p>
                      <p className="text-xs text-ink-500">to {fmtDate(d.end_date)}</p>
                      {d.tags.length > 0 && <p className="mt-0.5 text-xs text-saffron-600">{d.tags.join(" · ")}</p>}
                    </td>
                    <td className={cn(td, "w-44")}>
                      <p className="text-xs tabular-nums text-ink-700">
                        {d.booked_seats} / {d.total_seats} booked · <b>{d.seats_left} left</b>
                      </p>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-900/6">
                        <div className={cn("h-full rounded-full", pct >= 80 ? "bg-red-500" : "bg-teal-600")} style={{ width: `${pct}%` }} />
                      </div>
                    </td>
                    <td className={cn(td, "text-right tabular-nums")}>{rupees(d.price_twin)}</td>
                    <td className={td}>
                      <StatusBadge status={d.status} />
                    </td>
                    <td className={cn(td, "whitespace-nowrap text-right")}>
                      <IconBtn
                        label="Download passenger list (CSV)"
                        disabled={!d.booked_seats}
                        onClick={() => download(`departures/${d.id}/manifest.csv`, `manifest-${d.start_date}.csv`).catch(showError)}
                      >
                        <Download className="size-4" />
                      </IconBtn>
                      <IconBtn label="Edit departure" onClick={() => setSheet({ open: true, editing: d })}>
                        <Pencil className="size-4" />
                      </IconBtn>
                      {user.isAdmin && (
                        <ConfirmButton
                          title={`Delete the ${fmtDate(d.start_date)} departure?`}
                          description={d.booked_seats ? "This date has bookings, so it can't be deleted. Close it instead." : "This can't be undone."}
                          onConfirm={() => remove.mutateAsync(d.id).then(() => undefined, () => undefined)}
                          trigger={(open) => (
                            <IconBtn label="Delete departure" className="hover:text-red-600" onClick={open}>
                              <Trash2 className="size-4" />
                            </IconBtn>
                          )}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Sheet
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
        title={sheet.editing ? `Edit ${fmtDate(sheet.editing.start_date)} departure` : "Add departure"}
        description="A fixed date customers can book seats on."
        footer={
          <>
            <Btn variant="ghost" onClick={() => setSheet((s) => ({ ...s, open: false }))}>
              Cancel
            </Btn>
            <Btn variant="primary" type="submit" form="departure-form" loading={saving}>
              {sheet.editing ? "Save departure" : "Add departure"}
            </Btn>
          </>
        }
      >
        {sheet.open && (
          <DepartureForm
            key={sheet.editing?.id ?? "new"}
            packageId={packageId}
            basePrice={basePrice}
            durationDays={durationDays}
            editing={sheet.editing}
            onSaving={setSaving}
            onDone={() => setSheet({ open: false, editing: null })}
          />
        )}
      </Sheet>
    </div>
  );
}
