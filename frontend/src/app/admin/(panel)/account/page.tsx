"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { useUser } from "@/components/admin/session";
import { Badge, Btn, Card, DefList, Field, Input, PageHeader } from "@/components/admin/ui";
import { ApiError, session } from "@/lib/admin/client";
import { fmtStamp } from "@/lib/admin/format";

type Form = { current_password: string; new_password: string; confirm: string };

export default function AccountPage() {
  const user = useUser();
  const router = useRouter();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, setError, getValues, formState } = useForm<Form>();
  const e = formState.errors;

  const onSubmit = handleSubmit(async (v) => {
    setBusy(true);
    try {
      await session.changePassword(v.current_password, v.new_password);
      toast.success("Password changed. Sign in again with your new password.");
      qc.clear();
      router.replace("/admin/login");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields.new_password) setError("new_password", { message: err.fields.new_password });
        else setError("current_password", { message: err.status === 401 || err.code === "INVALID_CREDENTIALS" ? "That's not your current password" : err.message });
      }
      setBusy(false);
    }
  });

  return (
    <>
      <PageHeader title="Account" description="Your details and password." />
      <div className="grid max-w-4xl gap-6 md:grid-cols-2">
        <Card title="Profile">
          <DefList
            items={[
              ["Name", user.name],
              ["Email", user.email],
              ["Phone", user.phone ?? "–"],
              ["Role", user.isAdmin ? <Badge key="r" tone="violet">Admin</Badge> : <Badge key="r" tone="blue">Staff</Badge>],
              ["Member since", fmtStamp(user.created_at)],
            ]}
          />
          <p className="mt-4 text-xs text-ink-500">To change your name or role, ask an admin.</p>
        </Card>
        <Card title="Change password">
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <Field label="Current password" error={e.current_password?.message}>
              <Input type="password" autoComplete="current-password" {...register("current_password", { required: "Required" })} invalid={!!e.current_password} />
            </Field>
            <Field label="New password" error={e.new_password?.message} hint="At least 10 characters with upper and lower case letters and a number.">
              <Input
                type="password"
                autoComplete="new-password"
                {...register("new_password", {
                  validate: (v) => (v.length >= 10 && /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v)) || "At least 10 characters with upper and lower case letters and a number",
                })}
                invalid={!!e.new_password}
              />
            </Field>
            <Field label="Repeat new password" error={e.confirm?.message}>
              <Input type="password" autoComplete="new-password" {...register("confirm", { validate: (v) => v === getValues("new_password") || "Passwords don't match" })} invalid={!!e.confirm} />
            </Field>
            <Btn type="submit" variant="dark" loading={busy}>
              Change password
            </Btn>
            <p className="text-xs text-ink-500">You&apos;ll be signed out on every device and asked to sign in again.</p>
          </form>
        </Card>
      </div>
    </>
  );
}
