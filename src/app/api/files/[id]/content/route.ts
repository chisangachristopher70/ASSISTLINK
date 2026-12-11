import { NextResponse } from "next/server";
import { requireAuth } from "@/server/auth";
import * as data from "@/server/data";

/**
 * Demo-backend file stream. Enforces the approval gate before releasing bytes
 * and refuses to render anything inline that could execute in the origin.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const file = await data.getAcceptedFileContent(auth, id);
    if (!file.content) return NextResponse.json({ error: "no content" }, { status: 404 });
    const buffer = Buffer.from(file.content, "base64");
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "content-type": file.mime || "application/octet-stream",
        "content-length": String(buffer.length),
        "content-disposition": `attachment; filename="${encodeURIComponent(file.name)}"`,
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; sandbox",
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "failed" },
      { status: 403 },
    );
  }
}
