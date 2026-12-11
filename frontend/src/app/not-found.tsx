import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <section className="relative isolate flex min-h-[80vh] items-center bg-navy-950 pt-28 text-white">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_30%_30%,rgb(242_140_40/0.25),transparent_50%)]" />
      <div className="container-x text-center">
        <p className="font-script text-6xl text-saffron-400">Oops…</p>
        <h1 className="mt-4 text-[clamp(2.4rem,1.6rem+3vw,4rem)] font-semibold">This trail leads nowhere</h1>
        <p className="mx-auto mt-4 max-w-md text-lg text-white/70">The page you&apos;re looking for has moved or doesn&apos;t exist. Let&apos;s get you back on the road.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className={buttonClass("primary", "lg")}>Back to home</Link>
          <Link href="/tours" className={buttonClass("white", "lg")}>Browse tours</Link>
        </div>
      </div>
    </section>
  );
}
