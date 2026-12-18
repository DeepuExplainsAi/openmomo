export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/shell — Permission-gated Local Workspace Shell (spec §4.3).
 * Desktop: always available (workspace-scoped). Android: strict toggle-gated
 * ("Enable Local File & Shell Access", OFF by default → 403 when disabled).
 */
import { NextResponse } from "next/server";
import { runLocalShell, isDestructiveCommand, ensureWorkspaceLayout } from "@/core/tools/shell";
import { getPolicy } from "@/core/tools/approvals";
import { loadState, updateState } from "@/lib/store";
import { sanitizeErrorMessage } from "@/lib/security";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { command: string; cwd?: string };
    const command = String(body.command || "").trim();
    if (!command) return NextResponse.json({ error: "Command is required." }, { status: 400 });

    const state = loadState();

    // Android strict gate (spec §4.3): master toggle OFF by default.
    const isAndroidRuntime = process.env.OPENMOMO_PLATFORM === "android";
    if (isAndroidRuntime && !state.settings.mobileShellEnabled) {
      return NextResponse.json(
        { error: "Local File & Shell Access is disabled. Enable it in Settings (OFF by default)." },
        { status: 403 }
      );
    }

    const destructive = isDestructiveCommand(command);
    const policy = getPolicy("shell", "run_local_shell");
    if (destructive && policy !== "always_allow") {
      // Surface an Approval Card instead of executing (spec §4.3).
      const approval = {
        id: `appr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        threadId: "manual-shell",
        toolName: "run_local_shell",
        toolkit: "shell",
        title: "Run destructive local shell command",
        description: `Command: ${command.slice(0, 240)}`,
        args: { command },
        status: "pending" as const,
        createdAt: "Just now",
      };
      updateState((s) => s.pendingApprovals.unshift(approval));
      return NextResponse.json({
        status: "approval_required",
        approvalId: approval.id,
        message: "This command is destructive — approve via the inline Approval Card.",
      });
    }

    const layout = ensureWorkspaceLayout();
    const result = await runLocalShell(command, { cwd: body.cwd });
    return NextResponse.json({
      output: result.output,
      exitCode: result.exitCode,
      durationMs: result.durationMs,
      cwd: result.cwd,
      workspace: layout,
      destructive,
    });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}
