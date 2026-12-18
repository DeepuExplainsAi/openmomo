/**
 * Public store facade — the UI-facing persistence API.
 * Backed by the SQLite engine in src/core/storage (spec §5.1). The old
 * `data/openmomo-state.json` file is migrated automatically on first boot.
 */
export {
  initStore,
  createInitialState,
  loadState,
  saveState,
  updateState,
  getIntegrationStatus,
  getWorkspaceDir,
  readWorkspaceFiles,
  writeWorkspaceFile,
  appendMemoryFact,
  formatShortDate,
} from "@/core/storage/state-store";

export type { OpenMomoState } from "@/lib/types";
