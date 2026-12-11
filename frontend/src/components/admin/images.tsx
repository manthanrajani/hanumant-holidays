"use client";

/* eslint-disable @next/next/no-img-element -- admin thumbnails come from any host (Unsplash, /media, Cloudinary) and are not worth optimising */

import { ArrowDown, ArrowUp, ImagePlus, LoaderCircle, Trash2, Upload } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { uploadImage } from "@/lib/admin/client";
import { showError } from "@/lib/admin/format";
import type { ImageIn } from "@/lib/admin/types";
import { cn } from "@/lib/utils";
import { IconBtn, Input } from "./ui";

const ACCEPT = "image/jpeg,image/png,image/webp";
const MAX_BYTES = 10 * 1024 * 1024;

function validFile(f: File) {
  if (!ACCEPT.split(",").includes(f.type)) {
    toast.error(`${f.name}: use a JPG, PNG or WebP image`);
    return false;
  }
  if (f.size > MAX_BYTES) {
    toast.error(`${f.name} is larger than 10 MB`);
    return false;
  }
  return true;
}

function useDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  return {
    over,
    handlers: {
      onDragOver: (e: DragEvent) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      },
      onDragLeave: () => setOver(false),
      onDrop: (e: DragEvent) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setOver(false);
        onFiles(Array.from(e.dataTransfer.files));
      },
    },
  };
}

/** One image: upload (or drop) a file, or paste a URL. */
export function ImageField({ value, onChange, invalid }: { value: string; onChange: (url: string) => void; invalid?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const upload = async (files: File[]) => {
    const file = files[0];
    if (!file || !validFile(file)) return;
    setBusy(true);
    try {
      onChange((await uploadImage(file)).url);
      toast.success("Image uploaded");
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };
  const drop = useDrop(upload);

  return (
    <div className="flex gap-3" {...drop.handlers}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={cn(
          "relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed bg-sand-50 text-ink-500 transition hover:border-saffron-500 hover:text-saffron-600",
          drop.over ? "border-saffron-500 bg-saffron-50" : "border-ink-900/20",
          invalid && "border-red-500",
        )}
        aria-label={value ? "Replace image" : "Upload image"}
      >
        {value ? <img src={value} alt="" className="size-full object-cover" /> : <ImagePlus className="size-5" />}
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/70">
            <LoaderCircle className="size-5 animate-spin text-saffron-500" />
          </span>
        )}
      </button>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://… or upload" invalid={invalid} />
        <p className="text-xs text-ink-500">Click the box or drop a JPG, PNG or WebP (max 10 MB). Uploads are converted to WebP.</p>
      </div>
      <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => (upload(Array.from(e.target.files ?? [])), (e.target.value = ""))} />
    </div>
  );
}

/** Package gallery: upload several at once, add by URL, edit alt text, reorder; the first image is the cover. */
export function GalleryEditor({ value, onChange }: { value: ImageIn[]; onChange: (v: ImageIn[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [url, setUrl] = useState("");

  const upload = async (files: File[]) => {
    const ok = files.filter(validFile);
    if (!ok.length) return;
    setUploading((n) => n + ok.length);
    const added: ImageIn[] = [];
    for (const file of ok) {
      try {
        const res = await uploadImage(file);
        added.push({
          url: res.url,
          alt: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
          width: res.width,
          height: res.height,
          blur_data_url: res.blur_data_url,
        });
      } catch (err) {
        showError(err);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (added.length) {
      onChange([...value, ...added]);
      toast.success(`${added.length} image${added.length > 1 ? "s" : ""} added`);
    }
  };
  const drop = useDrop(upload);

  const move = (i: number, d: -1 | 1) => {
    const next = value.slice();
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  const patch = (i: number, p: Partial<ImageIn>) => onChange(value.map((img, j) => (j === i ? { ...img, ...p } : img)));

  return (
    <div className="space-y-3">
      {value.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {value.map((img, i) => (
            <li key={`${img.url}-${i}`} className="overflow-hidden rounded-lg border border-ink-900/10 bg-white">
              <div className="relative aspect-[16/10] bg-sand-100">
                <img src={img.url} alt={img.alt} className="size-full object-cover" />
                {i === 0 && <span className="absolute left-2 top-2 rounded-md bg-navy-900/85 px-2 py-0.5 text-[0.7rem] font-semibold text-white">Cover</span>}
                <div className="absolute right-1.5 top-1.5 flex gap-1 rounded-lg bg-white/90 p-0.5 shadow-sm">
                  <IconBtn label="Move earlier" disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp className="size-3.5" />
                  </IconBtn>
                  <IconBtn label="Move later" disabled={i === value.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown className="size-3.5" />
                  </IconBtn>
                  <IconBtn label="Remove image" className="hover:text-red-600" onClick={() => onChange(value.filter((_, j) => j !== i))}>
                    <Trash2 className="size-3.5" />
                  </IconBtn>
                </div>
              </div>
              <input
                value={img.alt}
                onChange={(e) => patch(i, { alt: e.target.value })}
                placeholder="Alt text (describe the photo)"
                className="w-full border-t border-ink-900/8 px-3 py-2 text-xs outline-none focus:bg-saffron-50/50"
              />
            </li>
          ))}
        </ul>
      )}

      <div
        {...drop.handlers}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center transition",
          drop.over ? "border-saffron-500 bg-saffron-50" : "border-ink-900/20 bg-sand-50/60",
        )}
      >
        <button type="button" onClick={() => input.current?.click()} className="inline-flex items-center gap-2 text-sm font-semibold text-navy-900 hover:text-saffron-600">
          {uploading ? <LoaderCircle className="size-4 animate-spin" /> : <Upload className="size-4" />}
          {uploading ? `Uploading ${uploading}…` : "Upload images"}
        </button>
        <p className="text-xs text-ink-500">or drop files here. The first image is the cover. Use landscape photos, at least 1600 px wide.</p>
        <div className="mt-1 flex w-full max-w-md gap-2">
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="…or paste an image URL" className="h-9" />
          <button
            type="button"
            className="shrink-0 rounded-lg border border-ink-900/15 bg-white px-3 text-sm font-semibold hover:bg-sand-50 disabled:opacity-50"
            disabled={!/^https?:\/\//.test(url)}
            onClick={() => {
              onChange([...value, { url: url.trim(), alt: "" }]);
              setUrl("");
            }}
          >
            Add
          </button>
        </div>
      </div>
      <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => (upload(Array.from(e.target.files ?? [])), (e.target.value = ""))} />
    </div>
  );
}
