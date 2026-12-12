"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, ExternalLink, MessageCircle, Phone, RotateCcw, TriangleAlert, XCircle } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Badge, Btn, btn, Card, DefList, ErrorState, Field, Input, Modal, PageHeader, Skeleton, StatusBadge, Table, Textarea, td, th, Toggle } from "@/components/admin/ui";
import { api, ApiError } from "@/lib/admin/client";
import { fmtDate, fmtStamp, label, rupees, showError } from "@/lib/admin/format";
import type { BookingDetail, BookingStatus } from "@/lib/admin/types";

/** Mirrors ALLOWED_TRANSITIONS in backend/app/services/admin_sales.py */
const TRANSITIONS: Record<BookingStatus, ("confirmed" | "cancelled" | "completed")[]> = {
  pending_payment: ["cancelled"],
  partially_paid: ["confirmed", "cancelled", "completed"],
  confirmed: ["cancelled", "completed"],
  completed: [],
  cancelled: [],
  refunded: [],
};

type Breakup = {
  lines?: { label: string; quantity: number; unit_price: number; amount: number }[];
  subtotal?: number;
  discount?: number;
  coupon_code?: string | null;
  gst_percent?: number;
  gst?: number;
  tcs_percent?: number;
  tcs?: number;
  total?: number;
  balance_due_by?: string | null;
};

function useUpdate(id: string) {
  const qc = useQueryClient();
  return (data: BookingDetail) => {
    qc.setQueryData(["booking", id], data);
    qc.invalidateQueries({ queryKey: ["bookings"] });
    qc.invalidateQueries({ queryKey: ["nav-counts"] });
  };
}

function StatusActions({ b }: { b: BookingDetail }) {
  const apply = useUpdate(b.id);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const change = useMutation({
    mutationFn: (json: { status: string; cancel_reason?: string }) => api<BookingDetail>(`bookings/${b.id}`, { method: "PATCH", json }),
    onSuccess: (data, vars) => {
      apply(data);
      setCancelOpen(false);
      toast.success(`Booking ${label(vars.status).toLowerCase()}`);
    },
    onError: (err) => showError(err),
  });
  const next = TRANSITIONS[b.status];
  if (!next.length) return null;
  return (
    <>
      {next.includes("confirmed") && (
        <Btn variant="dark" loading={change.isPending && change.variables?.status === "confirmed"} onClick={() => change.mutate({ status: "confirmed" })}>
          <CircleCheck className="size-4" /> Mark confirmed
        </Btn>
      )}
      {next.includes("completed") && (
        <Btn loading={change.isPending && change.variables?.status === "completed"} onClick={() => change.mutate({ status: "completed" })}>
          Mark completed
        </Btn>
      )}
      {next.includes("cancelled") && (
        <Btn onClick={() => setCancelOpen(true)} className="text-red-700">
          <XCircle className="size-4" /> Cancel booking
        </Btn>
      )}
      <Modal
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        size="sm"
        title={`Cancel ${b.booking_ref}?`}
        description="The seats go back on sale and the customer is no longer expected to travel. Refunds are a separate step."
        footer={
          <>
            <Btn variant="ghost" onClick={() => setCancelOpen(false)}>
              Keep booking
            </Btn>
            <Btn variant="danger" disabled={reason.trim().length < 3} loading={change.isPending} onClick={() => change.mutate({ status: "cancelled", cancel_reason: reason.trim() })}>
              Cancel booking
            </Btn>
          </>
        }
      >
        <Field label="Reason" required hint="Kept in the activity log.">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Customer request: medical emergency" autoFocus />
        </Field>
      </Modal>
    </>
  );
}

function RefundButton({ b }: { b: BookingDetail }) {
  const apply = useUpdate(b.id);
  const refundable = b.amount_paid - b.amount_refunded;
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(b.suggested_refund ?? refundable));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const refund = useMutation({
    mutationFn: () => api<BookingDetail>(`bookings/${b.id}/refund`, { method: "POST", json: { amount: Number(amount), reason: reason.trim() } }),
    onSuccess: (data) => {
      apply(data);
      setOpen(false);
      toast.success(`Refund of ${rupees(Number(amount))} sent to Razorpay`);
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : showError(err)),
  });
  if (refundable <= 0) return null;
  const n = Number(amount);
  return (
    <>
      <Btn onClick={() => (setOpen(true), setError(null))}>
        <RotateCcw className="size-4" /> Refund
      </Btn>
      <Modal
        open={open}
        onOpenChange={setOpen}
        size="sm"
        title="Refund payment"
        description={`Up to ${rupees(refundable)} can be refunded. Razorpay returns it to the customer's original payment method.`}
        footer={
          <>
            <Btn variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Btn>
            <Btn variant="danger" disabled={!(n > 0 && n <= refundable) || reason.trim().length < 3} loading={refund.isPending} onClick={() => refund.mutate()}>
              Refund {n > 0 ? rupees(n) : ""}
            </Btn>
          </>
        }
      >
        <div className="space-y-4">
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <Field
            label="Amount (₹)"
            required
            hint={b.suggested_refund != null ? `The cancellation policy allows ${rupees(b.suggested_refund)} if cancelled today.` : undefined}
          >
            <Input type="number" min={1} max={refundable} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Reason" required>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Cancelled 40 days before departure" />
          </Field>
        </div>
      </Modal>
    </>
  );
}

function InternalNotes({ b }: { b: BookingDetail }) {
  const apply = useUpdate(b.id);
  const [notes, setNotes] = useState(b.notes ?? "");
  const save = useMutation({
    mutationFn: (json: { notes?: string; needs_attention?: boolean }) => api<BookingDetail>(`bookings/${b.id}`, { method: "PATCH", json }),
    onSuccess: (data) => {
      apply(data);
      toast.success("Saved");
    },
    onError: (err) => showError(err),
  });
  return (
    <Card title="Internal">
      <div className="space-y-4">
        <Toggle
          checked={b.needs_attention}
          onChange={(v) => save.mutate({ needs_attention: v })}
          label="Needs attention"
          hint="Flag set automatically for amount mismatches and late payments. Clear it once handled."
        />
        <Field label="Notes" hint="Only your team sees these.">
          <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Room preferences, special requests, follow-ups…" />
        </Field>
        <Btn variant="dark" size="sm" disabled={notes === (b.notes ?? "")} loading={save.isPending && save.variables?.notes !== undefined} onClick={() => save.mutate({ notes })}>
          Save notes
        </Btn>
      </div>
    </Card>
  );
}

export default function BookingPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ["booking", id], queryFn: () => api<BookingDetail>(`bookings/${id}`) });
  const b = q.data;

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!b)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-1/2" />
        <Skeleton className="h-64" />
      </div>
    );

  const p = b.price_breakup as Breakup;
  const party = [
    `${b.adults} adult${b.adults > 1 ? "s" : ""}`,
    b.children_with_bed && `${b.children_with_bed} child with bed`,
    b.children_no_bed && `${b.children_no_bed} child without bed`,
    b.infants && `${b.infants} infant${b.infants > 1 ? "s" : ""}`,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <>
      <PageHeader
        back={{ href: "/admin/bookings", label: "Bookings" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-mono">{b.booking_ref}</span> <StatusBadge status={b.status} />
            {b.needs_attention && (
              <Badge tone="red">
                <TriangleAlert className="size-3" /> Needs attention
              </Badge>
            )}
          </span>
        }
        description={`${b.contact_name} · booked ${fmtStamp(b.created_at)}`}
        actions={
          <>
            <StatusActions b={b} />
            <RefundButton b={b} />
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Total", b.amount_total, "text-ink-900"],
          ["Paid", b.amount_paid, "text-emerald-700"],
          ["Balance due", b.amount_due, b.amount_due > 0 ? "text-saffron-600" : "text-ink-500"],
          ["Refunded", b.amount_refunded, b.amount_refunded > 0 ? "text-red-600" : "text-ink-500"],
        ].map(([k, v, cls]) => (
          <div key={k as string} className="rounded-xl border border-ink-900/8 bg-white p-4">
            <p className="text-[0.8rem] font-medium text-ink-500">{k}</p>
            <p className={`mt-0.5 text-xl font-bold tabular-nums ${cls}`}>{rupees(v as number)}</p>
            {k === "Balance due" && p.balance_due_by && b.amount_due > 0 && <p className="text-xs text-ink-500">by {fmtDate(p.balance_due_by)}</p>}
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <div className="grid gap-6 xl:grid-cols-2">
            <Card title="Trip">
              <DefList
                items={[
                  [
                    "Package",
                    <a key="p" href={`/tours/${b.package_slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-saffron-600">
                      {b.package_title} <ExternalLink className="size-3" />
                    </a>,
                  ],
                  ["Dates", `${fmtDate(b.start_date)} → ${fmtDate(b.end_date)}`],
                  ["Travellers", party],
                  ["Room sharing", label(b.room_sharing)],
                  ["Payment plan", b.payment_mode === "deposit" ? "Deposit now, balance later" : "Paid in full"],
                  ["Coupon", b.coupon_code ?? "–"],
                ]}
              />
            </Card>
            <Card title="Contact">
              <DefList
                items={[
                  ["Name", b.contact_name],
                  ["Phone", <a key="ph" href={`tel:${b.contact_phone}`} className="hover:text-saffron-600">{b.contact_phone}</a>],
                  ["Email", <a key="em" href={`mailto:${b.contact_email}`} className="hover:text-saffron-600">{b.contact_email}</a>],
                ]}
              />
              <div className="mt-4 flex gap-2">
                <a href={`tel:${b.contact_phone}`} className={btn("outline", "sm")}>
                  <Phone className="size-3.5" /> Call
                </a>
                <a
                  href={`https://wa.me/${b.contact_phone.replace(/\D/g, "")}?text=${encodeURIComponent(`Hi ${b.contact_name.split(" ")[0]}, this is Hanumant Holidays about your booking ${b.booking_ref}.`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className={btn("outline", "sm")}
                >
                  <MessageCircle className="size-3.5 text-[#1ebe5a]" /> WhatsApp
                </a>
              </div>
            </Card>
          </div>

          <Card title={`Travellers (${b.travellers.length})`}>
            {b.travellers.length ? (
              <div className="-mx-5 -my-5">
                <Table className="rounded-none border-0">
                  <thead>
                    <tr>
                      <th className={th}>Name</th>
                      <th className={th}>Age</th>
                      <th className={th}>Gender</th>
                      <th className={th}>ID</th>
                      <th className={th}>Food</th>
                    </tr>
                  </thead>
                  <tbody>
                    {b.travellers.map((t) => (
                      <tr key={t.id}>
                        <td className={`${td} font-medium`}>{t.full_name}</td>
                        <td className={td}>{t.age ?? (t.dob ? fmtDate(t.dob) : "–")}</td>
                        <td className={td}>{t.gender ? label(t.gender) : "–"}</td>
                        <td className={td}>{t.id_type ? `${label(t.id_type)} ${t.id_number_masked ?? ""}` : "–"}</td>
                        <td className={td}>{t.meal_preference ? label(t.meal_preference) : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            ) : (
              <p className="text-sm text-ink-500">Traveller details not added yet.</p>
            )}
          </Card>

          <Card title="Payments">
            {b.payments.length ? (
              <div className="-mx-5 -my-5">
                <Table className="rounded-none border-0">
                  <thead>
                    <tr>
                      <th className={th}>Type</th>
                      <th className={th}>Razorpay ID</th>
                      <th className={th}>Method</th>
                      <th className={th}>Date</th>
                      <th className={th}>Status</th>
                      <th className={`${th} text-right`}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {b.payments.map((pay) => (
                      <tr key={pay.id}>
                        <td className={td}>{pay.kind === "refund" ? "Refund" : "Payment"}</td>
                        <td className={`${td} font-mono text-xs`}>{pay.refund_id ?? pay.payment_id ?? pay.order_id ?? "–"}</td>
                        <td className={td}>{pay.method ? label(pay.method) : "–"}</td>
                        <td className={td}>{fmtStamp(pay.paid_at ?? pay.created_at)}</td>
                        <td className={td}>
                          <StatusBadge status={pay.status} />
                        </td>
                        <td className={`${td} text-right font-semibold tabular-nums ${pay.kind === "refund" ? "text-red-600" : ""}`}>
                          {pay.kind === "refund" ? "−" : ""}
                          {rupees(pay.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            ) : (
              <p className="text-sm text-ink-500">No payment attempts yet.</p>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card title="Price">
            <ul className="space-y-2 text-sm">
              {(p.lines ?? []).map((l, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="text-ink-700">
                    {l.label} <span className="text-ink-500">× {l.quantity}</span>
                  </span>
                  <span className="tabular-nums">{rupees(l.amount)}</span>
                </li>
              ))}
              {!!p.discount && (
                <li className="flex justify-between text-emerald-700">
                  <span>Discount {p.coupon_code ? `(${p.coupon_code})` : ""}</span>
                  <span className="tabular-nums">−{rupees(p.discount)}</span>
                </li>
              )}
              {!!p.gst && (
                <li className="flex justify-between text-ink-700">
                  <span>GST {p.gst_percent}%</span>
                  <span className="tabular-nums">{rupees(p.gst)}</span>
                </li>
              )}
              {!!p.tcs && (
                <li className="flex justify-between text-ink-700">
                  <span>TCS {p.tcs_percent}%</span>
                  <span className="tabular-nums">{rupees(p.tcs)}</span>
                </li>
              )}
              <li className="flex justify-between border-t border-ink-900/8 pt-2 font-bold">
                <span>Total</span>
                <span className="tabular-nums">{rupees(p.total ?? b.amount_total)}</span>
              </li>
            </ul>
          </Card>
          <InternalNotes key={b.notes ?? ""} b={b} />
        </div>
      </div>
    </>
  );
}
