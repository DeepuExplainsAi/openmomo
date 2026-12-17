import React from "react";
import { getIntegrationStatus, loadState, readWorkspaceFiles } from "@/lib/store";
import { ensureBackboneStarted } from "@/core/bootstrap";
import { OpenMuseApp } from "@/components/OpenMuseApp";

// The page shell is prerenderable (required by the Android static export).
// Fresh state is fetched client-side on mount via /api/state (see OpenMuseApp),
// so no force-dynamic is needed — and `output: export` stays compatible.

export default function HomePage() {
  if (process.env.NEXT_PHASE !== "phase-production-build") {
    ensureBackboneStarted();
  }
  const state = loadState();
  const workspace = readWorkspaceFiles();
  const integrations = getIntegrationStatus(state);

  return (
    <OpenMuseApp
      initialState={state}
      initialWorkspace={workspace}
      initialIntegrations={integrations}
    />
  );
}
