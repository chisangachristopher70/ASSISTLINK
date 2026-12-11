"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAuth, sealSessionForDevice } from "@/server/auth";
import * as data from "@/server/data";
import * as memory from "@/server/sessions";
import { backendKind } from "@/server/store";

export type PairingState = {
  error?: string;
  ok?: boolean;
  /** One-time pairing token for the companion app. */
  token?: string;
  expiresAt?: string;
};

const schema = z.object({
  name: z.string().trim().min(1).max(60),
  model: z.string().trim().min(1).max(60),
  androidVersion: z.string().trim().min(1).max(20),
});

/**
 * Creates a device record and issues a scoped token the companion app can use
 * to join sessions. The token is a normal signed session cookie value with a
 * short lifetime — it carries no extra privileges beyond the owner's account.
 */
export async function pairDeviceAction(
  _prev: PairingState,
  formData: FormData,
): Promise<PairingState> {
  const auth = await requireAuth();
  if (!auth) redirect("/login");

  const parsed = schema.safeParse({
    name: formData.get("name"),
    model: formData.get("model"),
    androidVersion: formData.get("androidVersion"),
  });
  if (!parsed.success) return { error: "Fill in a device name, model and Android version." };

  try {
    await data.enrollDevice(auth, parsed.data);
    const token = sealSessionForDevice({
      id: auth.user.id,
      email: auth.user.email,
      name: auth.user.name,
      accessToken: auth.accessToken,
      expiresAt: auth.expiresAt,
      minutes: 60 * 24 * 7,
    });
    revalidatePath("/devices");
    return {
      ok: true,
      token,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not pair the device.",
    };
  }
}

/** Records that the device owner revoked every grant, used by quick actions. */
export async function revokeAllConsentsAction(sessionId: string): Promise<{ ok: boolean }> {
  const auth = await requireAuth();
  if (!auth) return { ok: false };
  if (backendKind() === "supabase") return { ok: false };
  const session = memory.getSessionForUser(sessionId, auth.user.id);
  if (!session) return { ok: false };
  for (const consent of session.consents) {
    if (consent.state === "granted") {
      try {
        memory.setConsent({
          sessionId,
          userId: auth.user.id,
          actorLabel: auth.user.name,
          capability: consent.capability,
          state: "revoked",
        });
      } catch {
        // ignore individual failures; the UI refresh shows the true state
      }
    }
  }
  revalidatePath(`/sessions/${sessionId}`);
  return { ok: true };
}
