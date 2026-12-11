import { NextResponse } from "next/server";
import { z } from "zod";
import { requireDeviceAuth } from "@/server/auth";
import * as data from "@/server/data";
import { SessionError } from "@/server/sessions";

/**
 * Consent mirror from the companion app.
 *
 * The phone is the *only* client that may pass the Android-specific consent
 * methods. The server still verifies the caller is the device owner for that
 * session (see setConsent), so a stolen token cannot flip consent.
 */

const schema = z.object({
  session_id: z.string().min(1),
  capability: z.enum(["screen_view", "remote_input", "file_transfer"]),
  decision: z.enum(["granted", "denied", "revoked"]),
  method: z
    .enum([
      "android_media_projection",
      "android_accessibility_settings",
      "android_notification_action",
    ])
    .default("android_media_projection"),
});

export async function POST(request: Request) {
  const auth = await requireDeviceAuth(request);
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid consent payload" }, { status: 422 });
  }

  try {
    await data.setConsent(auth, {
      sessionId: parsed.data.session_id,
      capability: parsed.data.capability,
      state: parsed.data.decision,
      method: parsed.data.method,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof SessionError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Consent update failed" }, { status: 500 });
  }
}
