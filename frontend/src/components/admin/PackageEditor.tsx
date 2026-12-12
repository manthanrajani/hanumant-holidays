"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Copy, ExternalLink, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Controller, useFieldArray, useForm, useWatch, type Control, type UseFormRegister, type FieldErrors } from "react-hook-form";
import { toast } from "sonner";
import { api } from "@/lib/admin/client";
import { label, showError } from "@/lib/admin/format";
import type { PackageAdminOut, PackageIn } from "@/lib/admin/types";
import { cn } from "@/lib/utils";
import { Departures } from "./Departures";
import { GalleryEditor } from "./images";
import { MultiPick } from "./MultiPick";
import { useDestinationOptions, usePolicyOptions, useThemeOptions } from "./queries";
import { useUser } from "./session";
import { Badge, Btn, Card, ConfirmButton, Field, IconBtn, Input, LinesInput, PageHeader, Select, TagsInput, Textarea, Toggle } from "./ui";

export const EMPTY_PACKAGE: PackageIn = {
  slug: "",
  code: "",
  title: "",
  summary: "",
  description: "",
  region: "india",
  tour_type: "group",
  duration_days: 6,
  duration_nights: 5,
  route: [],
  start_city: "",
  end_city: "",
  highlights: [],
  includes_flights: false,
  includes_hotel: true,
  includes_meals: true,
  includes_transfers: true,
  includes_sightseeing: true,
  meal_plan: "veg",
  base_price: 0,
  original_price: null,
  price_unit: "per_person_twin",
  rating_avg: 0,
  rating_count: 0,
  is_featured: false,
  is_bestseller: false,
  is_featured_of_month: false,
  is_published: false,
  sort_order: 0,
  cancellation_policy_id: null,
  destination_ids: [],
  theme_ids: [],
  images: [],
  itinerary: [],
  inclusions: [],
  exclusions: [],
  hotels: [],
  faqs: [],
  seo_title: "",
  seo_description: "",
  og_image_url: "",
};

/** API response → form values (drop ids and server-only fields). */
function toForm(p: PackageAdminOut): PackageIn {
  return {
    ...EMPTY_PACKAGE,
    ...Object.fromEntries(Object.keys(EMPTY_PACKAGE).map((k) => [k, (p as unknown as Record<string, unknown>)[k] ?? EMPTY_PACKAGE[k as keyof PackageIn]])),
    images: p.images.map(({ url, alt, width, height, blur_data_url }) => ({ url, alt, width, height, blur_data_url })),
    itinerary: p.itinerary.map((d) => ({
      title: d.title,
      description: d.description,
      meals: d.meals,
      overnight_city: d.overnight_city ?? "",
      hotel_name: d.hotel_name ?? "",
      activities: d.activities,
      optional_activities: d.optional_activities,
    })),
    hotels: p.hotels.map((h) => ({ ...h, note: h.note ?? "" })),
    seo_title: p.seo_title ?? "",
    seo_description: p.seo_description ?? "",
    og_image_url: p.og_image_url ?? "",
  } as PackageIn;
}

/** Form values → API payload: blanks become null, numbers stay numbers. */
function toPayload(v: PackageIn): PackageIn {
  const blank = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);
  const original = Number(v.original_price);
  return {
    ...v,
    slug: blank(v.slug),
    original_price: Number.isFinite(original) && original > 0 ? original : null,
    cancellation_policy_id: v.cancellation_policy_id || null,
    seo_title: blank(v.seo_title),
    seo_description: blank(v.seo_description),
    og_image_url: blank(v.og_image_url),
    itinerary: v.itinerary.map((d) => ({ ...d, overnight_city: blank(d.overnight_city), hotel_name: blank(d.hotel_name) })),
    hotels: v.hotels.map((h) => ({ ...h, note: blank(h.note) })),
  };
}

const SECTIONS = [
  ["basics", "Basics"],
  ["pricing", "Pricing & inclusions"],
  ["photos", "Photos"],
  ["itinerary", "Itinerary"],
  ["details", "Included / excluded"],
  ["hotels", "Hotels"],
  ["faqs", "FAQs"],
  ["visibility", "Visibility & badges"],
  ["seo", "SEO"],
  ["departures", "Departure dates"],
] as const;

function Section({ id, title, description, children, actions }: { id: string; title: string; description?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6">
      <Card
        title={
          <span>
            {title}
            {description && <span className="mt-0.5 block text-xs font-normal text-ink-500">{description}</span>}
          </span>
        }
        actions={actions}
      >
        {children}
      </Card>
    </section>
  );
}

type FormBits = { control: Control<PackageIn>; register: UseFormRegister<PackageIn>; errors: FieldErrors<PackageIn> };

function ItineraryEditor({ control, register, errors }: FormBits) {
  const { fields, append, remove, move, insert } = useFieldArray({ control, name: "itinerary" });
  return (
    <div className="space-y-3">
      {fields.map((f, i) => (
        <div key={f.id} className="rounded-lg border border-ink-900/10 bg-sand-50/40 p-4">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white">{i + 1}</span>
            <Input {...register(`itinerary.${i}.title`, { required: "Give the day a title" })} placeholder="e.g. Arrive in Srinagar, Shikara ride on Dal Lake" className="font-semibold" invalid={!!errors.itinerary?.[i]?.title} />
            <div className="flex shrink-0">
              <IconBtn label="Move up" disabled={i === 0} onClick={() => move(i, i - 1)}>
                <ArrowUp className="size-4" />
              </IconBtn>
              <IconBtn label="Move down" disabled={i === fields.length - 1} onClick={() => move(i, i + 1)}>
                <ArrowDown className="size-4" />
              </IconBtn>
              <IconBtn label="Insert a day after" onClick={() => insert(i + 1, { title: "", description: "", meals: [], activities: [], optional_activities: [], overnight_city: "", hotel_name: "" })}>
                <Plus className="size-4" />
              </IconBtn>
              <IconBtn label="Remove day" className="hover:text-red-600" onClick={() => remove(i)}>
                <Trash2 className="size-4" />
              </IconBtn>
            </div>
          </div>
          {errors.itinerary?.[i]?.title && <p className="-mt-2 mb-2 text-xs font-medium text-red-600">{errors.itinerary[i]?.title?.message}</p>}
          <Textarea rows={3} {...register(`itinerary.${i}.description`)} placeholder="What happens on this day" />
          <div className="mt-3 grid gap-3 md:grid-cols-[auto_1fr_1fr]">
            <Field label="Meals">
              <Controller
                control={control}
                name={`itinerary.${i}.meals`}
                render={({ field }) => (
                  <div className="flex gap-1">
                    {(["B", "L", "D"] as const).map((m) => {
                      const on = field.value.includes(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          title={{ B: "Breakfast", L: "Lunch", D: "Dinner" }[m]}
                          onClick={() => field.onChange(on ? field.value.filter((x) => x !== m) : (["B", "L", "D"] as const).filter((x) => x === m || field.value.includes(x)))}
                          className={cn("size-10 rounded-lg border text-sm font-bold transition", on ? "border-teal-600 bg-teal-600 text-white" : "border-ink-900/15 bg-white text-ink-500 hover:border-ink-900/30")}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                )}
              />
            </Field>
            <Field label="Overnight in">
              <Input {...register(`itinerary.${i}.overnight_city`)} placeholder="City" />
            </Field>
            <Field label="Hotel">
              <Input {...register(`itinerary.${i}.hotel_name`)} placeholder="Hotel name or similar" />
            </Field>
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <Field label="Sightseeing & activities">
              <Controller control={control} name={`itinerary.${i}.activities`} render={({ field }) => <TagsInput value={field.value} onChange={field.onChange} placeholder="Add activity" />} />
            </Field>
            <Field label="Optional (extra cost)">
              <Controller control={control} name={`itinerary.${i}.optional_activities`} render={({ field }) => <TagsInput value={field.value} onChange={field.onChange} placeholder="Add optional activity" />} />
            </Field>
          </div>
        </div>
      ))}
      <Btn
        className="w-full border-dashed"
        onClick={() => append({ title: "", description: "", meals: ["B", "D"], activities: [], optional_activities: [], overnight_city: "", hotel_name: "" })}
      >
        <Plus className="size-4" /> Add day {fields.length + 1}
      </Btn>
    </div>
  );
}

function HotelsEditor({ control, register }: FormBits) {
  const { fields, append, remove } = useFieldArray({ control, name: "hotels" });
  return (
    <div className="space-y-2">
      {fields.length > 0 && (
        <div className="hidden grid-cols-[1fr_1.4fr_6rem_5rem_1fr_2rem] gap-2 px-1 text-xs font-semibold text-ink-500 md:grid">
          <span>City</span>
          <span>Hotel</span>
          <span>Stars</span>
          <span>Nights</span>
          <span>Note</span>
          <span />
        </div>
      )}
      {fields.map((f, i) => (
        <div key={f.id} className="grid gap-2 md:grid-cols-[1fr_1.4fr_6rem_5rem_1fr_2rem]">
          <Input {...register(`hotels.${i}.city`, { required: true })} placeholder="City" />
          <Input {...register(`hotels.${i}.hotel_name`, { required: true })} placeholder="Hotel name" />
          <Select {...register(`hotels.${i}.star_category`, { valueAsNumber: true })} options={["2", "3", "4", "5"].map((s) => ({ value: s, label: `${s}★` }))} />
          <Input type="number" min={0} {...register(`hotels.${i}.nights`, { valueAsNumber: true })} />
          <Input {...register(`hotels.${i}.note`)} placeholder="or similar" />
          <IconBtn label="Remove hotel" className="mt-1 hover:text-red-600" onClick={() => remove(i)}>
            <Trash2 className="size-4" />
          </IconBtn>
        </div>
      ))}
      <Btn size="sm" onClick={() => append({ city: "", hotel_name: "", star_category: 3, nights: 1, note: "or similar" })}>
        <Plus className="size-4" /> Add hotel
      </Btn>
    </div>
  );
}

function FaqsEditor({ control, register }: FormBits) {
  const { fields, append, remove } = useFieldArray({ control, name: "faqs" });
  return (
    <div className="space-y-3">
      {fields.map((f, i) => (
        <div key={f.id} className="flex gap-2">
          <div className="flex-1 space-y-2">
            <Input {...register(`faqs.${i}.question`, { required: true })} placeholder="Question" className="font-semibold" />
            <Textarea rows={2} {...register(`faqs.${i}.answer`, { required: true })} placeholder="Answer" />
          </div>
          <IconBtn label="Remove question" className="hover:text-red-600" onClick={() => remove(i)}>
            <Trash2 className="size-4" />
          </IconBtn>
        </div>
      ))}
      <Btn size="sm" onClick={() => append({ question: "", answer: "" })}>
        <Plus className="size-4" /> Add question
      </Btn>
    </div>
  );
}

export function PackageEditor({ pkg }: { pkg: PackageAdminOut | null }) {
  const router = useRouter();
  const qc = useQueryClient();
  const user = useUser();
  const destinations = useDestinationOptions();
  const themes = useThemeOptions();
  const policies = usePolicyOptions();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<PackageIn>({ defaultValues: pkg ? toForm(pkg) : EMPTY_PACKAGE });
  const { register, control, handleSubmit, reset, setError, formState } = form;
  const { errors, isDirty } = formState;
  const bits: FormBits = { control, register, errors };

  const save = useMutation({
    mutationFn: (v: PackageIn) =>
      pkg ? api<PackageAdminOut>(`packages/${pkg.id}`, { method: "PUT", json: toPayload(v) }) : api<PackageAdminOut>("packages", { method: "POST", json: toPayload(v) }),
    onSuccess: (saved) => {
      setFormError(null);
      qc.setQueryData(["package", saved.id], saved);
      qc.invalidateQueries({ queryKey: ["packages"] });
      qc.invalidateQueries({ queryKey: ["options", "packages"] });
      reset(toForm(saved));
      if (!pkg) {
        toast.success("Package created");
        router.replace(`/admin/packages/${saved.id}`);
      } else {
        toast.success(saved.is_published ? "Saved. The website updates within a few seconds." : "Saved as draft");
      }
    },
    onError: (err) => setFormError(showError(err, setError)),
  });

  const remove = useMutation({
    mutationFn: () => api(`packages/${pkg!.id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["packages"] });
      toast.success("Package deleted");
      router.replace("/admin/packages");
    },
    onError: (err) => showError(err),
  });
  const duplicate = useMutation({
    mutationFn: () => api<PackageAdminOut>(`packages/${pkg!.id}/duplicate`, { method: "POST" }),
    onSuccess: (copy) => {
      qc.invalidateQueries({ queryKey: ["packages"] });
      toast.success("Copy created as a draft");
      router.push(`/admin/packages/${copy.id}`);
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

  const [title, days, basePrice, published, itinerary, seoTitle, seoDescription] = useWatch({
    control,
    name: ["title", "duration_days", "base_price", "is_published", "itinerary", "seo_title", "seo_description"],
  });
  const itineraryCount = itinerary.length;

  return (
    <form onSubmit={onSubmit} noValidate>
      <PageHeader
        back={{ href: "/admin/packages", label: "Packages" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {title || (pkg ? pkg.title : "New package")}
            {pkg && (published ? <Badge tone="green">● Live</Badge> : <Badge>Draft</Badge>)}
          </span>
        }
        description={pkg ? <span className="font-mono">{pkg.code} · /tours/{pkg.slug}</span> : "Fill in the basics, add photos and an itinerary, then publish."}
        actions={
          pkg && (
            <>
              {pkg.is_published && (
                <a href={`/tours/${pkg.slug}`} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg border border-ink-900/15 bg-white px-4 text-sm font-semibold hover:bg-sand-50">
                  <ExternalLink className="size-4" /> View
                </a>
              )}
              <Btn onClick={() => duplicate.mutate()} loading={duplicate.isPending}>
                <Copy className="size-4" /> Duplicate
              </Btn>
              {user.isAdmin && (
                <ConfirmButton
                  title={`Delete “${pkg.title}”?`}
                  description="It disappears from the website. Past bookings and enquiries keep their link to it."
                  onConfirm={() => remove.mutateAsync().then(() => undefined, () => undefined)}
                  trigger={(open) => (
                    <Btn onClick={open} className="text-red-700">
                      <Trash2 className="size-4" /> Delete
                    </Btn>
                  )}
                />
              )}
            </>
          )
        }
      />

      {formError && (
        <div role="alert" className="mb-6 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {formError}
        </div>
      )}

      <div className="grid gap-8 xl:grid-cols-[12rem_minmax(0,1fr)]">
        <nav className="sticky top-6 hidden self-start xl:block" aria-label="Sections">
          <ul className="space-y-0.5 border-l border-ink-900/10">
            {SECTIONS.filter(([id]) => pkg || id !== "departures").map(([id, text]) => (
              <li key={id}>
                <a href={`#${id}`} className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-sm text-ink-500 hover:border-saffron-500 hover:text-ink-900">
                  {text}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-6 pb-24">
          <Section id="basics" title="Basics">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Title" required error={errors.title?.message} className="md:col-span-2">
                <Input {...register("title", { required: "Give the package a title", minLength: { value: 3, message: "At least 3 characters" } })} placeholder="Kashmir – Paradise on Earth" invalid={!!errors.title} />
              </Field>
              <Field label="Code" required error={errors.code?.message} hint="Short internal code, e.g. HH-KSH-06">
                <Input
                  {...register("code", {
                    required: "Add a code",
                    pattern: { value: /^[A-Z0-9-]{3,24}$/, message: "Capital letters, numbers and dashes only" },
                    setValueAs: (v: string) => v.toUpperCase().trim(),
                  })}
                  className="font-mono uppercase"
                  invalid={!!errors.code}
                />
              </Field>
              <Field label="URL slug" error={errors.slug?.message} hint={pkg ? "Changing it changes the page's web address." : "Leave empty to create it from the title."}>
                <Input {...register("slug", { pattern: { value: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, message: "Lowercase letters, numbers and dashes" } })} placeholder="kashmir-paradise-6-days" className="font-mono" />
              </Field>
              <Field label="Summary" hint="One or two sentences for cards and search results." className="md:col-span-2" error={errors.summary?.message}>
                <Textarea rows={2} maxLength={1000} {...register("summary")} />
              </Field>
              <Field label="Overview" className="md:col-span-2" hint="Shown at the top of the tour page. Basic HTML is allowed.">
                <Textarea rows={6} {...register("description")} />
              </Field>
              <Field label="Region">
                <Select {...register("region")} options={["india", "international"]} />
              </Field>
              <Field label="Tour type">
                <Select
                  {...register("tour_type")}
                  options={[
                    { value: "group", label: "Group tour (fixed dates)" },
                    { value: "private", label: "Private tour" },
                    { value: "customisable", label: "Customisable" },
                  ]}
                />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Days" required error={errors.duration_days?.message}>
                  <Input type="number" min={1} max={60} {...register("duration_days", { valueAsNumber: true, required: true, min: 1 })} />
                </Field>
                <Field label="Nights" required error={errors.duration_nights?.message}>
                  <Input type="number" min={0} max={60} {...register("duration_nights", { valueAsNumber: true, required: true, min: 0 })} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Starts in">
                  <Input {...register("start_city")} placeholder="Srinagar" />
                </Field>
                <Field label="Ends in">
                  <Input {...register("end_city")} placeholder="Srinagar" />
                </Field>
              </div>
              <Field label="Route" hint="Places in order, e.g. Srinagar → Gulmarg → Pahalgam" className="md:col-span-2">
                <Controller control={control} name="route" render={({ field }) => <TagsInput value={field.value} onChange={field.onChange} placeholder="Add a stop" />} />
              </Field>
              <Field label="Destinations" hint="The package appears on these destination pages.">
                <Controller control={control} name="destination_ids" render={({ field }) => <MultiPick options={destinations.data ?? []} loading={destinations.isPending} value={field.value} onChange={field.onChange} placeholder="Search destinations" />} />
              </Field>
              <Field label="Themes" hint="Honeymoon, family, pilgrimage…">
                <Controller control={control} name="theme_ids" render={({ field }) => <MultiPick options={themes.data ?? []} loading={themes.isPending} value={field.value} onChange={field.onChange} placeholder="Search themes" />} />
              </Field>
              <Field label="Highlights" hint="One per line. Shown as bullet points." className="md:col-span-2">
                <Controller control={control} name="highlights" render={({ field }) => <LinesInput rows={4} value={field.value} onChange={field.onChange} placeholder={"Shikara ride on Dal Lake\nGondola ride in Gulmarg"} />} />
              </Field>
            </div>
          </Section>

          <Section id="pricing" title="Pricing & inclusions" description="Departure dates can have their own prices; this is the “from” price on cards.">
            <div className="grid gap-4 md:grid-cols-4">
              <Field label="Base price (₹)" required error={errors.base_price?.message}>
                <Input type="number" min={0} {...register("base_price", { valueAsNumber: true, required: "Add a price", min: { value: 0, message: "Can't be negative" } })} invalid={!!errors.base_price} />
              </Field>
              <Field label="Strike-through price (₹)" hint="Optional “was” price; must be higher." error={errors.original_price?.message}>
                <Input type="number" min={0} {...register("original_price", { setValueAs: (v) => (v === "" || v === null ? null : Number(v)) })} />
              </Field>
              <Field label="Price is">
                <Select
                  {...register("price_unit")}
                  options={[
                    { value: "per_person_twin", label: "Per person (twin sharing)" },
                    { value: "per_couple", label: "Per couple" },
                  ]}
                />
              </Field>
              <Field label="Food">
                <Select
                  {...register("meal_plan")}
                  options={[
                    { value: "veg", label: "Pure veg" },
                    { value: "jain", label: "Jain" },
                    { value: "veg_jain", label: "Veg & Jain" },
                    { value: "mixed", label: "Veg & non-veg" },
                  ]}
                />
              </Field>
              <Field label="Cancellation policy" className="md:col-span-2">
                <Select {...register("cancellation_policy_id")} options={(policies.data ?? []).map((p) => ({ value: p.id, label: p.name }))} placeholder="Default policy" />
              </Field>
            </div>
            <p className="mb-3 mt-6 text-[0.8rem] font-semibold text-ink-700">Included in the price</p>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {(["includes_hotel", "includes_meals", "includes_transfers", "includes_sightseeing", "includes_flights"] as const).map((k) => (
                <Controller key={k} control={control} name={k} render={({ field }) => <Toggle checked={field.value} onChange={field.onChange} label={label(k.replace("includes_", ""))} />} />
              ))}
            </div>
          </Section>

          <Section id="photos" title="Photos" description="At least one photo is needed before publishing.">
            <Controller control={control} name="images" render={({ field }) => <GalleryEditor value={field.value} onChange={field.onChange} />} />
          </Section>

          <Section
            id="itinerary"
            title="Itinerary"
            description={`${itineraryCount} of ${days || 0} days written`}
            actions={itineraryCount !== days && itineraryCount > 0 ? <Badge tone="amber">Days don&apos;t match the duration</Badge> : undefined}
          >
            <ItineraryEditor {...bits} />
          </Section>

          <Section id="details" title="Included / excluded" description="One per line.">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Inclusions">
                <Controller control={control} name="inclusions" render={({ field }) => <LinesInput rows={8} value={field.value} onChange={field.onChange} placeholder={"5 nights in 3★ hotels\nDaily breakfast and dinner"} />} />
              </Field>
              <Field label="Exclusions">
                <Controller control={control} name="exclusions" render={({ field }) => <LinesInput rows={8} value={field.value} onChange={field.onChange} placeholder={"Airfare\nPony rides"} />} />
              </Field>
            </div>
          </Section>

          <Section id="hotels" title="Hotels">
            <HotelsEditor {...bits} />
          </Section>

          <Section id="faqs" title="FAQs" description="Questions specific to this tour.">
            <FaqsEditor {...bits} />
          </Section>

          <Section id="visibility" title="Visibility & badges">
            <div className="grid gap-4 md:grid-cols-2">
              <Controller control={control} name="is_published" render={({ field }) => <Toggle checked={field.value} onChange={field.onChange} label="Published" hint="Visible on the website and bookable." />} />
              <Controller control={control} name="is_featured" render={({ field }) => <Toggle checked={field.value} onChange={field.onChange} label="Featured on the home page" />} />
              <Controller control={control} name="is_bestseller" render={({ field }) => <Toggle checked={field.value} onChange={field.onChange} label="Bestseller badge" />} />
              <Controller control={control} name="is_featured_of_month" render={({ field }) => <Toggle checked={field.value} onChange={field.onChange} label="Tour of the month" hint="Shown in the menu. Only one package should have this." />} />
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <Field label="Sort order" hint="Lower numbers show first.">
                <Input type="number" {...register("sort_order", { valueAsNumber: true })} />
              </Field>
              <Field label="Rating (0–5)" hint="From real reviews only.">
                <Input type="number" step="0.1" min={0} max={5} {...register("rating_avg", { valueAsNumber: true, min: 0, max: 5 })} />
              </Field>
              <Field label="Number of reviews">
                <Input type="number" min={0} {...register("rating_count", { valueAsNumber: true, min: 0 })} />
              </Field>
            </div>
          </Section>

          <Section id="seo" title="SEO" description="Optional. Defaults to the title and summary.">
            <div className="grid gap-4">
              <Field label="Page title" hint={`${(seoTitle ?? "").length}/60 characters recommended`}>
                <Input maxLength={160} {...register("seo_title")} placeholder={title} />
              </Field>
              <Field label="Meta description" hint={`${(seoDescription ?? "").length}/155 characters recommended`}>
                <Textarea rows={2} maxLength={320} {...register("seo_description")} />
              </Field>
              <Field label="Social share image URL">
                <Input {...register("og_image_url")} placeholder="Defaults to the cover photo" />
              </Field>
            </div>
          </Section>

          {pkg && (
            <Section id="departures" title="Departure dates" description="Saved straight away; separate from the Save button.">
              <Departures packageId={pkg.id} basePrice={pkg.base_price || basePrice} durationDays={pkg.duration_days} />
            </Section>
          )}
        </div>
      </div>

      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-20 border-t border-ink-900/10 bg-white/95 backdrop-blur transition-transform lg:left-64",
          isDirty || !pkg ? "translate-y-0" : "translate-y-full",
        )}
      >
        <div className="mx-auto flex max-w-[88rem] items-center justify-between gap-3 px-4 py-3 md:px-8">
          <p className="min-w-0 text-sm text-ink-500">{pkg ? "You have unsaved changes." : "New package. Save to add departure dates."}</p>
          <div className="flex shrink-0 gap-2">
            {pkg && (
              <Btn variant="ghost" onClick={() => (reset(toForm(pkg)), setFormError(null))}>
                Discard
              </Btn>
            )}
            <Btn type="submit" variant="primary" loading={save.isPending}>
              {pkg ? "Save changes" : "Create package"}
            </Btn>
          </div>
        </div>
      </div>
    </form>
  );
}
