import { redirect } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, KeyRound, ShieldCheck, Users } from "lucide-react";
import { requireAuth } from "@/server/auth";
import { Topbar } from "@/components/app-shell/topbar";
import { Card, CardHeader } from "@/components/ui/card";
import { JoinForm } from "@/components/session/join-form";

export const metadata = { title: "Join a session" };

export default function JoinPage() {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <JoinContent />
    </Suspense>
  );
}

async function JoinContent() {
  const auth = await requireAuth();
  if (!auth) redirect("/login");
  return (
    <>
      <Topbar title="Join a session" subtitle="Enter the code someone shared with you" user={auth.user} />
      <main className="mx-auto grid w-full max-w-4xl flex-1 gap-6 px-4 py-8 sm:px-6">
        <Link
          href="/sessions"
          className="inline-flex items-center gap-1.5 text-[12px] text-slate-500 hover:text-slate-300"
        >
          <ArrowLeft className="size-3.5" /> Back to sessions
        </Link>
        <Card>
          <CardHeader
            eyebrow="Two-participant room"
            title="Enter your session code"
            description="Codes are 8 characters, look like ABCD-2345, and expire automatically."
          />
          <JoinForm />
        </Card>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: KeyRound, title: "The code is the room", body: "Joining never grants screen or input access by itself." },
            { icon: ShieldCheck, title: "The owner approves", body: "Capabilities are granted on the device whose data is shared." },
            { icon: Users, title: "Named identities", body: "Both participants see each other before anything starts." },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-xl border border-white/[0.07] bg-ink-900/50 p-4">
              <Icon className="size-4 text-brand-300" />
              <p className="mt-2 text-[12px] font-medium text-slate-200">{title}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{body}</p>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
