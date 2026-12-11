"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/server/auth";
import * as data from "@/server/data";
import { SessionError } from "@/server/sessions";
import type { CapabilityKey } from "@/lib/domain";

export type RpcResult = { ok: boolean; error?: string };

/** Signed-in heartbeat used by the session room to keep presence fresh. */
export async function heartbeatAction(sessionId: string): Promise<RpcResult> {
  const auth = await requireAuth();
  if (!auth) return { ok: false, error: "unauthenticated" };
  try {
    await data.pingSession(auth, sessionId);
    return { ok: true };
  } catch {
    return { ok: false, error: "heartbeat_failed" };
  }
}

/** Record a security event emitted by the client (share start/stop). */
export async function recordClientEventAction(
  sessionId: string,
  type: "screen.share_started" | "screen.share_stopped" | "control.requested",
  summary: string,
): Promise<RpcResult> {
  const auth = await requireAuth();
  if (!auth) return { ok: false, error: "unauthenticated" };
  const session = await data.getSession(auth, sessionId);
  if (!session) return { ok: false, error: "not_found" };
  try {
    await data.recordClientEvent(auth, sessionId, type, summary.slice(0, 200));
    revalidatePath(`/sessions/${sessionId}`);
    return { ok: true };
  } catch {
    return { ok: false, error: "event_failed" };
  }
}

export async function requestControlAction(sessionId: string): Promise<RpcResult> {
  const auth = await requireAuth();
  if (!auth) return { ok: false, error: "unauthenticated" };
  try {
    await data.requestControl(auth, sessionId, "remote_input" as CapabilityKey);
    revalidatePath(`/sessions/${sessionId}`);
    return { ok: true };
  } catch (error) {
    if (error instanceof SessionError) return { ok: false, error: error.message };
    return { ok: false, error: "failed" };
  }
}
