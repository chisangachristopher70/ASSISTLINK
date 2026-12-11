"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAuth } from "@/server/auth";
import * as data from "@/server/data";
import {
  SessionError,
  rateLimit,
} from "@/server/sessions";

export type FormState = {
  error?: string;
  ok?: boolean;
  code?: string;
};

const createSchema = z.object({
  role: z.enum(["device_owner", "support_agent"]),
  ttl: z.coerce.number().int(),
  deviceName: z.string().trim().max(60).optional(),
  capabilities: z.array(z.enum(["screen_view", "remote_input", "file_transfer"])).min(1, "Choose at least one capability."),
});

export async function createSessionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireAuth();
  if (!auth) redirect("/login");

  const parsed = createSchema.safeParse({
    role: formData.get("role"),
    ttl: formData.get("ttl"),
    deviceName: formData.get("deviceName") || undefined,
    capabilities: formData.getAll("capabilities"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const limited = rateLimit(`create:${auth.user.id}`, 12, 300);
  if (!limited.allowed) {
    return { error: `Too many sessions created. Wait ${limited.retryAfterSeconds}s and retry.` };
  }

  try {
    const session = await data.createSession(auth, {
      displayName: auth.user.name,
      role: parsed.data.role,
      ttlMinutes: parsed.data.ttl,
      capabilities: parsed.data.capabilities,
      deviceName: parsed.data.deviceName,
    });
    revalidatePath("/dashboard");
    revalidatePath("/sessions");
    return { ok: true, code: session.code };
  } catch (error) {
    if (error instanceof SessionError) return { error: error.message };
    return { error: "Could not create the session. Please try again." };
  }
}

const joinSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, ""))
    .refine((v) => v.length === 8, "Enter the 8-character session code."),
  role: z.enum(["device_owner", "support_agent"]),
  deviceName: z.string().trim().max(60).optional(),
});

export async function joinSessionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireAuth();
  if (!auth) redirect("/login");

  const parsed = joinSchema.safeParse({
    code: formData.get("code"),
    role: formData.get("role"),
    deviceName: formData.get("deviceName") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid code." };

  try {
    const result = await data.joinSession(auth, {
      code: parsed.data.code,
      role: parsed.data.role,
      displayName: auth.user.name,
      deviceName: parsed.data.deviceName,
    });
    revalidatePath("/dashboard");
    revalidatePath("/sessions");
    redirect(`/sessions/${result.id}`);
  } catch (error) {
    if (error instanceof SessionError) return { error: error.message };
    if (error && typeof error === "object" && "digest" in error && String((error as { digest?: string }).digest).startsWith("NEXT_REDIRECT")) {
      throw error;
    }
    return { error: "Could not join that session." };
  }
}

const decisionSchema = z.object({
  sessionId: z.string().min(1),
  capability: z.enum(["screen_view", "remote_input", "file_transfer"]),
  decision: z.enum(["granted", "denied", "revoked"]),
});

export async function consentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireAuth();
  if (!auth) redirect("/login");
  const parsed = decisionSchema.safeParse({
    sessionId: formData.get("sessionId"),
    capability: formData.get("capability"),
    decision: formData.get("decision"),
  });
  if (!parsed.success) return { error: "Invalid consent request." };

  try {
    await data.setConsent(auth, {
      sessionId: parsed.data.sessionId,
      capability: parsed.data.capability,
      state: parsed.data.decision,
      method: "web_dialog",
    });
    revalidatePath(`/sessions/${parsed.data.sessionId}`);
    revalidatePath("/dashboard");
    revalidatePath("/audit");
    return { ok: true };
  } catch (error) {
    if (error instanceof SessionError) return { error: error.message };
    return { error: "Could not record your decision." };
  }
}

export async function pauseAction(sessionId: string, paused: boolean): Promise<FormState> {
  const auth = await requireAuth();
  if (!auth) redirect("/login");
  try {
    await data.pauseSession(auth, sessionId, paused);
    revalidatePath(`/sessions/${sessionId}`);
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (error) {
    if (error instanceof SessionError) return { error: error.message };
    return { error: "Could not change the session state." };
  }
}

export async function endAction(sessionId: string): Promise<FormState> {
  const auth = await requireAuth();
  if (!auth) redirect("/login");
  try {
    await data.endSession(auth, sessionId, "ended_by_participant");
    revalidatePath(`/sessions/${sessionId}`);
    revalidatePath("/dashboard");
    revalidatePath("/sessions");
    revalidatePath("/audit");
    return { ok: true };
  } catch (error) {
    if (error instanceof SessionError) return { error: error.message };
    return { error: "Could not end the session." };
  }
}

export async function approveFileAction(fileId: string, accept: boolean): Promise<FormState> {
  const auth = await requireAuth();
  if (!auth) redirect("/login");
  try {
    await data.respondToFile(auth, fileId, accept);
    return { ok: true };
  } catch (error) {
    if (error instanceof SessionError) return { error: error.message };
    return { error: "Could not respond to the file." };
  }
}

const enrollSchema = z.object({
  name: z.string().trim().min(1).max(60),
  model: z.string().trim().min(1).max(60),
  androidVersion: z.string().trim().min(1).max(20),
});

export async function enrollDeviceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireAuth();
  if (!auth) redirect("/login");
  const parsed = enrollSchema.safeParse({
    name: formData.get("name"),
    model: formData.get("model"),
    androidVersion: formData.get("androidVersion"),
  });
  if (!parsed.success) return { error: "Fill in a device name, model and Android version." };
  try {
    await data.enrollDevice(auth, parsed.data);
    revalidatePath("/devices");
    return { ok: true };
  } catch (error) {
    if (error instanceof SessionError) return { error: error.message };
    return { error: "Could not add the device." };
  }
}

export async function removeDeviceAction(deviceId: string): Promise<FormState> {
  const auth = await requireAuth();
  if (!auth) redirect("/login");
  try {
    await data.removeDevice(auth, deviceId);
    revalidatePath("/devices");
    return { ok: true };
  } catch (error) {
    if (error instanceof SessionError) return { error: error.message };
    return { error: "Could not remove the device." };
  }
}
