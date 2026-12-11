import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAuth } from "@/server/auth";
import * as data from "@/server/data";
import { Topbar } from "@/components/app-shell/topbar";
import { SessionRoom } from "@/components/session/session-room";
import { BackendNotice } from "@/components/session/backend-notice";

export const metadata = { title: "Session" };

export default function SessionPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <SessionContent params={props.params} />
    </Suspense>
  );
}

async function SessionContent({ params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth();
  if (!auth) return null;
  const { id } = await params;
  const [session, { events }] = await Promise.all([
    data.getSession(auth, id),
    data.listEvents(auth),
  ]);
  if (!session) notFound();

  const scopedEvents = events.filter((e) => e.session_id === session.id);

  return (
    <>
      <Topbar
        title={`Session ${session.code}`}
        subtitle="Live support room · consent enforced per capability"
        user={auth.user}
        recent={events}
      />
      <BackendNotice demo={session.demo} />
      <SessionRoom session={session} selfId={auth.user.id} initialEvents={scopedEvents} />
    </>
  );
}
