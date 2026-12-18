import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Capacitor config (spec §6 — Android local-first packaging).
 * The web layer is the static export (`out/`) of the Next.js UI; all API
 * routing, streaming chat, SQLite persistence and voice processing execute
 * directly on the device through the in-process bridge (src/core/mobile).
 */
const config: CapacitorConfig = {
  appId: "com.openmomo.app",
  appName: "OpenMomo",
  webDir: "out",
  backgroundColor: "#181819",
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    CapacitorSQLite: {
      androidIsEncryption: false,
      androidDatabaseLocation: "default",
    },
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
