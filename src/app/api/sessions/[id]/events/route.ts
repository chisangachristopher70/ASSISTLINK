import { NextResponse } from "next/server";
import { requireAuth } from "@/server/auth";
import * as data from "@/server/data";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const session = await data.getSession(auth, id);
  if (!session) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { events } = await data.listEvents(auth);
  // Only events bound to this session. Global (session-less) account events are
  // deliberately excluded — they belong on /audit, not in a session room.
  const scoped = events.filter((event) => event.session_id === id);
  return NextResponse.json(
    { events: scoped },
    { headers: { "cache-control": "no-store" } },
  );
}
