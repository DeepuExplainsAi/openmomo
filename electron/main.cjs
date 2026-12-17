/**
 * OpenMuse Desktop — Electron main process (spec §3.1, Proprietary Target #1).
 *
 * Launches the local Next.js server (standalone build) as a hidden utility
 * process bound to 127.0.0.1, then opens the app window against it.
 * Zero cloud: everything stays on the machine.
 */
const { app, BrowserWindow, Menu, shell, utilityProcess, dialog, ipcMain } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");

const isMac = process.platform === "darwin";
const isDev = !app.isPackaged;

let mainWindow = null;
let serverProcess = null;
let serverPort = 3000;

/** Find a free localhost port. */
function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/** Server entry: standalone build ships as server/server.js with node_modules beside it. */
function resolveServerEntry() {
  const candidates = [
    path.join(process.resourcesPath || "", "server", "server.js"), // packaged
    path.join(__dirname, "..", ".next", "standalone", "server.js"), // dev
    path.join(__dirname, "..", "server", "server.js"), // staged
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return null;
}

function startServer() {
  return new Promise(async (resolve, reject) => {
    const entry = resolveServerEntry();
    if (!entry) {
      reject(new Error("Server build not found. Run `pnpm build:desktop` first."));
      return;
    }
    serverPort = await getFreePort();
    const dataDir = path.join(app.getPath("userData"), "app-data");
    fs.mkdirSync(dataDir, { recursive: true });

    serverProcess = utilityProcess.fork(entry, [], {
      cwd: path.dirname(entry),
      stdio: "inherit",
      env: {
        ...process.env,
        NODE_ENV: "production",
        PORT: String(serverPort),
        HOSTNAME: "127.0.0.1",
        OPENMUSE_DATA_DIR: dataDir,
        OPENMUSE_DESKTOP: "1",
        OPENMUSE_ELECTRON: "1",
      },
    });

    serverProcess.once("exit", (code) => reject(new Error(`Local server exited early (code ${code}). Entry: ${entry}`)));

    // Poll the port until the server answers.
    const deadline = Date.now() + 30000;
    const tryConnect = () => {
      const socket = net.connect(serverPort, "127.0.0.1");
      socket.once("connect", () => {
        socket.destroy();
        resolve();
      });
      socket.once("error", () => {
        socket.destroy();
        if (Date.now() > deadline) reject(new Error("Local server failed to start within 30 s."));
        else setTimeout(tryConnect, 300);
      });
    };
    tryConnect();
  });
}

function buildMenu() {
  const template = [
    ...(isMac ? [{ role: "appMenu" }] : []),
    { role: "fileMenu" },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [{ role: "reload" }, { role: "toggleDevTools" }, { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }],
    },
    { role: "windowMenu" },
    {
      role: "help",
      submenu: [
        {
          label: "OpenMuse Documentation",
          click: () => shell.openExternal("https://github.com/openmuse/openmuse"),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 640,
    title: "OpenMuse",
    backgroundColor: "#181819",
    autoHideMenuBar: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.loadURL(`http://127.0.0.1:${serverPort}`);

  // External links open in the default browser — never inside the app shell.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http://127.0.0.1")) return { action: "allow" };
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

/** Spec §2 — OAuth callback deep links (app://composio/callback). */
function handleDeepLink(url) {
  if (!url || !url.startsWith("app://")) return;
  if (mainWindow) {
    mainWindow.webContents.executeJavaScript(
      `window.__openmuseDeepLink = ${JSON.stringify(url)}; window.dispatchEvent(new CustomEvent("openmuse-deep-link", { detail: ${JSON.stringify(url)} }));`,
      true
    );
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    const link = argv.find((a) => typeof a === "string" && a.startsWith("app://"));
    handleDeepLink(link);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.on("open-url", (_event, url) => handleDeepLink(url));

  app.whenReady().then(async () => {
    if (isMac) app.setAsDefaultProtocolClient("app");
    else app.setAsDefaultProtocolClient("app", process.execPath, [path.resolve(process.argv[1] || "")]);

    buildMenu();

    try {
      await startServer();
      createWindow();
    } catch (err) {
      dialog.showErrorBox("OpenMuse failed to start", String(err && err.message ? err.message : err));
      app.quit();
      return;
    }

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (!isMac) app.quit();
  });

  app.on("before-quit", () => {
    if (serverProcess) {
      try {
        serverProcess.kill();
      } catch {
        /* already gone */
      }
    }
  });
}

// Expose the deep-link path to the renderer via IPC (used by the OAuth callback).
ipcMain.handle("openmuse:get-deep-link", () => process.argv.find((a) => typeof a === "string" && a.startsWith("app://")) || null);

// Keep os import alive for platform-specific menu spacing (used by isMac checks).
void os;
