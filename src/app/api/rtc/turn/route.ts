import { NextResponse } from "next/server";
import { createHmac } from "node:crypto";
import { requireAuth } from "@/server/auth";

/**
 * Returns short-lived ICE server credentials.
 *
 * For TURN we use the time-limited REST API credential scheme (coturn /
 * Metered): `username` = expiry timestamp and `credential` = base64
 * HMAC-SHA1(secret, username). Secrets never reach the browser.
 *
 * Configure:
 *   TURN_URLS      comma-separated, e.g. turn:turn.example.com:3478?transport=udp
 *   TURN_SECRET    shared secret also configured on the TURN server
 *   TURN_USERNAME  optional static fallback (long-term credential mode)
 *   TURN_CREDENTIAL
 */
export async function GET() {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const iceServers: RTCIceServer[] = [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  ];

  const urls = (process.env.TURN_URLS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (urls.length > 0) {
    if (process.env.TURN_SECRET) {
      const ttl = 300;
      const username = `${Math.floor(Date.now() / 1000) + ttl}`;
      const credential = createHmac("sha1", process.env.TURN_SECRET)
        .update(username)
        .digest("base64");
      iceServers.push({ urls, username, credential });
    } else if (process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
      iceServers.push({
        urls,
        username: process.env.TURN_USERNAME,
        credential: process.env.TURN_CREDENTIAL,
      });
    }
  }

  return NextResponse.json(
    { iceServers, hasTurn: iceServers.length > 1 },
    { headers: { "cache-control": "no-store" } },
  );
}
