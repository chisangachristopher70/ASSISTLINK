import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/server/auth";
import { backendKind } from "@/server/store";
import { LoginForm } from "./login-form";
import { safeNext } from "@/lib/redirects";

export const metadata = { title: "Sign in · AssistLink" };

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <div className="relative flex min-h-svh flex-1 items-center justify-center overflow-hidden px-4 py-12">
      <div className="pointer-events-none absolute inset-0 grid-noise opacity-60" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-brand-500/10 blur-[120px]" />
      <Suspense fallback={null}>
        <LoginBoundary searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function LoginBoundary({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getCurrentUser();
  const { next } = await searchParams;
  if (user) redirect(safeNext(next));
  return <LoginForm mode={backendKind()} next={next ?? ""} />;
}
