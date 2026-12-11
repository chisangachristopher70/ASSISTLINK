import { NextResponse } from "next/server";
import { requireAuth } from "@/server/auth";
import * as data from "@/server/data";
import { backendKind } from "@/server/store";

/** Approve or reject a file. Only the recipient can flip the status. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { accept?: boolean } | null;
  if (!body || typeof body.accept !== "boolean") {
    return NextResponse.json({ error: "Expected { accept: boolean }." }, { status: 400 });
  }
  try {
    const file = await data.respondToFile(auth, id, body.accept);
    return NextResponse.json({ file });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "failed" },
      { status: 403 },
    );
  }
}

/** Mint a short-lived download target for an approved file. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const target = await data.downloadTarget(auth, id);
    if (backendKind() === "supabase") {
      return NextResponse.json({ url: target, expires_in: 60 });
    }
    return NextResponse.json({ url: target, expires_in: 300 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "failed" },
      { status: 403 },
    );
  }
}
