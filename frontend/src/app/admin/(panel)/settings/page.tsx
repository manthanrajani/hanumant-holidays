"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useEffect } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import { useUser } from "@/components/admin/session";
import { Btn, Card, Empty, ErrorState, Field, IconBtn, Input, LinesInput, PageHeader, Skeleton, TagsInput, Textarea } from "@/components/admin/ui";
import { api } from "@/lib/admin/client";
import { showError } from "@/lib/admin/format";
import type { SiteSettings } from "@/lib/admin/types";

type Form = Omit<SiteSettings, "socials"> & { socials: { key: string; url: string }[] };

const SOCIALS = ["instagram", "facebook", "youtube", "twitter", "linkedin"];

function toForm(s: SiteSettings): Form {
  const socials = Object.entries(s.socials ?? {}).map(([key, url]) => ({ key, url }));
  return { ...s, socials: socials.length ? socials : [{ key: "instagram", url: "" }] };
}

export default function SettingsPage() {
  const user = useUser();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["settings"], queryFn: () => api<SiteSettings>("settings") });
  const { register, control, handleSubmit, reset, setError, formState } = useForm<Form>();
  const stats = useFieldArray({ control, name: "stats" });
  const branches = useFieldArray({ control, name: "branches" });
  const socials = useFieldArray({ control, name: "socials" });

  useEffect(() => {
    if (q.data) reset(toForm(q.data));
  }, [q.data, reset]);

  const save = useMutation({
    mutationFn: (v: Form) =>
      api<SiteSettings>("settings", {
        method: "PUT",
        json: { ...v, socials: Object.fromEntries(v.socials.filter((s) => s.key && s.url.trim()).map((s) => [s.key.trim().toLowerCase(), s.url.trim()])) },
      }),
    onSuccess: (data) => {
      qc.setQueryData(["settings"], data);
      reset(toForm(data));
      toast.success("Settings saved");
    },
    onError: (err) => showError(err, setError),
  });

  if (!user.isAdmin) return <Empty title="Only admins can change site settings" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-96" />;

  const e = formState.errors;

  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="pb-24">
      <PageHeader title="Site settings" description="Contact details, social links and trust numbers used across the website and in emails." />

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Business">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name" required error={e.name?.message}>
              <Input {...register("name", { required: "Required" })} />
            </Field>
            <Field label="Tagline">
              <Input {...register("tagline")} />
            </Field>
            <Field label="Phone" error={e.phone?.message}>
              <Input {...register("phone")} placeholder="+91 98765 43210" />
            </Field>
            <Field label="WhatsApp number" hint="Country code, digits only: 919876543210" error={e.whatsapp?.message}>
              <Input {...register("whatsapp", { pattern: { value: /^\d{8,15}$/, message: "Digits only, with country code" } })} />
            </Field>
            <Field label="Email" error={e.email?.message}>
              <Input type="email" {...register("email")} />
            </Field>
            <Field label="GST number">
              <Input {...register("gst_number")} className="font-mono uppercase" />
            </Field>
            <Field label="Address" className="sm:col-span-2">
              <Textarea rows={2} {...register("address")} />
            </Field>
            <Field label="Office hours" className="sm:col-span-2">
              <Input {...register("hours")} placeholder="Mon–Sat, 10 am – 7 pm" />
            </Field>
          </div>
        </Card>

        <div className="space-y-6">
          <Card title="Reviews & accreditations">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Google rating">
                <Input type="number" step="0.1" min={0} max={5} {...register("google_rating", { valueAsNumber: true })} />
              </Field>
              <Field label="Google reviews">
                <Input type="number" min={0} {...register("google_reviews", { valueAsNumber: true })} />
              </Field>
              <Field label="Accreditations" hint="e.g. IATA, TAAI, Ministry of Tourism" className="sm:col-span-2">
                <Controller control={control} name="accreditations" render={({ field }) => <TagsInput value={field.value ?? []} onChange={field.onChange} />} />
              </Field>
            </div>
          </Card>

          <Card title="Social links">
            <div className="space-y-2">
              {socials.fields.map((f, i) => (
                <div key={f.id} className="flex gap-2">
                  <Input list="social-networks" {...register(`socials.${i}.key`)} className="w-36" placeholder="instagram" />
                  <Input {...register(`socials.${i}.url`)} placeholder="https://instagram.com/…" />
                  <IconBtn label="Remove link" className="mt-1 hover:text-red-600" onClick={() => socials.remove(i)}>
                    <Trash2 className="size-4" />
                  </IconBtn>
                </div>
              ))}
              <datalist id="social-networks">
                {SOCIALS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
              <Btn size="sm" onClick={() => socials.append({ key: "", url: "" })}>
                <Plus className="size-4" /> Add link
              </Btn>
            </div>
          </Card>
        </div>

        <Card title="Numbers on the home page" actions={<span className="text-xs text-ink-500">e.g. 25,000+ Happy travellers</span>}>
          <div className="space-y-2">
            {stats.fields.map((f, i) => (
              <div key={f.id} className="flex gap-2">
                <Input type="number" {...register(`stats.${i}.value`, { valueAsNumber: true })} className="w-28" aria-label="Number" />
                <Input {...register(`stats.${i}.suffix`)} className="w-16" placeholder="+" aria-label="Suffix" />
                <Input {...register(`stats.${i}.label`)} placeholder="Happy travellers" aria-label="Label" />
                <IconBtn label="Remove" className="mt-1 hover:text-red-600" onClick={() => stats.remove(i)}>
                  <Trash2 className="size-4" />
                </IconBtn>
              </div>
            ))}
            <Btn size="sm" onClick={() => stats.append({ value: 0, suffix: "+", label: "" })}>
              <Plus className="size-4" /> Add number
            </Btn>
          </div>
        </Card>

        <Card title="Branches">
          <div className="space-y-3">
            {branches.fields.map((f, i) => (
              <div key={f.id} className="grid gap-2 rounded-lg border border-ink-900/8 p-3 sm:grid-cols-[1fr_1fr_auto]">
                <Input {...register(`branches.${i}.city`)} placeholder="City" />
                <Input {...register(`branches.${i}.phone`)} placeholder="Phone" />
                <IconBtn label="Remove branch" className="hover:text-red-600" onClick={() => branches.remove(i)}>
                  <Trash2 className="size-4" />
                </IconBtn>
                <Input {...register(`branches.${i}.address`)} placeholder="Address" className="sm:col-span-3" />
              </div>
            ))}
            <Btn size="sm" onClick={() => branches.append({ city: "", address: "", phone: "" })}>
              <Plus className="size-4" /> Add branch
            </Btn>
          </div>
        </Card>

        <Card title="Cancellation policy" className="xl:col-span-2" actions={<span className="text-xs text-ink-500">Printed on every booking bill</span>}>
          <Field hint="One rule per line. They are numbered on the bill in this order. Leave it empty to leave the policy off the bill." error={e.cancellation_policy?.message}>
            <Controller
              control={control}
              name="cancellation_policy"
              render={({ field }) => <LinesInput rows={7} value={field.value ?? []} onChange={field.onChange} placeholder="Cancelled within 2 days of booking: ₹500 per person is deducted." />}
            />
          </Field>
        </Card>
      </div>

      <div className={`fixed inset-x-0 bottom-0 z-20 border-t border-ink-900/10 bg-white/95 backdrop-blur transition-transform lg:left-64 ${formState.isDirty ? "translate-y-0" : "translate-y-full"}`}>
        <div className="mx-auto flex max-w-[88rem] items-center justify-between gap-3 px-4 py-3 md:px-8">
          <p className="text-sm text-ink-500">You have unsaved changes.</p>
          <div className="flex gap-2">
            <Btn variant="ghost" onClick={() => reset(toForm(q.data!))}>
              Discard
            </Btn>
            <Btn type="submit" variant="primary" loading={save.isPending}>
              Save settings
            </Btn>
          </div>
        </div>
      </div>
    </form>
  );
}
