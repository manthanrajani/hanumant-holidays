"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  MessageCircle,
  Plus,
  Printer,
  Save,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { forwardRef, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Control,
  type Path,
  type UseFormRegister,
} from "react-hook-form";
import { toast } from "sonner";
import {
  Btn,
  Card,
  ConfirmButton,
  Field,
  Input,
  Select,
  Textarea,
} from "@/components/admin/ui";
import { usePackageOptions } from "@/components/admin/queries";
import { useUser } from "@/components/admin/session";
import { api, download, fetchBlob } from "@/lib/admin/client";
import { fmtDate, rupees, showError, todayIST } from "@/lib/admin/format";
import type {
  BookingSlip,
  BookingSlipIn,
  SlipPaymentMode,
  TravelClass,
} from "@/lib/admin/types";
import { cn } from "@/lib/utils";

/** Row labels: the first payment is the advance, like on the paper slip. */
const PAYMENT_LABELS = [
  "Advance payment",
  "2nd amount",
  "3rd amount",
  "4th amount",
] as const;
const MODES: { value: SlipPaymentMode; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "online", label: "Online" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "card", label: "Card" },
  { value: "cheque", label: "Cheque" },
];
const BRAND = "Hanumant Holidays";
const TRAIN_OPTIONS = [
  { value: "ac", label: "AC" },
  { value: "non_ac", label: "Non-AC" },
  { value: "", label: "No train" },
] as const;
const ROOM_OPTIONS = [
  { value: "ac", label: "AC" },
  { value: "non_ac", label: "Non-AC" },
  { value: "", label: "Not set" },
] as const;
const CLASS_LABEL: Record<TravelClass, string> = { ac: "AC", non_ac: "Non-AC" };

type PassengerRow = { name: string; gender: "" | "M" | "F"; age: string; aadhaar: string };

// Verhoeff check digit tables: the 12th digit of every Aadhaar number. Mirrors is_valid_aadhaar() in the backend.
const VD = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VP = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

/** "2341 2341 2346" as the user types: digits only, in groups of four. */
function formatAadhaar(v: string) {
  return v.replace(/\D/g, "").slice(0, 12).replace(/(\d{4})(?=\d)/g, "$1 ");
}

function aadhaarError(v: string) {
  const d = v.replace(/\D/g, "");
  if (!d) return true;
  if (d.length !== 12) return "Aadhaar has 12 digits";
  if (d[0] === "0" || d[0] === "1") return "Aadhaar can't start with 0 or 1";
  let c = 0;
  [...d].reverse().forEach((ch, i) => {
    c = VD[c][VP[i % 8][Number(ch)]];
  });
  return c === 0 || "Check the number: this isn't a valid Aadhaar";
}

type PaymentRow = {
  amount: string;
  mode: SlipPaymentMode;
  paid_on: string;
  note: string;
};
type FormValues = {
  package_id: string;
  tour_name: string;
  customer_name: string;
  mobile: string;
  booking_date: string;
  tour_date: string;
  adults: string;
  children: string;
  adult_price: string;
  child_price: string;
  payments: PaymentRow[];
  notes: string;
  alt_mobile: string;
  train_class: "" | TravelClass;
  room_type: "" | TravelClass;
  room_share_min: string;
  room_share_max: string;
  passengers: PassengerRow[];
};

const blankPayment = (): PaymentRow => ({
  amount: "",
  mode: "cash",
  paid_on: "",
  note: "",
});

function toForm(s?: BookingSlip): FormValues {
  const payments = Array.from({ length: 4 }, (_, i) => {
    const p = s?.payments[i];
    return p
      ? {
          amount: String(p.amount),
          mode: p.mode,
          paid_on: p.paid_on ?? "",
          note: p.note ?? "",
        }
      : blankPayment();
  });
  return {
    package_id: s?.package_id ?? "",
    tour_name: s?.tour_name ?? "",
    customer_name: s?.customer_name ?? "",
    mobile: s ? displayMobile(s.mobile) : "",
    booking_date: s?.booking_date ?? todayIST(),
    tour_date: s?.tour_date ?? "",
    adults: String(s?.adults ?? 1),
    children: String(s?.children ?? 0),
    adult_price: s ? String(s.adult_price) : "",
    child_price: s?.children ? String(s.child_price) : "",
    payments,
    notes: s?.notes ?? "",
    alt_mobile: s?.alt_mobile ? displayMobile(s.alt_mobile) : "",
    train_class: s?.train_class ?? "",
    room_type: s?.room_type ?? "",
    room_share_min: s?.room_share_min ? String(s.room_share_min) : "",
    room_share_max: s?.room_share_max ? String(s.room_share_max) : "",
    passengers: (s?.passengers ?? []).map((p) => ({
      name: p.name,
      gender: p.gender ?? "",
      age: p.age === null ? "" : String(p.age),
      aadhaar: p.aadhaar ? formatAadhaar(p.aadhaar) : "",
    })),
  };
}

const int = (v: string) => {
  const n = Number(v.replace(/[,\s₹]/g, ""));
  return Number.isFinite(n) ? Math.round(n) : 0;
};

function toPayload(v: FormValues): BookingSlipIn {
  const children = int(v.children);
  return {
    package_id: v.package_id || null,
    tour_name: v.tour_name,
    customer_name: v.customer_name,
    mobile: v.mobile,
    booking_date: v.booking_date,
    tour_date: v.tour_date || null,
    adults: int(v.adults),
    children,
    adult_price: int(v.adult_price),
    child_price: children ? int(v.child_price) : 0,
    payments: v.payments
      .filter((p) => int(p.amount) > 0)
      .map((p) => ({
        amount: int(p.amount),
        mode: p.mode,
        paid_on: p.paid_on || null,
        note: p.note.trim() || null,
      })),
    notes: v.notes.trim() || null,
    alt_mobile: v.alt_mobile.trim() || null,
    train_class: v.train_class || null,
    room_type: v.room_type || null,
    room_share_min: int(v.room_share_min) || null,
    room_share_max: int(v.room_share_max) || null,
    passengers: v.passengers.map((p) => ({
      name: p.name.trim(),
      gender: p.gender || null,
      age: p.age.trim() === "" ? null : int(p.age),
      aadhaar: p.aadhaar.replace(/\D/g, "") || null,
    })),
  };
}

/** "2 to 3 persons per room", mirroring room_sharing() in the bill. */
function roomSharing(min: number | null, max: number | null) {
  if (min && max && min !== max) return `${min} to ${max} persons per room`;
  const n = min || max;
  return n ? `${n} person${n === 1 ? "" : "s"} per room` : null;
}

/** Aadhaar box: numeric keypad, spaced in fours as you type, 12 digits at most. */
const AadhaarInput = forwardRef<
  HTMLInputElement,
  ReturnType<UseFormRegister<FormValues>> & { index: number; invalid: boolean }
>(function AadhaarInput({ index, invalid, onChange, ...field }, ref) {
  return (
    <Input
      ref={ref}
      {...field}
      inputMode="numeric"
      autoComplete="off"
      maxLength={14}
      aria-label={`Passenger ${index + 1}: Aadhaar number`}
      placeholder="1234 5678 9012"
      className="font-mono tabular-nums"
      invalid={invalid}
      onChange={(e) => {
        e.target.value = formatAadhaar(e.target.value);
        return onChange(e);
      }}
    />
  );
});

/** A row of toggle buttons for one choice, like the tick boxes on the printed form. */
function Choice({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex w-full rounded-lg border border-ink-900/12 bg-sand-50/60 p-1"
    >
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value || "none"}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-8 flex-1 rounded-md px-3 text-sm font-medium transition",
              on
                ? "bg-white text-navy-900 shadow-sm ring-1 ring-saffron-500/60"
                : "text-ink-500 hover:text-ink-900",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** The balance is due 10 days before departure. Mirrors balance_reminder() in backend/app/services/bill_pdf.py. */
function balanceReminder(departure: string | null, booked: string) {
  if (!departure) return "Please pay the balance at least 10 days before departure.";
  const d = new Date(`${departure}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 10);
  const by = d.toISOString().slice(0, 10);
  // Booked less than 10 days ahead: there is no earlier date to give.
  return by < booked ? "Please pay the balance before departure." : `Please pay the balance by ${fmtDate(by)}, 10 days before departure.`;
}

function displayMobile(e164: string) {
  return e164.startsWith("+91") && e164.length === 13
    ? `${e164.slice(3, 8)} ${e164.slice(8)}`
    : e164;
}

function pax(adults: number, children: number) {
  const a = `${adults} adult${adults === 1 ? "" : "s"}`;
  return children
    ? `${a} + ${children} child${children === 1 ? "" : "ren"}`
    : a;
}

/** Live totals, the same sums the backend stores. */
function useTotals(control: Control<FormValues>) {
  const [adults, children, adultPrice, childPrice, payments] = useWatch({
    control,
    name: ["adults", "children", "adult_price", "child_price", "payments"],
  });
  const a = int(adults);
  const c = int(children);
  const adultTotal = a * int(adultPrice);
  const childTotal = c ? c * int(childPrice) : 0;
  const total = adultTotal + childTotal;
  const paid = payments.reduce((sum, p) => sum + Math.max(0, int(p.amount)), 0);
  return {
    a,
    c,
    adultPrice: int(adultPrice),
    childPrice: int(childPrice),
    adultTotal,
    childTotal,
    total,
    paid,
    due: total - paid,
  };
}

export function BookingSlipForm({ slip }: { slip?: BookingSlip }) {
  const router = useRouter();
  const qc = useQueryClient();
  const user = useUser();
  const packages = usePackageOptions();
  const nextNo = useQuery({
    queryKey: ["booking-slips", "next-number"],
    queryFn: () => api<{ next_slip_no: number }>("booking-slips/next-number"),
    enabled: !slip,
  });
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    getValues,
    setError,
    formState,
  } = useForm<FormValues>({ defaultValues: toForm(slip) });
  const { errors, isDirty } = formState;
  const showBar = !slip || isDirty;
  const passengers = useFieldArray({ control, name: "passengers" });
  const totals = useTotals(control);
  const [departure, bookedOn] = useWatch({ control, name: ["tour_date", "booking_date"] });
  const packageId = useWatch({ control, name: "package_id" });
  const children = totals.c;

  const save = useMutation({
    mutationFn: (v: FormValues) =>
      slip
        ? api<BookingSlip>(`booking-slips/${slip.id}`, {
            method: "PUT",
            json: toPayload(v),
          })
        : api<BookingSlip>("booking-slips", {
            method: "POST",
            json: toPayload(v),
          }),
    onSuccess: (saved) => {
      setFormError(null);
      qc.setQueryData(["booking-slip", saved.id], saved);
      qc.invalidateQueries({ queryKey: ["booking-slips"] });
      reset(toForm(saved));
      if (slip) {
        toast.success(`Slip ${saved.slip_no} saved`);
      } else {
        toast.success(`Booking saved as slip no. ${saved.slip_no}`);
        router.replace(`/admin/booking-slips/${saved.id}`);
      }
    },
    onError: (err) => setFormError(showError(err, setError)),
  });

  const remove = useMutation({
    mutationFn: () => api(`booking-slips/${slip!.id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["booking-slips"] });
      toast.success(`Slip ${slip!.slip_no} deleted`);
      router.replace("/admin/booking-slips");
    },
    onError: (err) => showError(err),
  });

  const onSubmit = handleSubmit(
    (v) => save.mutate(v),
    () => {
      setFormError("Some fields need attention.");
      toast.error("Some fields need attention");
    },
  );

  // Warn before leaving with unsaved changes; ⌘/Ctrl+S saves.
  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) e.preventDefault();
    };
    const keys = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void onSubmit();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("keydown", keys);
    };
  }, [isDirty, onSubmit]);

  const pickPackage = (id: string) => {
    setValue("package_id", id, { shouldDirty: true });
    const p = packages.data?.find((o) => o.id === id);
    if (!p) return;
    setValue("tour_name", p.name, { shouldDirty: true, shouldValidate: true });
    if (!int(getValues("adult_price")))
      setValue("adult_price", String(p.base_price), { shouldDirty: true });
  };

  const err = (name: Path<FormValues>) => {
    const parts = name.split(".");
    let node: unknown = errors;
    for (const k of parts)
      node = (node as Record<string, unknown> | undefined)?.[k];
    return (node as { message?: string } | undefined)?.message;
  };

  const required = (what: string) => ({ required: `Enter ${what}` });
  const slipNo = slip?.slip_no ?? nextNo.data?.next_slip_no;
  const party = totals.a + totals.c;
  const listed = passengers.fields.length;
  const blankPassenger = (): PassengerRow => ({ name: "", gender: "", age: "", aadhaar: "" });
  const addPassenger = () =>
    passengers.append(
      // The first traveller is usually the person booking.
      listed === 0 ? { ...blankPassenger(), name: getValues("customer_name").trim() } : blankPassenger(),
      { shouldFocus: listed > 0 },
    );
  /** One row for everyone booked, so a big group can be typed straight down the list. */
  const addRowsForParty = () =>
    passengers.append(
      Array.from({ length: party - listed }, (_, i) =>
        listed === 0 && i === 0 ? { ...blankPassenger(), name: getValues("customer_name").trim() } : blankPassenger(),
      ),
      { shouldFocus: false },
    );

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className={cn("grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]", showBar && "pb-20 xl:pb-0")}
    >
      <div className="@container min-w-0 space-y-6">
        {formError && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {formError}
          </p>
        )}

        <Card title="Customer">
          <div className="grid gap-4 @lg:grid-cols-2">
            <Field label="Name" required error={err("customer_name")}>
              <Input
                {...register("customer_name", required("the customer's name"))}
                placeholder="e.g. Patel Hemlata"
                autoComplete="off"
                invalid={!!err("customer_name")}
              />
            </Field>
            <Field
              label="Mobile"
              required
              error={err("mobile")}
              hint="10-digit mobile, or with +country code. The WhatsApp bill goes here."
            >
              <Input
                {...register("mobile", required("a mobile number"))}
                inputMode="tel"
                placeholder="98765 43210"
                autoComplete="off"
                invalid={!!err("mobile")}
              />
            </Field>
            <Field
              label="Second mobile"
              error={err("alt_mobile")}
              hint="Optional. A family member or another number to reach the group."
            >
              <Input
                {...register("alt_mobile")}
                inputMode="tel"
                placeholder="98257 31922"
                autoComplete="off"
                invalid={!!err("alt_mobile")}
              />
            </Field>
          </div>
        </Card>

        <Card title="Destination and dates">
          <div className="grid gap-4 @lg:grid-cols-2">
            <Field
              label="Package"
              hint="Optional. Fills in the destination and price per adult."
              className="@lg:col-span-2"
            >
              <Select
                value={packageId}
                onChange={(e) => pickPackage(e.target.value)}
                options={(packages.data ?? []).map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.code})`,
                }))}
                placeholder={
                  packages.isLoading
                    ? "Loading packages…"
                    : "Custom tour (no package)"
                }
              />
            </Field>
            <Field
              label="Destination"
              required
              error={err("tour_name")}
              className="@lg:col-span-2"
              hint="Printed on the bill."
            >
              <Input
                {...register("tour_name", required("the destination"))}
                placeholder="e.g. Kashmir"
                invalid={!!err("tour_name")}
              />
            </Field>
            <Field label="Booking date" required error={err("booking_date")}>
              <Input
                type="date"
                {...register("booking_date", required("the booking date"))}
                invalid={!!err("booking_date")}
              />
            </Field>
            <Field label="Departure date" error={err("tour_date")}>
              <Input
                type="date"
                {...register("tour_date")}
                invalid={!!err("tour_date")}
              />
            </Field>
          </div>
        </Card>

        <Card title="Passengers and package amount">
          <div className="grid gap-4 @lg:grid-cols-2">
            <Field label="Adults" required error={err("adults")}>
              <Input
                type="number"
                min={1}
                max={500}
                {...register("adults", {
                  validate: (v) => int(v) >= 1 || "At least 1 adult",
                })}
                invalid={!!err("adults")}
              />
            </Field>
            <Field label="Children" error={err("children")}>
              <Input
                type="number"
                min={0}
                max={500}
                {...register("children")}
                invalid={!!err("children")}
              />
            </Field>
            <Field
              label="Package amount per adult (₹)"
              required
              error={err("adult_price")}
            >
              <Input
                inputMode="numeric"
                {...register("adult_price", {
                  validate: (v) =>
                    (v.trim() !== "" && int(v) >= 0) ||
                    "Enter the amount per adult",
                })}
                placeholder="24200"
                invalid={!!err("adult_price")}
              />
            </Field>
            <Field
              label="Package amount per child (₹)"
              required={children > 0}
              error={err("child_price")}
            >
              <Input
                inputMode="numeric"
                disabled={children === 0}
                {...register("child_price", {
                  validate: (v, all) =>
                    int(all.children) === 0 ||
                    int(v) > 0 ||
                    "Enter the amount per child",
                })}
                placeholder={children ? "19200" : "No children"}
                invalid={!!err("child_price")}
              />
            </Field>
          </div>
          <dl className="mt-5 divide-y divide-ink-900/6 rounded-lg bg-sand-50/70 text-sm">
            <div className="flex justify-between px-4 py-2.5">
              <dt className="text-ink-700">
                Adults: {totals.a} × {rupees(totals.adultPrice)}
              </dt>
              <dd className="font-semibold tabular-nums text-ink-900">
                {rupees(totals.adultTotal)}
              </dd>
            </div>
            {totals.c > 0 && (
              <div className="flex justify-between px-4 py-2.5">
                <dt className="text-ink-700">
                  Children: {totals.c} × {rupees(totals.childPrice)}
                </dt>
                <dd className="font-semibold tabular-nums text-ink-900">
                  {rupees(totals.childTotal)}
                </dd>
              </div>
            )}
            <div className="flex justify-between px-4 py-2.5">
              <dt className="font-semibold text-navy-900">
                Total for {totals.a + totals.c} passenger
                {totals.a + totals.c === 1 ? "" : "s"}
              </dt>
              <dd className="font-bold tabular-nums text-navy-900">
                {rupees(totals.total)}
              </dd>
            </div>
          </dl>
        </Card>

        <Card title="Travel and stay">
          <div className="grid gap-4 @lg:grid-cols-2">
            <Field label="Train">
              <Controller
                control={control}
                name="train_class"
                render={({ field }) => (
                  <Choice
                    label="Train"
                    value={field.value}
                    onChange={field.onChange}
                    options={TRAIN_OPTIONS}
                  />
                )}
              />
            </Field>
            <Field label="Hotel room">
              <Controller
                control={control}
                name="room_type"
                render={({ field }) => (
                  <Choice
                    label="Hotel room"
                    value={field.value}
                    onChange={field.onChange}
                    options={ROOM_OPTIONS}
                  />
                )}
              />
            </Field>
            <Field
              label="Persons per room"
              hint="e.g. 2 to 3: the room is shared by 2 to 3 people. Leave the second box empty for an exact number."
              error={err("room_share_min") ?? err("room_share_max")}
              className="@lg:col-span-2"
            >
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={1}
                  max={10}
                  aria-label="Persons per room, from"
                  className="w-24"
                  placeholder="2"
                  {...register("room_share_min", {
                    validate: (v) =>
                      v.trim() === "" || (int(v) >= 1 && int(v) <= 10) || "Between 1 and 10",
                  })}
                  invalid={!!err("room_share_min")}
                />
                <span className="text-sm text-ink-500">to</span>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  aria-label="Persons per room, up to"
                  className="w-24"
                  placeholder="3"
                  {...register("room_share_max", {
                    validate: (v, all) =>
                      v.trim() === "" ||
                      ((int(v) >= 1 && int(v) <= 10) || "Between 1 and 10") &&
                        (!all.room_share_min.trim() ||
                          int(v) >= int(all.room_share_min) ||
                          "Can't be less than the first number"),
                  })}
                  invalid={!!err("room_share_max")}
                />
                <span className="text-sm text-ink-500">persons per room</span>
              </div>
            </Field>
          </div>
        </Card>

        <Card
          title="Passenger names"
          actions={
            <span
              className={cn(
                "text-xs font-medium tabular-nums",
                listed > party ? "text-amber-700" : "text-ink-500",
              )}
            >
              {listed} listed · {party} booked
            </span>
          }
        >
          <p className="-mt-1 mb-4 text-sm text-ink-500">
            Printed on the booking form with each traveller&apos;s Aadhaar
            number. Anyone not listed gets a blank line to fill in by hand.
            Press Enter in a name to add the next row.
          </p>
          {passengers.fields.length > 0 && (
            <div className="space-y-2">
              <div className="hidden grid-cols-[1.75rem_minmax(0,1fr)_7rem_4.5rem_10.5rem_2.25rem] gap-2 px-0.5 text-xs font-semibold uppercase tracking-wide text-ink-500 @lg:grid">
                <span>No.</span>
                <span>Name</span>
                <span>Gender</span>
                <span>Age</span>
                <span>Aadhaar no.</span>
                <span />
              </div>
              {passengers.fields.map((f, i) => (
                <div
                  key={f.id}
                  className="grid grid-cols-[1.75rem_minmax(0,1fr)_2.25rem] items-start gap-2 @lg:grid-cols-[1.75rem_minmax(0,1fr)_7rem_4.5rem_10.5rem_2.25rem]"
                >
                  <span className="pt-2.5 text-sm font-semibold tabular-nums text-navy-900">
                    {i + 1}
                  </span>
                  <Field error={err(`passengers.${i}.name`)}>
                    <Input
                      aria-label={`Passenger ${i + 1}: name`}
                      placeholder="Full name"
                      autoComplete="off"
                      maxLength={80}
                      {...register(`passengers.${i}.name`, {
                        validate: (v) =>
                          v.trim().length >= 2 || "Enter a name, or remove this row",
                      })}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                        e.preventDefault(); // Enter moves down the list instead of saving the form
                        const next = document.querySelector<HTMLInputElement>(
                          `[aria-label="Passenger ${i + 2}: name"]`,
                        );
                        if (next) next.focus();
                        else if (listed < 200) passengers.append(blankPassenger());
                      }}
                      invalid={!!err(`passengers.${i}.name`)}
                    />
                  </Field>
                  <div className="col-start-2 grid grid-cols-[minmax(0,1fr)_5rem] gap-2 @lg:col-start-auto @lg:contents">
                    <Select
                      aria-label={`Passenger ${i + 1}: gender`}
                      {...register(`passengers.${i}.gender`)}
                      options={[
                        { value: "M", label: "Male" },
                        { value: "F", label: "Female" },
                      ]}
                      placeholder="Gender"
                    />
                    <Field error={err(`passengers.${i}.age`)}>
                      <Input
                        type="number"
                        min={0}
                        max={120}
                        aria-label={`Passenger ${i + 1}: age`}
                        placeholder="Age"
                        {...register(`passengers.${i}.age`, {
                          validate: (v) =>
                            v.trim() === "" || (int(v) >= 0 && int(v) <= 120) || "0 to 120",
                        })}
                        invalid={!!err(`passengers.${i}.age`)}
                      />
                    </Field>
                    <Field error={err(`passengers.${i}.aadhaar`)} className="col-span-2 @lg:col-span-1">
                      <AadhaarInput
                        index={i}
                        invalid={!!err(`passengers.${i}.aadhaar`)}
                        {...register(`passengers.${i}.aadhaar`, { validate: aadhaarError })}
                      />
                    </Field>
                  </div>
                  <button
                    type="button"
                    onClick={() => passengers.remove(i)}
                    aria-label={`Remove passenger ${i + 1}`}
                    className="col-start-3 row-start-1 mt-0.5 grid size-9 place-items-center rounded-lg text-ink-400 transition hover:bg-red-50 hover:text-red-600 @lg:col-start-auto @lg:row-start-auto"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className={cn("flex flex-wrap items-center gap-2", listed > 0 && "mt-4")}>
            <Btn size="sm" onClick={addPassenger} disabled={listed >= 200}>
              <Plus className="size-4" /> Add passenger
            </Btn>
            {party - listed > 1 && (
              <Btn size="sm" variant="ghost" onClick={addRowsForParty}>
                Add {party - listed} rows for everyone booked
              </Btn>
            )}
            {listed > party && (
              <p className="basis-full text-xs text-amber-700">
                {listed} names for {party} passengers booked. If they are all
                travelling, update the adults and children above so the total
                is right.
              </p>
            )}
          </div>
        </Card>

        <Card title="Payments received">
          <p className="-mt-1 mb-4 text-sm text-ink-500">
            The advance plus up to three more instalments. Leave unused rows
            empty.
          </p>
          <div className="space-y-3">
            {PAYMENT_LABELS.map((ord, i) => (
              <div
                key={ord}
                className="grid gap-3 rounded-lg border border-ink-900/8 p-3 @lg:grid-cols-[8.5rem_minmax(0,1fr)_9rem_10rem] @lg:items-end @lg:border-0 @lg:p-0 @3xl:grid-cols-[8.5rem_minmax(0,1fr)_9rem_10rem_minmax(0,1fr)]"
              >
                <p className="text-sm font-semibold text-navy-900 @lg:pb-2.5">
                  {ord}
                </p>
                <Field
                  label={i === 0 ? "Amount (₹)" : undefined}
                  error={err(`payments.${i}.amount`)}
                >
                  <Input
                    inputMode="numeric"
                    aria-label={ord}
                    {...register(`payments.${i}.amount`, {
                      validate: (v) =>
                        v.trim() === "" ||
                        int(v) > 0 ||
                        "Enter an amount above 0",
                    })}
                    placeholder="0"
                    invalid={!!err(`payments.${i}.amount`)}
                  />
                </Field>
                <Field label={i === 0 ? "Mode" : undefined}>
                  <Select
                    aria-label={`${ord}: mode`}
                    {...register(`payments.${i}.mode`)}
                    options={MODES}
                  />
                </Field>
                <Field label={i === 0 ? "Date" : undefined}>
                  <Input
                    type="date"
                    aria-label={`${ord}: date`}
                    {...register(`payments.${i}.paid_on`)}
                  />
                </Field>
                <Field
                  label={i === 0 ? "Reference / note" : undefined}
                  className="@lg:col-span-4 @3xl:col-span-1"
                >
                  <Input
                    aria-label={`${ord}: reference or note`}
                    {...register(`payments.${i}.note`)}
                    maxLength={80}
                    placeholder="UPI ref, cheque no…"
                  />
                </Field>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Notes on the bill">
          <Field
            hint="Printed on the bill the customer receives, e.g. what's included."
            error={err("notes")}
          >
            <Textarea
              rows={3}
              maxLength={2000}
              {...register("notes")}
              placeholder="e.g. 3 AC rooms included. Houseboat stay included."
            />
          </Field>
        </Card>
      </div>

      <aside className="min-w-0 space-y-4 xl:sticky xl:top-6">
        <Card>
          <div className="p-5">
            <div className="flex items-center justify-between gap-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-500">Slip no.</p>
              <p className="font-mono text-[2rem] font-bold leading-none tracking-tight text-saffron-600">{slipNo ?? "…"}</p>
            </div>
            {!slip && <p className="mt-2 text-xs leading-relaxed text-ink-500">Given when you save. Numbers start at 800 and never repeat.</p>}

            <dl className="mt-5 space-y-1 border-t border-ink-900/8 pt-4 text-sm">
              <div className="flex items-center justify-between px-3 py-1.5">
                <dt className="text-ink-700">Total amount</dt>
                <dd className="font-semibold tabular-nums text-ink-900">{rupees(totals.total)}</dd>
              </div>
              <div className="flex items-center justify-between px-3 py-1.5">
                <dt className="text-ink-700">Received</dt>
                <dd className="font-semibold tabular-nums text-emerald-700">{rupees(totals.paid)}</dd>
              </div>
              <div
                className={cn(
                  "!mt-3 flex items-center justify-between rounded-lg px-3 py-2.5",
                  totals.due < 0 ? "bg-red-50 text-red-700" : totals.due > 0 ? "bg-saffron-500 text-white" : "bg-emerald-50 text-emerald-800",
                )}
              >
                <dt className="font-semibold">{totals.due < 0 ? "Over-paid" : totals.due > 0 ? "Balance due" : "Fully paid"}</dt>
                <dd className="text-base font-bold tabular-nums">{rupees(Math.abs(totals.due))}</dd>
              </div>
            </dl>
            {totals.due > 0 && <p className="mt-2 px-3 text-xs leading-relaxed text-ink-500">{balanceReminder(departure || null, bookedOn)}</p>}
            {totals.due < 0 && <p className="mt-2 px-3 text-xs font-medium text-red-700">Payments add up to more than the total. Check the amounts.</p>}

            <Btn type="submit" variant="primary" className="mt-5 w-full" loading={save.isPending} disabled={!!slip && !isDirty}>
              <Save className="size-4" /> {slip ? (isDirty ? "Save changes" : "Saved") : "Save booking"}
            </Btn>
            {slip && (
              <p className="mt-3 text-center text-xs text-ink-500">
                Created {fmtDate(slip.created_at)}
                {slip.created_by_name ? ` by ${slip.created_by_name}` : ""}
              </p>
            )}
          </div>
        </Card>

        {slip && <BillActions slip={slip} dirty={isDirty} />}

        {slip && user.isAdmin && (
          <ConfirmButton
            title={`Delete slip ${slip.slip_no}?`}
            description="The booking and its bill link are removed for good. The slip number is not reused."
            onConfirm={() => remove.mutateAsync()}
            trigger={(open) => (
              <Btn
                variant="ghost"
                className="w-full text-red-700"
                onClick={open}
              >
                <Trash2 className="size-4" /> Delete slip
              </Btn>
            )}
          />
        )}
      </aside>

      {/* Below xl the summary sits under the long form, so keep Save in reach. */}
      {showBar && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-ink-900/10 bg-white/95 backdrop-blur lg:left-64 xl:hidden">
          <div className="mx-auto flex max-w-[88rem] items-center justify-between gap-3 px-4 py-3 md:px-8">
            <p className="min-w-0 text-sm">
              <span className="block text-xs text-ink-500">{totals.due < 0 ? "Over-paid" : totals.due > 0 ? "Balance due" : "Fully paid"}</span>
              <span className={cn("font-bold tabular-nums", totals.due < 0 ? "text-red-700" : totals.due > 0 ? "text-saffron-600" : "text-emerald-700")}>
                {rupees(Math.abs(totals.due))}
              </span>
              <span className="text-ink-500"> of {rupees(totals.total)}</span>
            </p>
            <Btn type="submit" variant="primary" className="shrink-0" loading={save.isPending}>
              <Save className="size-4" /> {slip ? "Save changes" : "Save booking"}
            </Btn>
          </div>
        </div>
      )}
    </form>
  );
}

// ---------------------------------------------------------------- bill: download, print, WhatsApp, share

const subscribeNoop = () => () => {};

function canShareFiles() {
  try {
    return (
      typeof navigator !== "undefined" &&
      !!navigator.canShare?.({
        files: [new File([""], "bill.pdf", { type: "application/pdf" })],
      })
    );
  } catch {
    return false;
  }
}

function whatsappText(s: BookingSlip) {
  const lines = [
    `Namaste ${s.customer_name} 🙏`,
    `Thank you for booking with ${BRAND}.`,
    "",
    `*Booking slip no. ${s.slip_no}*`,
    `Destination: ${s.tour_name}`,
    s.tour_date ? `Departure date: ${fmtDate(s.tour_date)}` : null,
    `Passengers: ${pax(s.adults, s.children)}`,
    s.train_class ? `Train: ${CLASS_LABEL[s.train_class]}` : null,
    s.room_type ? `Hotel room: ${CLASS_LABEL[s.room_type]}` : null,
    roomSharing(s.room_share_min, s.room_share_max)
      ? `Room sharing: ${roomSharing(s.room_share_min, s.room_share_max)}`
      : null,
    `Total amount: ${rupees(s.amount_total)}`,
    `Received: ${rupees(s.amount_paid)}`,
    s.amount_due > 0
      ? `*Balance due: ${rupees(s.amount_due)}*`
      : "Fully paid. Thank you!",
    s.amount_due > 0 ? balanceReminder(s.tour_date, s.booking_date) : null,
    "",
    `Booking slip (bill): ${s.bill_url}`,
    `Booking form: ${s.booking_form_url}`,
    "",
    "Explore • Experience • Memories",
  ];
  return lines.filter((l) => l !== null).join("\n");
}

type SlipDoc = "bill" | "booking-form";
const DOCS: { kind: SlipDoc; title: string; what: string }[] = [
  { kind: "bill", title: "Booking slip", what: "The bill: amounts and payments received." },
  {
    kind: "booking-form",
    title: "Booking form",
    what: "Passenger names with Aadhaar numbers, and the cancellation policy.",
  },
];

function BillActions({ slip, dirty }: { slip: BookingSlip; dirty: boolean }) {
  const shareable = useSyncExternalStore(
    subscribeNoop,
    canShareFiles,
    () => false,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const cached = useRef(new Map<string, File>());
  const localLink = /\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(
    slip.bill_url,
  );
  const pdfPath = (kind: SlipDoc) => `booking-slips/${slip.id}/${kind}.pdf`;
  const filename = (kind: SlipDoc) =>
    `hanumant-holidays-${kind}-${slip.slip_no}.pdf`;

  const pdfFile = async (kind: SlipDoc) => {
    const key = `${kind}:${slip.updated_at}`;
    let file = cached.current.get(key);
    if (!file) {
      const blob = await fetchBlob(pdfPath(kind));
      file = new File([blob], filename(kind), { type: "application/pdf" });
      cached.current.set(key, file);
    }
    return file;
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) showError(e);
    } finally {
      setBusy(null);
    }
  };

  const print = (kind: SlipDoc) => {
    // Safari can't print a PDF inside a hidden frame: open it in a tab (opened now, while the click still counts).
    const safari = /^((?!chrome|android|crios|fxios).)*safari/i.test(
      navigator.userAgent,
    );
    const tab = safari ? window.open("", "_blank") : null;
    void run(`print:${kind}`, async () => {
      const url = URL.createObjectURL(await pdfFile(kind));
      if (tab) {
        tab.location.href = url;
        return;
      }
      const frame = document.createElement("iframe");
      frame.style.cssText =
        "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
      frame.src = url;
      frame.onload = () =>
        setTimeout(() => {
          frame.contentWindow?.focus();
          frame.contentWindow?.print();
        }, 150);
      document.body.append(frame);
      setTimeout(() => {
        frame.remove();
        URL.revokeObjectURL(url);
      }, 120_000);
    });
  };

  const share = () =>
    run("share", async () => {
      const files = [await pdfFile("bill"), await pdfFile("booking-form")];
      try {
        await navigator.share({
          files,
          title: `Booking ${slip.slip_no}`,
          text: `${BRAND}: booking slip and booking form no. ${slip.slip_no}`,
        });
      } catch (e) {
        // The downloads took long enough for the browser to forget the click: the files are ready now.
        if (e instanceof DOMException && e.name === "NotAllowedError")
          toast.info("The PDFs are ready. Tap Share PDFs again.");
        else throw e;
      }
    });

  const wa = `https://wa.me/${slip.mobile.replace(/\D/g, "")}?text=${encodeURIComponent(whatsappText(slip))}`;

  return (
    <Card title="Bill and booking form">
      {dirty && (
        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
          Save your changes first so the PDFs match.
        </p>
      )}
      <div className="space-y-4">
        {DOCS.map((d) => (
          <div key={d.kind}>
            <p className="text-sm font-semibold text-navy-900">{d.title}</p>
            <p className="mb-2 text-xs text-ink-500">{d.what}</p>
            <div className="grid grid-cols-2 gap-2">
              <Btn
                size="sm"
                disabled={dirty}
                loading={busy === `download:${d.kind}`}
                onClick={() =>
                  run(`download:${d.kind}`, () =>
                    download(`${pdfPath(d.kind)}?download=true`, filename(d.kind)),
                  )
                }
              >
                <Download className="size-4" /> Download
              </Btn>
              <Btn
                size="sm"
                disabled={dirty}
                loading={busy === `print:${d.kind}`}
                onClick={() => print(d.kind)}
              >
                <Printer className="size-4" /> Print
              </Btn>
            </div>
          </div>
        ))}
        <div className="grid gap-2 border-t border-ink-900/8 pt-4">
          <a
            href={dirty ? undefined : wa}
            target="_blank"
            rel="noreferrer"
            aria-disabled={dirty}
            className={cn(
              "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1ebe5b]",
              dirty && "pointer-events-none opacity-50",
            )}
          >
            <MessageCircle className="size-4" /> Send on WhatsApp
          </a>
          {shareable && (
            <Btn disabled={dirty} loading={busy === "share"} onClick={share}>
              <Share2 className="size-4" /> Share PDFs
            </Btn>
          )}
        </div>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink-500">
        WhatsApp opens a chat with {displayMobile(slip.mobile)} with the booking
        summary and links to both PDFs.
        {shareable && " Share PDFs attaches both files."}
      </p>
      {localLink && (
        <p className="mt-2 rounded-lg bg-sand-50 px-3 py-2 text-xs text-ink-700">
          The links point to this computer, so the customer can&apos;t open
          them until the API is online. Until then, download the PDFs and attach
          them in WhatsApp.
        </p>
      )}
    </Card>
  );
}
