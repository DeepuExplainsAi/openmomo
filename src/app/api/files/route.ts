export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/files — Local workspace file tool (spec §4.3, §5).
 * Workspace layout: Agents/<id>/ + Shared/. Android: strict toggle-gated.
 */
import { NextResponse } from "next/server";
import { listWorkspaceFiles, readWorkspaceFile, writeWorkspaceFileScoped } from "@/core/tools/shell";
import { getPolicy } from "@/core/tools/approvals";
import { loadState, updateState } from "@/lib/store";
import { sanitizeErrorMessage } from "@/lib/security";

export async function GET(req: Request) {
  try {
    const state = loadState();
    if (process.env.OPENMOMO_PLATFORM === "android" && !state.settings.mobileShellEnabled) {
      return NextResponse.json({ error: "Local File & Shell Access is disabled (Settings)." }, { status: 403 });
    }
    const url = new URL(req.url);
    const rel = url.searchParams.get("path") || "";
    return NextResponse.json({ files: listWorkspaceFiles(rel), path: rel });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { action: "read" | "write"; path: string; content?: string };
    const state = loadState();
    if (process.env.OPENMOMO_PLATFORM === "android" && !state.settings.mobileShellEnabled) {
      return NextResponse.json({ error: "Local File & Shell Access is disabled (Settings)." }, { status: 403 });
    }
    if (body.action === "read") {
      return NextResponse.json({ content: readWorkspaceFile(body.path) });
    }
    if (body.action === "write") {
      const policy = getPolicy("shell", "write_local_file");
      if (policy !== "always_allow") {
        const approval = {
          id: `appr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          threadId: "manual-files",
          toolName: "write_local_file",
          toolkit: "shell",
          title: `Write local file: ${String(body.path).slice(0, 60)}`,
          description: String(body.content || "").slice(0, 200),
          args: { path: body.path, content: body.content || "" },
          status: "pending" as const,
          createdAt: "Just now",
        };
        updateState((s) => s.pendingApprovals.unshift(approval));
        return NextResponse.json({ status: "approval_required", approvalId: approval.id });
      }
      writeWorkspaceFileScoped(body.path, String(body.content || ""));
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}
