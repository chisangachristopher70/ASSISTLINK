import { NextResponse } from "next/server";
import { requireAuth } from "@/server/auth";
import * as data from "@/server/data";
import { MAX_FILE_BYTES } from "@/server/security";
import { SessionError } from "@/server/data";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const files = await data.listFiles(auth, id);
    return NextResponse.json({ files }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "failed" },
      { status: error instanceof SessionError ? error.status : 403 },
    );
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;

  const declaredLength = Number(req.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_FILE_BYTES * 1.4) {
    return NextResponse.json({ error: "File exceeds the 25 MB limit." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided." }, { status: 400 });
  }
  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: "File exceeds the 25 MB limit." }, { status: 413 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    const record = await data.uploadFile(auth, {
      sessionId: id,
      name: file.name,
      mime: file.type,
      size: file.size,
      contentBase64: buffer.toString("base64"),
    });
    return NextResponse.json({ file: record }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed.";
    const status = error instanceof SessionError ? error.status : 422;
    return NextResponse.json({ error: message }, { status });
  }
}
