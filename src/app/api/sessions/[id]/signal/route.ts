import { NextResponse } from "next/server";
import { requireAuth } from "@/server/auth";
import * as data from "@/server/data";
import { backendKind } from "@/server/store";
import type { SignalMessage } from "@/lib/webrtc";

/**
 * Loopback signalling for the demo backend.
 *
 * The Supabase backend uses Realtime broadcast instead (0003_realtime.sql),
 * so this endpoint refuses to act as a signalling relay there.
 */

type Mailbox = {
  messages: SignalMessage[];
  cursor: number;
};

const key = Symbol.for("assistlink.signal.mailboxes");
function mailboxes(): Map<string, Mailbox> {
  const g = globalThis as unknown as Record<symbol, Map<string, Mailbox>>;
  if (!g[key]) g[key] = new Map();
  return g[key];
}

const MAX_MESSAGES = 200;
const ALLOWED: SignalMessage["kind"][] = ["offer", "answer", "ice", "bye", "reaction", "meta"];

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  if (backendKind() === "supabase") {
    return NextResponse.json({ error: "use realtime" }, { status: 400 });
  }
  const session = await data.getSession(auth, id);
  if (!session) return NextResponse.json({ error: "not found" }, { status: 404 });

  const url = new URL(request.url);
  const cursor = Number(url.searchParams.get("cursor") ?? "0");
  const box = mailboxes().get(id) ?? { messages: [], cursor: 0 };
  mailboxes().set(id, box);

  const messages = box.messages.filter((_, index) => index >= cursor);
  return NextResponse.json(
    { messages, cursor: box.messages.length },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  if (backendKind() === "supabase") {
    return NextResponse.json({ error: "use realtime" }, { status: 400 });
  }
  const session = await data.getSession(auth, id);
  if (!session) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (session.status === "ended" || session.status === "expired") {
    return NextResponse.json({ error: "session closed" }, { status: 409 });
  }

  let body: SignalMessage;
  try {
    body = (await request.json()) as SignalMessage;
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  if (!body || !ALLOWED.includes(body.kind)) {
    return NextResponse.json({ error: "bad signal" }, { status: 400 });
  }
  // Never trust a client-supplied sender identity.
  const message: SignalMessage = {
    kind: body.kind,
    from: auth.user.id,
    payload: body.payload ?? null,
    at: Date.now(),
  };

  const box = mailboxes().get(id) ?? { messages: [], cursor: 0 };
  box.messages.push(message);
  if (box.messages.length > MAX_MESSAGES) box.messages.splice(0, box.messages.length - MAX_MESSAGES);
  mailboxes().set(id, box);

  return NextResponse.json({ ok: true });
}
