"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { api, qs } from "@/lib/admin/client";
import { fromLocalInput, showError, toLocalInput } from "@/lib/admin/format";
import { useUrlFilters } from "@/lib/admin/hooks";
import type { Page } from "@/lib/admin/types";
import { cn } from "@/lib/utils";
import { FormField, type FieldDef } from "./fields";
import type { ResourceDef } from "./resources";
import { useUser } from "./session";
import { Btn, ConfirmButton, Empty, ErrorState, PageHeader, Pagination, SearchInput, Sheet, Table, TableSkeleton, td, th, tr } from "./ui";

type Row = Record<string, unknown> & { id: string };
type Values = Record<string, unknown>;

function allFields(def: ResourceDef): FieldDef[] {
  return def.groups.flatMap((g) => g.fields);
}

/** Row from the API → form values. */
function toValues(def: ResourceDef, row: Row | null): Values {
  const v: Values = { ...def.defaults };
  if (row) for (const f of allFields(def)) if (f.name in row) v[f.name] = row[f.name] ?? def.defaults[f.name] ?? "";
  for (const k of def.datetimes ?? []) v[k] = toLocalInput((v[k] as string) || null);
  for (const f of allFields(def)) if (v[f.name] === null && (f.type === "text" || f.type === "textarea")) v[f.name] = "";
  return v;
}

/** Form values → API payload. */
function toPayload(def: ResourceDef, values: Values): Values {
  const out: Values = {};
  for (const f of allFields(def)) {
    let v = values[f.name];
    if (typeof v === "string") v = v.trim();
    if ((def.datetimes ?? []).includes(f.name)) v = fromLocalInput(String(v ?? ""));
    else if ((f.nullable || f.type === "slug" || f.type === "package") && (v === "" || v === undefined)) v = null;
    out[f.name] = v;
  }
  return out;
}

function Editor({ def, row, onDone, onSaving }: { def: ResourceDef; row: Row | null; onDone: () => void; onSaving: (v: boolean) => void }) {
  const qc = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, control, handleSubmit, setError, formState } = useForm<Values>({ defaultValues: toValues(def, row) });

  const save = useMutation({
    mutationFn: (values: Values) =>
      row
        ? api<Row>(`${def.key}/${row.id}`, { method: "PATCH", json: toPayload(def, values) })
        : api<Row>(def.key, { method: "POST", json: toPayload(def, values) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["resource", def.key] });
      qc.invalidateQueries({ queryKey: ["options", def.key] });
      toast.success(row ? `${def.rowTitle(row) || "Changes"} saved` : `New ${def.singular} added`);
      onDone();
    },
    onError: (err) => setFormError(showError(err, setError)),
  });
  useEffect(() => onSaving(save.isPending), [save.isPending, onSaving]);

  return (
    <form
      id={`${def.key}-form`}
      noValidate
      onSubmit={(e) => {
        e.stopPropagation();
        void handleSubmit((v) => save.mutate(v))(e);
      }}
      className="space-y-7"
    >
      {formError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{formError}</p>}
      {def.groups.map((g, i) => (
        <fieldset key={i} className="space-y-4">
          {g.title && <legend className="mb-3 w-full border-b border-ink-900/8 pb-2 text-xs font-bold uppercase tracking-[0.12em] text-ink-500">{g.title}</legend>}
          <div className="grid gap-4 sm:grid-cols-2">
            {g.fields.map((f) => (
              <FormField key={f.name} def={f} control={control} register={register} errors={formState.errors} />
            ))}
          </div>
        </fieldset>
      ))}
      <input type="submit" hidden />
    </form>
  );
}

export function ResourcePage({ def }: { def: ResourceDef }) {
  const qc = useQueryClient();
  const user = useUser();
  const { values: f, page, set } = useUrlFilters(["q"] as const);
  const [sheet, setSheet] = useState<{ open: boolean; row: Row | null; key: number }>({ open: false, row: null, key: 0 });
  const [saving, setSaving] = useState(false);
  const list = useQuery({
    queryKey: ["resource", def.key, f.q, page],
    queryFn: () => api<Page<Row>>(`${def.key}${qs({ q: f.q, page, page_size: 25 })}`),
    placeholderData: keepPreviousData,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`${def.key}/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["resource", def.key] });
      qc.invalidateQueries({ queryKey: ["options", def.key] });
      toast.success("Deleted");
      setSheet((s) => ({ ...s, open: false }));
    },
    onError: (err) => showError(err),
  });

  const open = (row: Row | null) => setSheet((s) => ({ open: true, row, key: s.key + 1 }));
  const publicPath = sheet.row && def.publicPath?.(sheet.row);

  return (
    <>
      <PageHeader
        title={def.title}
        description={def.description}
        actions={
          <Btn variant="primary" onClick={() => open(null)}>
            <Plus className="size-4" /> New {def.singular}
          </Btn>
        }
      />
      <SearchInput value={f.q} onChange={(q) => set({ q })} placeholder={def.searchPlaceholder} className="mb-4 max-w-md" />

      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data ? (
        <TableSkeleton />
      ) : list.data.items.length === 0 ? (
        <Empty
          title={f.q ? "Nothing matches your search" : `No ${def.title.toLowerCase()} yet`}
          action={
            !f.q && (
              <Btn variant="primary" size="sm" onClick={() => open(null)}>
                <Plus className="size-4" /> New {def.singular}
              </Btn>
            )
          }
        />
      ) : (
        <>
          <Table className={cn(list.isPlaceholderData && "opacity-60")}>
            <thead>
              <tr>
                {def.columns.map((c) => (
                  <th key={c.header} className={th}>
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((row) => (
                <tr key={row.id} className={cn(tr, "cursor-pointer")} onClick={() => open(row)}>
                  {def.columns.map((c) => (
                    <td key={c.header} className={cn(td, c.className)}>
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} pages={list.data.pages} total={list.data.total} onPage={(p) => set({ page: p })} />
        </>
      )}

      <Sheet
        open={sheet.open}
        onOpenChange={(o) => setSheet((s) => ({ ...s, open: o }))}
        wide={def.wide}
        title={sheet.row ? `Edit ${def.rowTitle(sheet.row) || def.singular}` : `New ${def.singular}`}
        description={
          publicPath ? (
            <a href={publicPath} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-saffron-600">
              View on website <ExternalLink className="size-3" />
            </a>
          ) : undefined
        }
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <div>
              {sheet.row && user.isAdmin && (
                <ConfirmButton
                  title={`Delete ${def.rowTitle(sheet.row) || `this ${def.singular}`}?`}
                  description="It's removed from the website straight away."
                  onConfirm={() => remove.mutateAsync(sheet.row!.id).then(() => undefined, () => undefined)}
                  trigger={(o) => (
                    <Btn variant="ghost" className="text-red-700 hover:bg-red-50" onClick={o}>
                      <Trash2 className="size-4" /> Delete
                    </Btn>
                  )}
                />
              )}
            </div>
            <div className="flex gap-2">
              <Btn variant="ghost" onClick={() => setSheet((s) => ({ ...s, open: false }))}>
                Cancel
              </Btn>
              <Btn variant="primary" type="submit" form={`${def.key}-form`} loading={saving}>
                {sheet.row ? "Save changes" : `Add ${def.singular}`}
              </Btn>
            </div>
          </div>
        }
      >
        {sheet.open && <Editor key={sheet.key} def={def} row={sheet.row} onSaving={setSaving} onDone={() => setSheet((s) => ({ ...s, open: false }))} />}
      </Sheet>
    </>
  );
}
