export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/approvals — inline Approval Card decisions (spec §2).
 * Decisions: deny | allow_once | always_allow — stored in local SQLite
 * (approval_policies) with per-action persistence rules.
 */
import { NextResponse } from "next/server";
import { loadState, saveState, updateState } from "@/lib/store";
import { executeComposioAction } from "@/lib/composio";
import { runLocalShell, writeWorkspaceFileScoped } from "@/core/tools/shell";
import { setPolicy } from "@/core/tools/approvals";
import { sendAgentMailMessage } from "@/lib/agentmail";
import { sanitizeErrorMessage, validateEmailAddress } from "@/lib/security";

const VALID_DECISIONS = new Set(["deny", "allow_once", "always_allow"]);

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      approvalId: string;
      decision: "deny" | "allow_once" | "always_allow";
    };

    if (!body.approvalId || !VALID_DECISIONS.has(body.decision)) {
      return NextResponse.json({ error: "Invalid approval request." }, { status: 400 });
    }

    let state = loadState();
    const appr = state.pendingApprovals.find((a) => a.id === body.approvalId);
    if (!appr) {
      return NextResponse.json({ error: "Approval not found" }, { status: 404 });
    }
    if (appr.status !== "pending") {
      return NextResponse.json({ error: `Approval already finalized (${appr.status}).` }, { status: 409 });
    }

    if (body.decision === "deny") {
      appr.status = "denied";
      state.approvalsHistory.unshift({
        id: `ah-${Date.now()}`,
        toolkit: appr.toolkit,
        title: appr.title,
        description: appr.description,
        policy: "Denied",
        timeAgo: "Just now",
        toolName: appr.toolName,
      });
      state.pendingApprovals = state.pendingApprovals.filter((a) => a.id !== body.approvalId);
      saveState(state);
      return NextResponse.json({ ok: true, status: "denied" });
    }

    if (body.decision === "always_allow") {
      // Spec §2: per-action "Always Allow" policy persisted in SQLite.
      setPolicy(appr.toolkit, appr.toolName, "always_allow");
      if (appr.toolkit !== "shell" && !state.settings.composioAlwaysAllow.includes(appr.toolkit)) {
        state.settings.composioAlwaysAllow.push(appr.toolkit);
      }
    }

    // Execute the originally requested action.
    let execResult = "";
    try {
      if (appr.toolkit === "shell" && appr.toolName === "run_local_shell") {
        const command = String(appr.args.command || "").trim();
        if (!command) throw new Error("Empty local shell command.");
        const res = await runLocalShell(command);
        execResult = `Local shell output (exit ${res.exitCode}): ${res.output.slice(0, 600)}`;
      } else if (appr.toolkit === "shell" && appr.toolName === "write_local_file") {
        writeWorkspaceFileScoped(String(appr.args.path || ""), String(appr.args.content || ""));
        execResult = `Wrote ${String(appr.args.path)}`;
      } else if (appr.toolkit === "agentmail" && appr.toolName === "send_agentmail") {
        const to = validateEmailAddress(String(appr.args.to || ""));
        const subject = String(appr.args.subject || `Message`).slice(0, 240);
        const text = String(appr.args.text || "").slice(0, 20_000);
        const sent = await sendAgentMailMessage(state.settings, { to, subject, text });
        state = loadState();
        state.emails.unshift({
          id: sent.messageId || `em-${Date.now()}`,
          from: "companion@agentmail.to",
          to,
          subject,
          snippet: text.slice(0, 120),
          body: text,
          dateLabel: "Just now",
          direction: "outbound",
          verified: true,
        });
        execResult = `Email sent to ${to}`;
      } else {
        const execRes = await executeComposioAction(
          state.settings,
          appr.toolName,
          (appr.args as Record<string, unknown>) || {}
        );
        execResult = execRes.live ? "Executed live via Composio." : "Executed in local demo mode.";
      }
    } catch (err) {
      execResult = `Execution failed: ${sanitizeErrorMessage(err)}`;
    }

    state = loadState();
    appr.status = body.decision === "always_allow" ? "always_allowed" : "allowed_once";
    appr.result = execResult;
    state.approvalsHistory.unshift({
      id: `ah-${Date.now()}`,
      toolkit: appr.toolkit,
      title: appr.title,
      description: appr.description,
      policy: body.decision === "always_allow" ? "Always allowed" : "Allowed",
      timeAgo: "Just now",
      toolName: appr.toolName,
      result: execResult,
    });
    state.pendingApprovals = state.pendingApprovals.filter((a) => a.id !== body.approvalId);
    saveState(state);

    return NextResponse.json({ ok: true, status: appr.status, result: execResult });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}

export async function GET() {
  const state = loadState();
  return NextResponse.json({
    pending: state.pendingApprovals,
    history: state.approvalsHistory,
  });
}

