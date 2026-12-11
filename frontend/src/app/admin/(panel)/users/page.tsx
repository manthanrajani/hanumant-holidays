"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { useTeam } from "@/components/admin/queries";
import { useUser } from "@/components/admin/session";
import { Badge, Btn, Empty, ErrorState, Field, IconBtn, Input, Modal, PageHeader, Select, Sheet, Table, TableSkeleton, td, th, Toggle, tr } from "@/components/admin/ui";
import { api } from "@/lib/admin/client";
import { showError, timeAgo } from "@/lib/admin/format";
import type { User, UserRole } from "@/lib/admin/types";
import { cn } from "@/lib/utils";

type UserForm = { name: string; email: string; phone: string; role: UserRole; password: string; is_active: boolean };

const PASSWORD_RULE = {
  validate: (v: string) =>
    (v.length >= 10 && /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v)) || "At least 10 characters with upper and lower case letters and a number",
};

/** A strong random password the admin can hand over (the user should change it after signing in). */
function generatePassword() {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "!@#$%*-_"];
  const all = sets.join("");
  const bytes = crypto.getRandomValues(new Uint32Array(16));
  const chars = Array.from(bytes, (b, i) => (i < sets.length ? sets[i] : all)[b % (i < sets.length ? sets[i].length : all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

function PasswordInput({ register, error, setValue }: { register: ReturnType<typeof useForm<UserForm>>["register"]; error?: string; setValue: (v: string) => void }) {
  return (
    <Field label="Password" required error={error} hint="Share it privately; they can change it under Account.">
      <div className="flex gap-2">
        <Input type="text" autoComplete="new-password" {...register("password", PASSWORD_RULE)} className="font-mono" invalid={!!error} />
        <Btn onClick={() => setValue(generatePassword())}>
          <RefreshCw className="size-4" /> Generate
        </Btn>
      </div>
    </Field>
  );
}

function UserSheet({ user, open, onOpenChange }: { user: User | null; open: boolean; onOpenChange: (v: boolean) => void }) {
  const me = useUser();
  const qc = useQueryClient();
  const { register, handleSubmit, setValue, control, setError, formState } = useForm<UserForm>({
    values: user
      ? { name: user.name, email: user.email, phone: user.phone ?? "", role: user.role, password: "", is_active: user.is_active }
      : { name: "", email: "", phone: "", role: "staff", password: "", is_active: true },
  });
  const save = useMutation({
    mutationFn: (v: UserForm) =>
      user
        ? api<User>(`users/${user.id}`, { method: "PATCH", json: { name: v.name, phone: v.phone || null, role: v.role, is_active: v.is_active } })
        : api<User>("users", { method: "POST", json: { name: v.name, email: v.email, phone: v.phone || null, role: v.role, password: v.password } }),
    onSuccess: (u) => {
      qc.invalidateQueries({ queryKey: ["users"] });
      toast.success(user ? "Saved" : `${u.name} can now sign in`);
      onOpenChange(false);
    },
    onError: (err) => showError(err, setError),
  });
  const isActive = useWatch({ control, name: "is_active" });
  const self = user?.id === me.id;
  const e = formState.errors;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={user ? `Edit ${user.name}` : "Add team member"}
      description={user ? user.email : "They sign in at /admin with this email and password."}
      footer={
        <>
          <Btn variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Btn>
          <Btn variant="primary" type="submit" form="user-form" loading={save.isPending}>
            {user ? "Save" : "Add member"}
          </Btn>
        </>
      }
    >
      <form id="user-form" noValidate onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-4">
        <Field label="Name" required error={e.name?.message}>
          <Input {...register("name", { required: "Required", minLength: { value: 2, message: "Too short" } })} />
        </Field>
        {!user && (
          <Field label="Email" required error={e.email?.message}>
            <Input type="email" autoComplete="off" {...register("email", { required: "Required" })} />
          </Field>
        )}
        <Field label="Phone" error={e.phone?.message}>
          <Input {...register("phone")} />
        </Field>
        <Field label="Role" hint={self ? "You can't change your own role." : "Staff handle enquiries, bookings and content. Admins also manage settings, the team and deletions."}>
          <Select
            {...register("role")}
            disabled={self}
            options={[
              { value: "staff", label: "Staff" },
              { value: "admin", label: "Admin" },
            ]}
          />
        </Field>
        {!user && <PasswordInput register={register} error={e.password?.message} setValue={(v) => setValue("password", v, { shouldValidate: true })} />}
        {user && !self && (
          <Toggle checked={isActive} onChange={(v) => setValue("is_active", v, { shouldDirty: true })} label="Can sign in" hint="Turning this off signs them out everywhere." />
        )}
      </form>
    </Sheet>
  );
}

function ResetPassword({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const { register, handleSubmit, setValue, setError, reset, formState } = useForm<UserForm>({ defaultValues: { password: "" } });
  const save = useMutation({
    mutationFn: (v: UserForm) => api(`users/${user.id}/reset-password`, { method: "POST", json: { password: v.password } }),
    onSuccess: () => {
      toast.success(`Password reset. ${user.name} has been signed out everywhere.`);
      setOpen(false);
      reset();
    },
    onError: (err) => showError(err, setError),
  });
  return (
    <>
      <IconBtn label="Reset password" onClick={() => setOpen(true)}>
        <KeyRound className="size-4" />
      </IconBtn>
      <Modal
        open={open}
        onOpenChange={setOpen}
        size="sm"
        title={`Reset ${user.name}'s password`}
        description="They'll be signed out on every device."
        footer={
          <>
            <Btn variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Btn>
            <Btn variant="danger" type="submit" form={`reset-${user.id}`} loading={save.isPending}>
              Reset password
            </Btn>
          </>
        }
      >
        <form id={`reset-${user.id}`} noValidate onSubmit={handleSubmit((v) => save.mutate(v))}>
          <PasswordInput register={register} error={formState.errors.password?.message} setValue={(v) => setValue("password", v, { shouldValidate: true })} />
        </form>
      </Modal>
    </>
  );
}

export default function UsersPage() {
  const me = useUser();
  const team = useTeam();
  const [sheet, setSheet] = useState<{ open: boolean; user: User | null }>({ open: false, user: null });

  if (!me.isAdmin) return <Empty title="Only admins can manage the team" />;

  return (
    <>
      <PageHeader
        title="Team"
        description="People who can sign in to this admin panel."
        actions={
          <Btn variant="primary" onClick={() => setSheet({ open: true, user: null })}>
            <Plus className="size-4" /> Add member
          </Btn>
        }
      />
      {team.isError ? (
        <ErrorState error={team.error} onRetry={() => team.refetch()} />
      ) : !team.data ? (
        <TableSkeleton rows={3} />
      ) : (
        <Table>
          <thead>
            <tr>
              <th className={th}>Name</th>
              <th className={th}>Role</th>
              <th className={th}>Status</th>
              <th className={th}>Last sign-in</th>
              <th className={th}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {team.data.map((u) => (
              <tr key={u.id} className={cn(tr, "cursor-pointer", !u.is_active && "opacity-60")} onClick={() => setSheet({ open: true, user: u })}>
                <td className={td}>
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-full bg-navy-900 text-sm font-bold text-white">{u.name.slice(0, 1).toUpperCase()}</span>
                    <div>
                      <p className="font-semibold text-ink-900">
                        {u.name} {u.id === me.id && <span className="font-normal text-ink-500">(you)</span>}
                      </p>
                      <p className="text-xs text-ink-500">{u.email}</p>
                    </div>
                  </div>
                </td>
                <td className={td}>{u.role === "admin" ? <Badge tone="violet">Admin</Badge> : <Badge tone="blue">Staff</Badge>}</td>
                <td className={td}>{u.is_active ? <Badge tone="green">Active</Badge> : <Badge>Disabled</Badge>}</td>
                <td className={cn(td, "text-ink-700")}>{u.last_login_at ? timeAgo(u.last_login_at) : "Never"}</td>
                <td className={cn(td, "text-right")} onClick={(e) => e.stopPropagation()}>
                  {u.id !== me.id && <ResetPassword user={u} />}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <UserSheet user={sheet.user} open={sheet.open} onOpenChange={(open) => setSheet((s) => ({ ...s, open }))} />
    </>
  );
}
