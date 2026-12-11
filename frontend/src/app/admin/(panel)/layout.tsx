import { Suspense } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

function Loading() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#f6f4f0]">
      <span className="size-7 animate-spin rounded-full border-[3px] border-saffron-500/25 border-t-saffron-500" aria-label="Loading" />
    </div>
  );
}

/** Everything inside reads the signed-in user and the URL in the browser, so the static shell is a spinner. */
export default function PanelLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<Loading />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
