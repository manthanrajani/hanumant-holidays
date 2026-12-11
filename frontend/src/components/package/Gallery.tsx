"use client";

import * as Dialog from "@radix-ui/react-dialog";
import useEmblaCarousel from "embla-carousel-react";
import { ArrowLeft, ArrowRight, Images, X } from "lucide-react";
import Image from "next/image";
import { ViewTransition, useCallback, useEffect, useState } from "react";
import { cn, unsplash } from "@/lib/utils";

function Lightbox({ images, title, start, onClose }: { images: string[]; title: string; start: number; onClose: () => void }) {
  const [ref, api] = useEmblaCarousel({ loop: true, startIndex: start });
  const [idx, setIdx] = useState(start);
  const onSelect = useCallback(() => api && setIdx(api.selectedScrollSnap()), [api]);
  useEffect(() => {
    if (!api) return;
    api.on("select", onSelect);
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") api.scrollNext();
      if (e.key === "ArrowLeft") api.scrollPrev();
    };
    window.addEventListener("keydown", key);
    return () => {
      api.off("select", onSelect);
      window.removeEventListener("keydown", key);
    };
  }, [api, onSelect]);

  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Content className="fixed inset-0 z-[95] flex flex-col bg-navy-950/97 outline-none backdrop-blur data-[state=open]:animate-[lbIn_.3s_ease-out]">
          <div className="flex items-center justify-between px-5 py-4 text-white">
            <Dialog.Title className="font-display text-lg">{title}</Dialog.Title>
            <Dialog.Description className="text-sm text-white/60">
              {idx + 1} / {images.length}
            </Dialog.Description>
            <Dialog.Close className="grid size-11 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Close gallery">
              <X className="size-5" />
            </Dialog.Close>
          </div>
          <div ref={ref} className="relative flex-1 overflow-hidden">
            <div className="flex h-full">
              {images.map((src, i) => (
                <div key={src + i} className="relative h-full min-w-0 shrink-0 grow-0 basis-full">
                  <Image src={unsplash(src, 2000, 85)} alt={`${title} photo ${i + 1}`} fill sizes="100vw" className="object-contain" />
                </div>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-center gap-4 py-5">
            <button type="button" onClick={() => api?.scrollPrev()} className="grid size-12 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Previous photo">
              <ArrowLeft className="size-5" />
            </button>
            <div className="flex gap-2">
              {images.map((src, i) => (
                <button
                  key={src + i}
                  type="button"
                  onClick={() => api?.scrollTo(i)}
                  aria-label={`Photo ${i + 1}`}
                  className={cn("relative size-14 overflow-hidden rounded-lg ring-2 transition", i === idx ? "ring-saffron-400" : "opacity-50 ring-transparent")}
                >
                  <Image src={unsplash(src, 120, 60)} alt="" fill sizes="56px" className="object-cover" />
                </button>
              ))}
            </div>
            <button type="button" onClick={() => api?.scrollNext()} className="grid size-12 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Next photo">
              <ArrowRight className="size-5" />
            </button>
          </div>
          <style>{`@keyframes lbIn{from{opacity:0}to{opacity:1}}`}</style>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Gallery({ images, title, slug }: { images: string[]; title: string; slug: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const [main, ...rest] = images;
  const thumbs = rest.slice(0, 4);

  return (
    <>
      <div className="grid h-[52vh] min-h-80 grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-[1.75rem] md:h-[520px] md:gap-3">
        <button type="button" onClick={() => setOpen(0)} className="group relative col-span-4 row-span-2 overflow-hidden md:col-span-2" aria-label="Open gallery">
          <ViewTransition name={`pkg-${slug}`} share="morph" default="none">
            <div className="absolute inset-0">
              <Image src={unsplash(main, 1400, 80)} alt={title} fill preload fetchPriority="high" sizes="(min-width: 768px) 50vw, 100vw" className="object-cover transition-transform duration-[1.2s] group-hover:scale-105" />
            </div>
          </ViewTransition>
        </button>
        {thumbs.map((src, i) => (
          <button
            key={src + i}
            type="button"
            onClick={() => setOpen(i + 1)}
            className={cn("group relative hidden overflow-hidden md:block", thumbs.length < 4 && i === thumbs.length - 1 && "md:col-span-2")}
            aria-label={`Open photo ${i + 2}`}
          >
            <Image src={unsplash(src, 700)} alt="" fill sizes="25vw" className="object-cover transition-transform duration-[1.2s] group-hover:scale-110" />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setOpen(0)}
        className="absolute bottom-5 right-5 inline-flex items-center gap-2 rounded-full bg-white/95 px-4 py-2.5 text-sm font-semibold text-navy-900 shadow-lift backdrop-blur transition hover:bg-white"
      >
        <Images className="size-4" /> View all {images.length} photos
      </button>
      {open !== null && <Lightbox images={images} title={title} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}
