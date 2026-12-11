import { NextResponse } from "next/server";
import { z } from "zod";
import { requireDeviceAuth } from "@/server/auth";
import * as data from "@/server/data";
import { SessionError } from "@/server/sessions";

/**
 * Endpoint used by the Android companion to join a session.
 *
 * The companion authenticates with the *owner's* bearer token (copied during
 * pairing). It may only join as a device_owner — an agent token cannot drive a
 * phone's screen or accessibility service.
 */

const schema = z.object({
  code: z.string().trim().min(8).max(12),
  display_name: z.string().trim().min(1).max(80),
  device_name: z.string().trim().min(1).max(80),
  platform: z.literal("android").default("android"),
  android_version: z.string().trim().max(40),
});

export async function POST(request: Request) {
  const auth = await requireDeviceAuth(request);
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 422 },
    );
  }

  try {
    const result = await data.joinSession(auth, {
      code: parsed.data.code,
      role: "device_owner",
      displayName: parsed.data.display_name,
      deviceName: `${parsed.data.device_name} · ${parsed.data.android_version}`,
      androidVersion: parsed.data.android_version,
      appVersion: "1.0.0",
    });
    return NextResponse.json({
      session_id: result.id,
      code: result.code,
      status: "pending_approval",
    });
  } catch (error) {
    if (error instanceof SessionError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Join failed" }, { status: 500 });
  }
}
