import { NextResponse } from "next/server";
import { z } from "zod";
import { requireDeviceAuth } from "@/server/auth";
import * as data from "@/server/data";
import { SessionError } from "@/server/sessions";

const schema = z.object({
  session_id: z.string().min(1),
  reason: z.string().trim().max(80).default("ended_by_device_owner"),
});

/** The phone ended the session (owner tapped End, or capture was revoked). */
export async function POST(request: Request) {
  const auth = await requireDeviceAuth(request);
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 422 });
  }

  try {
    await data.endSession(auth, parsed.data.session_id, parsed.data.reason);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof SessionError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "End failed" }, { status: 500 });
  }
}
