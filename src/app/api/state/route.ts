export const dynamic = 'force-dynamic';
export const revalidate = 0;
import { NextResponse } from "next/server";
import { getIntegrationStatus, loadState, readWorkspaceFiles } from "@/lib/store";
import { ensureBackboneStarted } from "@/core/bootstrap";

export async function GET() {
  ensureBackboneStarted();
  const state = loadState();
  const workspace = readWorkspaceFiles();
  const integrations = getIntegrationStatus(state);
  return NextResponse.json({
    state,
    workspace,
    integrations,
  });
}
