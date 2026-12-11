import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-navy-950 px-4 py-12">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_20%_20%,rgb(242_140_40/0.22),transparent_45%),radial-gradient(circle_at_85%_80%,rgb(14_124_134/0.25),transparent_45%)]" />
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
