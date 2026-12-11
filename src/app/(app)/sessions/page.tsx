import { Suspense } from "react";
import { KeyRound, Radio } from "lucide-react";
import { requireAuth } from "@/server/auth";
import * as data from "@/server/data";
import { Topbar } from "@/components/app-shell/topbar";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { SessionListItem } from "@/components/session/session-list-item";
import { QuickStart } from "@/components/session/quick-start";
import { Tabs } from "@/components/ui/tabs";

export const metadata = { title: "Sessions" };

export default function SessionsPage() {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <SessionsContent />
    </Suspense>
  );
}

const LIVE = new Set(["waiting", "pending_approval", "active", "paused"]);

async function SessionsContent() {
  const auth = await requireAuth();
  if (!auth) return null;
  const [{ sessions, now }, { events }] = await Promise.all([
    data.listSessions(auth),
    data.listEvents(auth),
  ]);
  const live = sessions.filter((s) => LIVE.has(s.status));
  const closed = sessions.filter((s) => !LIVE.has(s.status));

  return (
    <>
      <Topbar
        title="Sessions"
        subtitle="Temporary codes, consent, and automatic expiry"
        user={auth.user}
        recent={events}
      />
      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_420px]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              eyebrow="Live"
              title={`${live.length} open session${live.length === 1 ? "" : "s"}`}
              description="Only two participants can be in a session at once."
            />
            {live.length === 0 ? (
              <EmptyState
                icon={<Radio className="size-5" />}
                title="No open sessions"
                description="Create one on the right, or join with a code someone shares with you."
              action={
                <LinkButton href="/sessions/join" size="sm">
                  Join with a code
                </LinkButton>
              }
              />
            ) : (
              <div className="divide-y divide-white/[0.04]">
                {live.map((s) => (
                  <SessionListItem key={s.id} session={s} now={now} />
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="History" description="Retained for audit and dispute review" />
            {closed.length === 0 ? (
              <EmptyState
                icon={<KeyRound className="size-5" />}
                title="No past sessions"
                description="Once a session ends or expires, it moves here with its security trail."
              />
            ) : (
              <Tabs
                tabs={[
                  { key: "all", label: `All (${closed.length})` },
                  { key: "ended", label: "Ended" },
                  { key: "expired", label: "Expired" },
                ]}
              >
                <div className="divide-y divide-white/[0.04]">
                  {closed.map((s) => (
                    <SessionListItem key={s.id} session={s} now={now} />
                  ))}
                </div>
              </Tabs>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="New session or join" description="Codes are single-use and time-limited" />
            <div className="p-5">
              <QuickStart />
            </div>
          </Card>
          <Card className="p-5">
            <h4 className="text-[13px] font-semibold text-white">Session ground rules</h4>
            <ul className="mt-3 space-y-2.5 text-[12px] leading-relaxed text-slate-400">
              <li>• A code only creates a meeting room — it never grants screen or input access.</li>
              <li>• The device owner approves each capability from a dedicated consent panel.</li>
              <li>• Closing the tab or clicking Disconnect ends the session for both sides.</li>
              <li>• Expired sessions cannot be revived; generate a new code.</li>
            </ul>
          </Card>
        </div>
      </main>
    </>
  );
}
