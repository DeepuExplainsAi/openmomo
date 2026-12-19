/**
 * OpenMomo Desktop — Electron main process (Proprietary Target #1).
 *
 * Architecture (root-cause fix for "Local server exited early (code 1)"):
 *   - The Next.js standalone server runs under a PINNED portable Node runtime
 *     shipped in resources/node-runtime/ (no utilityProcess quirks, no ABI
 *     surprises). In dev, falls back to system node.
 *   - server/start.cjs re-roots the bundle to the install path at boot.
 *   - stdout/stderr are captured to a log file; crashes show the log path and
 *     the app offers Retry instead of dying. The window stays open.
 */
const { app, BrowserWindow, Menu, shell, dialog, ipcMain } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const net = require("node:net");

app.commandLine.appendSwitch('disk-cache-size',String(96*1024*1024));
const isMac = process.platform === "darwin";
const isWin = process.platform === "win32";

let mainWindow = null;
let serverProcess = null;
let serverPort = 0;
let serverLogPath = "";
let starting = false;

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

function log(...args) {
  const line = `[openmomo ${new Date().toISOString()}] ${args.join(" ")}\n`;
  try {
    if (serverLogPath) fs.appendFileSync(serverLogPath, line);
  } catch {
    /* logging must never crash the app */
  }
  process.stdout.write(line);
}

/** resources/server/start.cjs when packaged; .next/standalone (dev) or staged. */
function resolveServerEntry() {
  const candidates = [
    path.join(process.resourcesPath || "", "server", "start.cjs"),
    path.join(process.resourcesPath || "", "server", "server.js"),
    path.join(__dirname, "..", ".next", "standalone", "start.cjs"),
    path.join(__dirname, "..", ".next", "standalone", "server.js"),
    path.join(__dirname, "..", "server", "start.cjs"),
    path.join(__dirname, "..", "server", "server.js"),
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return null;
}

/** Pinned portable Node runtime shipped with the app (resources/node-runtime/). */
function resolveNodeRuntime() {
  const exe = isWin ? "node.exe" : "node";
  const candidates = [
    path.join(process.resourcesPath || "", "node-runtime", exe),
    path.join(__dirname, "..", "node-runtime", exe),
    path.join(__dirname, "..", "node-runtime", "bin", exe),
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) {
        fs.chmodSync(c, 0o755);
        return c;
      }
    } catch {
      /* keep looking */
    }
  }
  return null; // dev fallback: system node
}

function startServer() {
  return new Promise(async (resolve, reject) => {
    if (starting) return reject(new Error("Server start already in progress."));
    starting = true;

    const entry = resolveServerEntry();
    if (!entry) {
      starting = false;
      return reject(new Error("Server build not found. Run `pnpm build:desktop` first."));
    }

    serverPort = await getFreePort();
    const dataDir = path.join(app.getPath("userData"), "app-data");
    const logDir = path.join(app.getPath("userData"), "logs");
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(logDir, { recursive: true });
    serverLogPath = path.join(logDir, "server.log");
    fs.writeFileSync(serverLogPath, `===== server start ${new Date().toISOString()} =====\n`);
    log(`entry=${entry}`);

    const nodeBin = resolveNodeRuntime() || process.execPath;
    const useElectronAsNode = !resolveNodeRuntime() && !isWin;
    log(`runtime=${nodeBin}${useElectronAsNode ? " (ELECTRON_RUN_AS_NODE)" : ""}`);

    serverProcess = spawn(nodeBin, [entry], {
      cwd: path.dirname(entry),
      env: {
        ...process.env,
        NODE_ENV: "production",
        PORT: String(serverPort),
        HOSTNAME: "127.0.0.1",
        OPENMOMO_DATA_DIR: dataDir,
        OPENMOMO_DESKTOP: "1",
        OPENMOMO_ELECTRON: "1",
        ELECTRON_RUN_AS_NODE: useElectronAsNode ? "1" : "",
      },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    serverProcess.stdout.on("data", (d) => log("[server]", String(d).trimEnd()));
    serverProcess.stderr.on("data", (d) => log("[server:err]", String(d).trimEnd()));

    serverProcess.once("exit", (code) => {
      log(`server exited with code ${code}`);
      serverProcess = null;
      starting = false;
      reject(
        new Error(
          `Local server exited early (code ${code}).\nEntry: ${entry}\nLog: ${serverLogPath}\n\n` +
            `Open the log for the exact error. Common causes: corrupted install (re-run the installer), ` +
            `or antivirus blocking the bundled Node runtime.`
        )
      );
    });

    // Poll the port until the server answers.
    const deadline = Date.now() + 45000;
    const tryConnect = () => {
      const socket = net.connect(serverPort, "127.0.0.1");
      socket.once("connect", () => {
        socket.destroy();
        starting = false;
        log(`server ready on 127.0.0.1:${serverPort}`);
        resolve();
      });
      socket.once("error", () => {
        socket.destroy();
        if (Date.now() > deadline) {
          starting = false;
          reject(new Error(`Local server failed to start within 45 s.\nLog: ${serverLogPath}`));
        } else {
          setTimeout(tryConnect, 300);
        }
      });
    };
    tryConnect();
  });
}

function stopServer() {
  if (!serverProcess) return;
  try {
    if (isWin) serverProcess.kill();
    else serverProcess.kill("SIGTERM");
  } catch {
    /* already gone */
  }
  serverProcess = null;
}

function buildMenu() {
  const template = [
    ...(isMac ? [{ role: "appMenu" }] : []),
    { role: "fileMenu" },
    {
      label: "Edit",
      submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }],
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
          label: "OpenMomo Documentation",
          click: () => shell.openExternal("https://github.com/DeepuExplainsAi/openmomo"),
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
    minWidth: 420,
    minHeight: 560,
    title: "OpenMomo",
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
      `window.__openmomoDeepLink = ${JSON.stringify(url)}; window.dispatchEvent(new CustomEvent("openmomo-deep-link", { detail: ${JSON.stringify(url)} }));`,
      true
    );
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
}

async function boot() {
  buildMenu();
  try {
    await startServer();
    createWindow();
  } catch (err) {
    const message = String(err && err.message ? err.message : err);
    log("boot failure:", message);
    const choice = dialog.showMessageBoxSync({
      type: "question",
      title: "OpenMomo",
      message: "What would you like to do?",
      detail: message,
      buttons: ["Retry", "Open Log", "Quit"],
      defaultId: 0,
      cancelId: 2,
    });
    if (choice === 0) {
      stopServer();
      return boot();
    }
    if (choice === 1 && serverLogPath) {
      shell.openPath(serverLogPath);
      // Keep the app alive with a minimal window so it never "just disappears".
      createWindow();
      return;
    }
    app.quit();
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

  app.whenReady().then(() => {
    const ses = require('electron').session.defaultSession;
    const trim = async () => { if (await ses.getCacheSize() > 100*1024*1024) await ses.clearCache(); };
    void trim().catch(()=>{});
    setInterval(()=>void trim().catch(()=>{}), 15*60*1000).unref();
    if (isMac) app.setAsDefaultProtocolClient("app");
    else app.setAsDefaultProtocolClient("app", process.execPath, [path.resolve(process.argv[1] || "")]);
    boot();
  });

  app.on("window-all-closed", () => {
    if (!isMac) app.quit();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0 && serverProcess) createWindow();
  });

  app.on("before-quit", () => stopServer());
}

ipcMain.handle("openmomo:get-deep-link", () => process.argv.find((a) => typeof a === "string" && a.startsWith("app://")) || null);
