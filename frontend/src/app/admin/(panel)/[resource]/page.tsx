import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resources } from "@/components/admin/resources";
import { ResourceScreen } from "./ResourceScreen";

/** Content types edited with the shared list + drawer screen (destinations, themes, blog, coupons…). */
export function generateStaticParams() {
  return Object.keys(resources).map((resource) => ({ resource }));
}

export async function generateMetadata({ params }: PageProps<"/admin/[resource]">): Promise<Metadata> {
  const { resource } = await params;
  return { title: resources[resource]?.title ?? "Not found" };
}

export default async function ResourceRoute({ params }: PageProps<"/admin/[resource]">) {
  const { resource } = await params;
  if (!(resource in resources)) notFound();
  return <ResourceScreen resource={resource} />;
}
