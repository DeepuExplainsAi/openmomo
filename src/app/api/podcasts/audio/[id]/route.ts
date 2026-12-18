export const dynamic = 'force-dynamic';
export const revalidate = 0;
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

const PODCASTS_DIR = path.resolve(process.cwd(), "data", "podcasts");

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeId || safeId.length > 80) {
    return NextResponse.json({ error: "Invalid audio ID" }, { status: 400 });
  }
  let filePath = path.resolve(PODCASTS_DIR, `${safeId}.wav`);
  let contentType = "audio/wav";
  if (!fs.existsSync(filePath)) {
    filePath = path.resolve(PODCASTS_DIR, `${safeId}.mp3`);
    contentType = "audio/mpeg";
  }
  if (!filePath.startsWith(PODCASTS_DIR + path.sep)) {
    return NextResponse.json({ error: "Forbidden path" }, { status: 403 });
  }
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Audio file not found" }, { status: 404 });
  }
  const buf = fs.readFileSync(filePath);
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(buf.length),
      "Accept-Ranges": "bytes",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
