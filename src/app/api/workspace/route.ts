export const dynamic = 'force-dynamic';
export const revalidate = 0;
import { NextResponse } from "next/server";
import { readWorkspaceFiles, writeWorkspaceFile } from "@/lib/store";
import { sanitizeErrorMessage } from "@/lib/security";

const MAX_WORKSPACE_BYTES = 256 * 1024;

export async function GET() {
  const workspace = readWorkspaceFiles();
  return NextResponse.json({ workspace });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      kind: "soul" | "memory" | "heartbeat";
      content: string;
    };
    if (!["soul", "memory", "heartbeat"].includes(body.kind)) {
      return NextResponse.json({ error: "Invalid workspace file kind" }, { status: 400 });
    }
    if (typeof body.content !== "string") {
      return NextResponse.json({ error: "Workspace content must be a string." }, { status: 400 });
    }
    if (body.content.length > MAX_WORKSPACE_BYTES) {
      return NextResponse.json(
        { error: `Workspace file exceeds ${MAX_WORKSPACE_BYTES} character limit.` },
        { status: 400 }
      );
    }
    const workspace = writeWorkspaceFile(body.kind, body.content);
    return NextResponse.json({ workspace });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}
