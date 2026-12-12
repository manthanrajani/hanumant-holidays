"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Mail, MessageCircle, Phone, Send } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useTeam } from "@/components/admin/queries";
import { useUser } from "@/components/admin/session";
import { Btn, btn, Card, DefList, ErrorState, Field, Input, PageHeader, Select, Skeleton, StatusBadge, Textarea } from "@/components/admin/ui";
import { api } from "@/lib/admin/client";
import { fmtDate, fmtStamp, fromLocalInput, label, rupees, showError, timeAgo, toLocalInput } from "@/lib/admin/format";
import type { EnquiryDetail, EnquiryStatus } from "@/lib/admin/types";

const STATUSES: EnquiryStatus[] = ["new", "contacted", "quoted", "won", "lost", "spam"];

function Manage({ e }: { e: EnquiryDetail }) {
  const me = useUser();
  const team = useTeam();
  const qc = useQueryClient();
  const [form, setForm] = useState({
    status: e.status,
    assigned_to_id: e.assigned_to_id ?? "",
    follow_up_at: toLocalInput(e.follow_up_at),
    lost_reason: e.lost_reason ?? "",
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: () =>
      api<EnquiryDetail>(`enquiries/${e.id}`, {
        method: "PATCH",
        json: {
          status: form.status,
          assigned_to_id: form.assigned_to_id || null,
          follow_up_at: fromLocalInput(form.follow_up_at),
          ...(form.status === "lost" ? { lost_reason: form.lost_reason } : {}),
        },
      }),
    onSuccess: (data) => {
      qc.setQueryData(["enquiry", e.id], data);
      qc.invalidateQueries({ queryKey: ["enquiries"] });
      qc.invalidateQueries({ queryKey: ["nav-counts"] });
      setFieldErrors({});
      toast.success("Enquiry updated");
    },
    onError: (err) => {
      showError(err);
      if (err && typeof err === "object" && "fields" in err) setFieldErrors((err as { fields: Record<string, string> }).fields);
    },
  });

  const dirty =
    form.status !== e.status ||
    form.assigned_to_id !== (e.assigned_to_id ?? "") ||
    form.follow_up_at !== toLocalInput(e.follow_up_at) ||
    (form.status === "lost" && form.lost_reason !== (e.lost_reason ?? ""));

  const quickFollowUp = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(11, 0, 0, 0);
    setForm((f) => ({ ...f, follow_up_at: toLocalInput(d.toISOString()) }));
  };

  return (
    <Card title="Manage">
      <div className="space-y-4">
        <Field label="Status">
          <div className="grid grid-cols-3 gap-1.5">
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setForm((f) => ({ ...f, status: s }))}
                className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${form.status === s ? "border-navy-900 bg-navy-900 text-white" : "border-ink-900/12 bg-white text-ink-700 hover:border-ink-900/30"}`}
              >
                {label(s)}
              </button>
            ))}
          </div>
        </Field>
        {form.status === "lost" && (
          <Field label="Why was it lost?" required error={fieldErrors.lost_reason}>
            <Input value={form.lost_reason} onChange={(ev) => setForm((f) => ({ ...f, lost_reason: ev.target.value }))} placeholder="e.g. Booked elsewhere, budget too low" invalid={!!fieldErrors.lost_reason} />
          </Field>
        )}
        <Field label="Owner">
          <div className="flex gap-2">
            <Select
              value={form.assigned_to_id}
              onChange={(ev) => setForm((f) => ({ ...f, assigned_to_id: ev.target.value }))}
              options={(team.data ?? []).filter((u) => u.is_active || u.id === e.assigned_to_id).map((u) => ({ value: u.id, label: u.id === me.id ? `${u.name} (me)` : u.name }))}
              placeholder="Unassigned"
            />
            {form.assigned_to_id !== me.id && (
              <Btn size="md" onClick={() => setForm((f) => ({ ...f, assigned_to_id: me.id }))}>
                Me
              </Btn>
            )}
          </div>
        </Field>
        <Field label="Follow up on" hint="India time. Shows in “Follow-up due” once it passes.">
          <Input type="datetime-local" value={form.follow_up_at} onChange={(ev) => setForm((f) => ({ ...f, follow_up_at: ev.target.value }))} />
          <div className="flex flex-wrap gap-1.5">
            {[
              ["Tomorrow", 1],
              ["In 3 days", 3],
              ["Next week", 7],
            ].map(([t, n]) => (
              <button key={t} type="button" onClick={() => quickFollowUp(n as number)} className="rounded-md bg-sand-100 px-2 py-1 text-xs font-medium text-ink-700 hover:bg-sand-200">
                {t}
              </button>
            ))}
            {form.follow_up_at && (
              <button type="button" onClick={() => setForm((f) => ({ ...f, follow_up_at: "" }))} className="rounded-md px-2 py-1 text-xs font-medium text-ink-500 hover:text-red-600">
                Clear
              </button>
            )}
          </div>
        </Field>
        <Btn variant="dark" className="w-full" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>
          Save changes
        </Btn>
      </div>
    </Card>
  );
}

function Notes({ e }: { e: EnquiryDetail }) {
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const add = useMutation({
    mutationFn: () => api(`enquiries/${e.id}/notes`, { method: "POST", json: { body } }),
    onSuccess: () => {
      setBody("");
      qc.invalidateQueries({ queryKey: ["enquiry", e.id] });
    },
    onError: (err) => showError(err),
  });
  return (
    <Card title={`Notes & activity (${e.notes.length})`}>
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          if (body.trim()) add.mutate();
        }}
        className="space-y-2"
      >
        <Textarea
          rows={3}
          value={body}
          onChange={(ev) => setBody(ev.target.value)}
          placeholder="Log a call, a quote you sent, what the customer said…"
          onKeyDown={(ev) => {
            if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey) && body.trim()) add.mutate();
          }}
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-ink-500">⌘/Ctrl + Enter to add</span>
          <Btn type="submit" variant="dark" size="sm" disabled={!body.trim()} loading={add.isPending}>
            <Send className="size-3.5" /> Add note
          </Btn>
        </div>
      </form>
      {e.notes.length > 0 && (
        <ol className="mt-5 space-y-4 border-l-2 border-ink-900/8 pl-4">
          {[...e.notes].reverse().map((n) => (
            <li key={n.id} className="relative">
              <span className="absolute -left-[1.3rem] top-1.5 size-2.5 rounded-full border-2 border-white bg-saffron-500" />
              <p className="text-xs text-ink-500">
                <span className="font-semibold text-ink-700">{n.author_name ?? "System"}</span> · <span title={fmtStamp(n.created_at)}>{timeAgo(n.created_at)}</span>
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-ink-900">{n.body}</p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export default function EnquiryPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ["enquiry", id], queryFn: () => api<EnquiryDetail>(`enquiries/${id}`) });
  const e = q.data;

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!e)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-1/2" />
        <Skeleton className="h-64" />
      </div>
    );

  const phoneDigits = e.phone.replace(/\D/g, "");
  const waText = `Hi ${e.name.split(" ")[0]}, this is Hanumant Holidays about your enquiry ${e.reference_id}${e.package_title ? ` for ${e.package_title}` : ""}.`;
  const travellers = [e.adults && `${e.adults} adult${e.adults > 1 ? "s" : ""}`, e.children && `${e.children} child${e.children > 1 ? "ren" : ""}${e.child_ages.length ? ` (ages ${e.child_ages.join(", ")})` : ""}`, e.infants && `${e.infants} infant${e.infants > 1 ? "s" : ""}`]
    .filter(Boolean)
    .join(", ");
  const extra = Object.entries(e.extra ?? {}).filter(([k, v]) => v !== null && v !== "" && typeof v !== "object" && k !== "vehicle");
  const vehicle = typeof e.extra?.vehicle === "string" ? e.extra.vehicle : null;
  // The Customized Tour form keeps nights and budget only in extra.plan.
  const plan = (e.extra?.plan ?? {}) as { nights?: number; budget?: string };

  return (
    <>
      <PageHeader
        back={e.type === "custom" ? { href: "/admin/custom-trips", label: "Custom trips" } : { href: "/admin/enquiries", label: "Enquiries" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {e.name} <StatusBadge status={e.status} />
          </span>
        }
        description={
          <>
            <span className="font-mono">{e.reference_id}</span> · {e.type === "custom" ? "Custom trip request" : `${label(e.type)} enquiry`} · received {fmtStamp(e.created_at)}
          </>
        }
        actions={
          <>
            <a href={`tel:${e.phone}`} className={btn("outline")}>
              <Phone className="size-4" /> Call
            </a>
            <a href={`https://wa.me/${phoneDigits}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noreferrer" className={btn("outline")}>
              <MessageCircle className="size-4 text-[#1ebe5a]" /> WhatsApp
            </a>
            {e.email && (
              <a href={`mailto:${e.email}?subject=${encodeURIComponent(`Your enquiry ${e.reference_id}`)}`} className={btn("outline")}>
                <Mail className="size-4" /> Email
              </a>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <div className="grid gap-6 xl:grid-cols-2">
            <Card title="Customer">
              <DefList
                items={[
                  ["Name", e.name],
                  ["Phone", <a key="p" href={`tel:${e.phone}`} className="hover:text-saffron-600">{e.phone}</a>],
                  ["Email", e.email ? <a key="m" href={`mailto:${e.email}`} className="hover:text-saffron-600">{e.email}</a> : "–"],
                  ["City", e.city ?? "–"],
                  ["Best time to call", e.preferred_contact_time ?? "–"],
                ]}
              />
            </Card>
            <Card title="Trip">
              <DefList
                items={[
                  [
                    "Package",
                    e.package_title ? (
                      <a key="pk" href={`/tours/${e.package_slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-saffron-600">
                        {e.package_title} <ExternalLink className="size-3" />
                      </a>
                    ) : (
                      "–"
                    ),
                  ],
                  ["Destinations", e.destinations.length ? e.destinations.join(", ") : (e.destination ?? "–")],
                  ["When", e.travel_date_from ? `${fmtDate(e.travel_date_from)}${e.travel_date_to ? ` → ${fmtDate(e.travel_date_to)}` : ""}` : (e.travel_month ?? "–")],
                  ["Travellers", travellers || `${e.travellers}`],
                  ...(plan.nights ? [["Nights", String(plan.nights)] as [string, string]] : []),
                  ["Budget / person", e.budget_per_person ? rupees(e.budget_per_person) : (plan.budget ?? "–")],
                  ["Hotels", e.hotel_category ?? "–"],
                  ...(vehicle ? [["Vehicle", vehicle] as [string, string]] : []),
                  ["Food", e.meal_preference ? label(e.meal_preference) : "–"],
                  ["Occasion", e.occasion ?? "–"],
                  ["Interests", e.interests.length ? e.interests.join(", ") : "–"],
                ]}
              />
            </Card>
          </div>

          {e.message && (
            <Card title="Message">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-900">{e.message}</p>
            </Card>
          )}

          <Notes e={e} />
        </div>

        <div className="space-y-6">
          {/* Remount when the enquiry changes on the server so the form starts from fresh values. */}
          <Manage key={e.updated_at} e={e} />
          <Card title="Source">
            <DefList
              items={[
                ["Page", e.source_page ?? "–"],
                ["UTM source", e.utm_source ?? "–"],
                ["UTM medium", e.utm_medium ?? "–"],
                ["Campaign", e.utm_campaign ?? "–"],
                ...extra.map(([k, v]) => [label(k), String(v)] as [string, string]),
              ]}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
