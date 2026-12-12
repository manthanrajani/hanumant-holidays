"use client";

import { useQuery } from "@tanstack/react-query";
import { AlarmClock, ArrowRight, CalendarCheck, IndianRupee, Inbox, Percent, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Card, ErrorState, PageHeader, Skeleton, StatusBadge } from "@/components/admin/ui";
import { useUser } from "@/components/admin/session";
import { api, qs } from "@/lib/admin/client";
import { count, fmtDate, label, rupees, todayIST } from "@/lib/admin/format";
import type { Dashboard } from "@/lib/admin/types";
import { cn } from "@/lib/utils";

const RANGES = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
];

function rangeFrom(days: number) {
  const to = todayIST();
  const from = new Date(`${to}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - (days - 1));
  return { date_from: from.toISOString().slice(0, 10), date_to: to };
}

function Kpi({
  icon: Icon,
  title,
  value,
  sub,
  href,
  tone = "navy",
}: {
  icon: typeof Inbox;
  title: string;
  value: string;
  sub?: string;
  href?: string;
  tone?: "navy" | "saffron" | "teal" | "red";
}) {
  const body = (
    <div className="flex h-full items-start gap-4 rounded-xl border border-ink-900/8 bg-white p-5 transition hover:border-ink-900/15">
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-lg",
          { navy: "bg-navy-50 text-navy-700", saffron: "bg-saffron-50 text-saffron-600", teal: "bg-teal-50 text-teal-700", red: "bg-red-50 text-red-600" }[tone],
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[0.8rem] font-medium text-ink-500">{title}</p>
        <p className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight text-ink-900">{value}</p>
        {sub && <p className="mt-0.5 text-xs text-ink-500">{sub}</p>}
      </div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

function DayChart({ data }: { data: Dashboard["enquiries_by_day"] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const [hover, setHover] = useState<number | null>(null);
  if (!data.length) return <p className="py-12 text-center text-sm text-ink-500">No enquiries in this period.</p>;
  return (
    <div>
      <div className="flex h-48 items-end gap-[3px]" onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <div key={d.key} className="group relative flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)}>
            <div
              className={cn("w-full rounded-t-[3px] transition-colors", hover === i ? "bg-saffron-500" : "bg-navy-700/80")}
              style={{ height: `${Math.max((d.count / max) * 100, d.count ? 4 : 1)}%` }}
            />
            {hover === i && (
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-navy-950 px-2 py-1 text-xs text-white shadow">
                {fmtDate(d.key, true)}: <b>{d.count}</b>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[0.7rem] text-ink-500">
        <span>{fmtDate(data[0].key, true)}</span>
        <span>{fmtDate(data[data.length - 1].key, true)}</span>
      </div>
    </div>
  );
}

function Bars({ data, href }: { data: { key: string; count: number }[]; href?: (key: string) => string }) {
  const total = data.reduce((s, d) => s + d.count, 0) || 1;
  if (!data.length) return <p className="py-6 text-center text-sm text-ink-500">Nothing yet.</p>;
  return (
    <ul className="space-y-3">
      {data.map((d) => {
        const row = (
          <>
            <div className="flex justify-between text-sm">
              <span className="font-medium text-ink-700">{label(d.key || "direct")}</span>
              <span className="tabular-nums text-ink-500">
                {d.count} · {Math.round((d.count / total) * 100)}%
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-900/6">
              <div className="h-full rounded-full bg-saffron-500" style={{ width: `${(d.count / total) * 100}%` }} />
            </div>
          </>
        );
        return <li key={d.key}>{href ? <Link href={href(d.key)} className="block hover:opacity-80">{row}</Link> : row}</li>;
      })}
    </ul>
  );
}

export default function DashboardPage() {
  const user = useUser();
  const [days, setDays] = useState(30);
  const range = rangeFrom(days);
  const q = useQuery({ queryKey: ["dashboard", range], queryFn: () => api<Dashboard>(`dashboard${qs(range)}`) });
  const d = q.data;
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <>
      <PageHeader
        title={`${greeting}, ${user.name.split(" ")[0]}`}
        description="How enquiries, bookings and departures are doing."
        actions={
          <div className="inline-flex rounded-lg border border-ink-900/10 bg-white p-0.5">
            {RANGES.map((r) => (
              <button
                key={r.days}
                type="button"
                onClick={() => setDays(r.days)}
                className={cn("rounded-md px-3 py-1.5 text-sm font-semibold transition", days === r.days ? "bg-navy-900 text-white" : "text-ink-500 hover:text-ink-900")}
              >
                {r.label}
              </button>
            ))}
          </div>
        }
      />

      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !d ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-[6.5rem] rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {(d.bookings_needing_attention > 0 || d.follow_ups_due > 0) && (
            <div className="flex flex-wrap gap-3">
              {d.bookings_needing_attention > 0 && (
                <Link href="/admin/bookings?needs_attention=true" className="inline-flex items-center gap-2 rounded-lg bg-red-50 px-3.5 py-2 text-sm font-semibold text-red-700 ring-1 ring-red-200 hover:bg-red-100">
                  <TriangleAlert className="size-4" /> {d.bookings_needing_attention} booking{d.bookings_needing_attention > 1 ? "s" : ""} need attention
                  <ArrowRight className="size-4" />
                </Link>
              )}
              {d.follow_ups_due > 0 && (
                <Link href="/admin/enquiries?follow_up_due=true" className="inline-flex items-center gap-2 rounded-lg bg-amber-50 px-3.5 py-2 text-sm font-semibold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100">
                  <AlarmClock className="size-4" /> {d.follow_ups_due} follow-up{d.follow_ups_due > 1 ? "s" : ""} due
                  <ArrowRight className="size-4" />
                </Link>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi icon={Inbox} title="Enquiries today" value={count(d.enquiries_today)} sub={`${count(d.enquiries_7d)} this week`} href="/admin/enquiries" />
            <Kpi icon={Inbox} title={`Enquiries · ${days} days`} value={count(d.enquiries_in_range)} sub={`${count(d.enquiries_won)} won`} tone="teal" />
            <Kpi icon={Percent} title="Conversion rate" value={`${d.conversion_rate.toFixed(1)}%`} sub="Won ÷ genuine enquiries" tone="saffron" />
            <Kpi icon={IndianRupee} title={`Revenue · ${days} days`} value={rupees(d.revenue_in_range)} sub="Payments received, less refunds" tone="teal" />
            <Kpi icon={CalendarCheck} title={`Bookings · ${days} days`} value={count(d.bookings_in_range)} href="/admin/bookings" />
            <Kpi icon={AlarmClock} title="Follow-ups due" value={count(d.follow_ups_due)} href="/admin/enquiries?follow_up_due=true" tone="saffron" />
            <Kpi icon={CalendarCheck} title="Awaiting payment" value={count(d.pending_payment_holds)} sub="Seats on 15-minute hold" href="/admin/bookings?status=pending_payment" />
            <Kpi icon={TriangleAlert} title="Need attention" value={count(d.bookings_needing_attention)} sub="Payment mismatches, late payments" href="/admin/bookings?needs_attention=true" tone="red" />
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Card title="Enquiries per day" className="xl:col-span-2">
              <DayChart data={d.enquiries_by_day} />
            </Card>
            <Card title="By status">
              <Bars data={d.enquiries_by_status} href={(k) => `/admin/enquiries?status=${k}`} />
            </Card>
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Card title="Top packages" className="xl:col-span-2" actions={<Link href="/admin/packages" className="text-sm font-semibold text-saffron-600 hover:underline">All packages</Link>}>
              {d.top_packages.length ? (
                <div className="relative -mx-5 -my-2 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-wide text-ink-500">
                        <th className="px-5 py-2 font-semibold">Package</th>
                        <th className="px-3 py-2 text-right font-semibold">Enquiries</th>
                        <th className="px-3 py-2 text-right font-semibold">Bookings</th>
                        <th className="px-5 py-2 text-right font-semibold">Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.top_packages.map((p) => (
                        <tr key={p.package_id} className="border-t border-ink-900/6">
                          <td className="px-5 py-2.5">
                            <Link href={`/admin/packages/${p.package_id}`} className="font-medium text-ink-900 hover:text-saffron-600">
                              {p.title}
                            </Link>
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{p.enquiries}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{p.bookings}</td>
                          <td className="px-5 py-2.5 text-right font-semibold tabular-nums">{rupees(p.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-ink-500">No enquiries or bookings for packages yet.</p>
              )}
            </Card>
            <Card title="Where enquiries come from">
              <Bars data={d.enquiries_by_source} />
            </Card>
          </div>

          <Card title="Upcoming departures">
            {d.upcoming_departures.length ? (
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {d.upcoming_departures.map((dep) => {
                  const pct = dep.total_seats ? Math.round((dep.booked_seats / dep.total_seats) * 100) : 0;
                  return (
                    <li key={dep.departure_id} className="rounded-lg border border-ink-900/8 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-ink-900">{dep.package_title}</p>
                        <StatusBadge status={dep.status} />
                      </div>
                      <p className="mt-0.5 text-xs text-ink-500">{fmtDate(dep.start_date)}</p>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink-900/6">
                        <div className={cn("h-full rounded-full", pct >= 80 ? "bg-red-500" : "bg-teal-600")} style={{ width: `${pct}%` }} />
                      </div>
                      <p className="mt-1.5 text-xs tabular-nums text-ink-500">
                        {dep.booked_seats} / {dep.total_seats} seats booked
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-ink-500">No departures coming up.</p>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
