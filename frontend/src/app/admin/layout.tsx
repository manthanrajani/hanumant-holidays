import type { Metadata } from "next";
import { AdminProviders } from "@/components/admin/session";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Hanumant Admin" },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <AdminProviders>{children}</AdminProviders>;
}
