/**
 * Inline Approval Cards policy engine (spec §2).
 * Per-action "Allow Once / Always Allow / Deny" policies stored in local SQLite
 * (approval_policies table). Always-Allow and Deny decisions persist; Allow
 * Once applies only to the single approval instance.
 */
import { getDb } from "@/core/storage/db";
import { updateState, loadState } from "@/core/storage/state-store";
import type { ApprovalHistoryItem } from "@/lib/types";

export type ApprovalDecision = "deny" | "allow_once" | "always_allow";
export type StoredPolicy = "always_allow" | "deny" | null;

export function getPolicy(toolkit: string, toolName: string): StoredPolicy {
  const db = getDb();
  const row = db.get<{ policy: string }>("SELECT policy FROM approval_policies WHERE toolkit = ? AND tool_name = ?", [toolkit, toolName]);
  return (row?.policy as StoredPolicy) ?? null;
}

export function setPolicy(toolkit: string, toolName: string, policy: "always_allow" | "deny"): void {
  const db = getDb();
  db.run(
    "INSERT INTO approval_policies(toolkit, tool_name, policy, updated_at) VALUES(?,?,?,?) ON CONFLICT(toolkit, tool_name) DO UPDATE SET policy=excluded.policy, updated_at=excluded.updated_at",
    [toolkit, toolName, policy, new Date().toISOString()]
  );
}

export function clearPolicy(toolkit: string, toolName: string): void {
  const db = getDb();
  db.run("DELETE FROM approval_policies WHERE toolkit = ? AND tool_name = ?", [toolkit, toolName]);
}

export function listPolicies(): { toolkit: string; toolName: string; policy: string; updatedAt: string }[] {
  const db = getDb();
  return db
    .all<{ toolkit: string; tool_name: string; policy: string; updated_at: string }>("SELECT * FROM approval_policies ORDER BY toolkit, tool_name")
    .map((r) => ({ toolkit: r.toolkit, toolName: r.tool_name, policy: r.policy, updatedAt: r.updated_at }));
}

export interface ResolveResult {
  approvalId: string;
  status: "allowed_once" | "always_allowed" | "denied" | "not_found" | "already_finalized";
  policy: StoredPolicy;
  historyItem?: ApprovalHistoryItem;
}

/**
 * Resolves a pending approval. Mirrors the /api/approvals route behavior but
 * works for both HTTP and the Android in-process bridge.
 */
export function resolveApproval(approvalId: string, decision: ApprovalDecision): ResolveResult {
  const state = loadState();
  const appr = state.pendingApprovals.find((a) => a.id === approvalId);
  if (!appr) return { approvalId, status: "not_found", policy: null };
  if (appr.status !== "pending") return { approvalId, status: "already_finalized", policy: getPolicy(appr.toolkit, appr.toolName) };

  if (decision === "deny") {
    if (appr.toolName) setPolicyIfRequested(appr.toolkit, appr.toolName, "deny", false);
    finalize(state, appr.id, "denied");
    return finish(approvalId, "denied", "Denied", appr);
  }
  if (decision === "always_allow") {
    setPolicy(appr.toolkit, appr.toolName, "always_allow");
    finalize(state, appr.id, "always_allowed");
    return finish(approvalId, "always_allowed", "Always allowed", appr);
  }
  finalize(state, appr.id, "allowed_once");
  return finish(approvalId, "allowed_once", "Allowed", appr);
}

function setPolicyIfRequested(toolkit: string, toolName: string, policy: "always_allow" | "deny", requested: boolean): void {
  if (requested) setPolicy(toolkit, toolName, policy);
}

function finalize(state: ReturnType<typeof loadState>, id: string, status: "allowed_once" | "always_allowed" | "denied"): void {
  void state;
  updateState((s) => {
    const idx = s.pendingApprovals.findIndex((a) => a.id === id);
    if (idx >= 0) {
      s.pendingApprovals[idx].status = status;
      const [item] = s.pendingApprovals.splice(idx, 1);
      s.approvalsHistory.unshift({
        id: `ah-${Date.now()}`,
        toolkit: item.toolkit,
        title: item.title,
        description: item.description,
        policy: status === "always_allowed" ? "Always allowed" : status === "denied" ? "Denied" : "Allowed",
        timeAgo: "Just now",
        toolName: item.toolName,
      });
    }
  });
}

function finish(
  approvalId: string,
  status: ResolveResult["status"],
  policyLabel: "Always allowed" | "Allowed" | "Denied",
  appr: { toolkit: string; title: string; description: string; toolName: string }
): ResolveResult {
  return {
    approvalId,
    status,
    policy: getPolicy(appr.toolkit, appr.toolName),
    historyItem: {
      id: `ah-${Date.now()}`,
      toolkit: appr.toolkit,
      title: appr.title,
      description: appr.description,
      policy: policyLabel,
      timeAgo: "Just now",
      toolName: appr.toolName,
    },
  };
}
