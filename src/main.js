const { app, BrowserWindow, clipboard, ipcMain, Menu, session } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("fs");
const path = require("path");

let adBlockEnabled = true;
let updateFeedUrl = "";
let autoUpdatesEnabled = true;

const adDomains = [
  "doubleclick.net",
  "googlesyndication.com",
  "googleadservices.com",
  "adservice.google",
  "googletagmanager.com",
  "googletagservices.com",
  "facebook.com/tr",
  "adnxs.com",
  "rubiconproject.com",
  "ads-twitter.com",
  "advertising.com",
  "taboola.com",
  "outbrain.com"
];

function configureAdBlocker(enabled) {
  adBlockEnabled = enabled === true;
  ["persist:shadow", "shadow-incognito"].forEach((partition) => {
    const shadowSession = session.fromPartition(partition);
    shadowSession.webRequest.onBeforeRequest({ urls: ["*://*/*"] }, (details, callback) => {
      const url = details.url.toLowerCase();
      const blocked = adDomains.some((domain) => url.includes(domain));
      callback({ cancel: adBlockEnabled && blocked });
    });
  });
}

function sendUpdateStatus(status) {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send("update-status", status);
  }
}

function configureUpdateFeed(url, persist) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.hostname.endsWith(".local")) {
    throw new Error("Źródło aktualizacji musi być bezpiecznym adresem HTTPS.");
  }

  updateFeedUrl = parsed.href.endsWith("/") ? parsed.href : `${parsed.href}/`;
  autoUpdater.setFeedURL({ provider: "generic", url: updateFeedUrl });
  autoUpdater.autoDownload = autoUpdatesEnabled;
  autoUpdater.autoInstallOnAppQuit = true;

  if (persist) {
    const configPath = path.join(app.getPath("userData"), "update-source.json");
    fs.writeFileSync(configPath, JSON.stringify({ url: updateFeedUrl, enabled: autoUpdatesEnabled }, null, 2), "utf8");
  }
}

function hasEmbeddedUpdateFeed() {
  return app.isPackaged && fs.existsSync(path.join(process.resourcesPath, "app-update.yml"));
}

function hasUpdateFeed() {
  return Boolean(updateFeedUrl) || hasEmbeddedUpdateFeed();
}

function loadUpdateFeed() {
  try {
    const configPath = path.join(app.getPath("userData"), "update-source.json");
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
      autoUpdatesEnabled = config.enabled !== false;
      if (typeof config.url === "string" && config.url.trim()) configureUpdateFeed(config.url, false);
    }
  } catch (error) {
    sendUpdateStatus({ state: "error", message: `Nie udało się wczytać źródła aktualizacji: ${error.message}` });
  }
}

async function checkForUpdates() {
  if (!hasUpdateFeed()) {
    sendUpdateStatus({ state: "not-configured", message: "Dodaj adres HTTPS serwera aktualizacji." });
    return;
  }
  if (!app.isPackaged) {
    sendUpdateStatus({ state: "dev", message: "Automatyczne aktualizacje działają w zainstalowanej aplikacji." });
    return;
  }
  try {
    sendUpdateStatus({ state: "checking", message: "Sprawdzam dostępność aktualizacji…" });
    await autoUpdater.checkForUpdates();
  } catch (error) {
    sendUpdateStatus({ state: "error", message: `Nie udało się sprawdzić aktualizacji: ${error.message}` });
  }
}

autoUpdater.on("checking-for-update", () => {
  sendUpdateStatus({ state: "checking", message: "Sprawdzam dostępność aktualizacji…" });
});
autoUpdater.on("update-available", (info) => {
  sendUpdateStatus({ state: "available", message: `Pobieram wersję ${info.version} w tle…`, version: info.version });
});
autoUpdater.on("download-progress", (progress) => {
  sendUpdateStatus({ state: "downloading", message: `Pobieranie aktualizacji: ${Math.round(progress.percent)}%`, percent: progress.percent });
});
autoUpdater.on("update-downloaded", (info) => {
  sendUpdateStatus({ state: "downloaded", message: `Wersja ${info.version} jest gotowa. Zostanie zainstalowana przy zamknięciu przeglądarki.`, version: info.version });
});
autoUpdater.on("update-not-available", () => {
  sendUpdateStatus({ state: "current", message: "Masz najnowszą wersję Shadow Browser." });
});
autoUpdater.on("error", (error) => {
  sendUpdateStatus({ state: "error", message: `Błąd aktualizacji: ${error.message}` });
});

function createWindow({ incognito = false, ownerMode = process.argv.includes("--owner") } = {}) {
  const browserWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 780,
    minHeight: 520,
    title: "Shadow",
    backgroundColor: "#0d0d12",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      webviewTag: true,
      session: session.fromPartition(incognito ? "shadow-incognito" : "persist:shadow"),
      additionalArguments: incognito ? ["--shadow-incognito"] : [],
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  browserWindow.loadFile(path.join(__dirname, ownerMode ? "owner.html" : "index.html"));
  return browserWindow;
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  configureAdBlocker(true);
  loadUpdateFeed();
  autoUpdater.autoDownload = autoUpdatesEnabled;
  autoUpdater.autoInstallOnAppQuit = true;
  createWindow();
  if (hasUpdateFeed() && autoUpdatesEnabled) {
    setTimeout(checkForUpdates, 15000);
  }
  setInterval(() => {
    if (hasUpdateFeed() && autoUpdatesEnabled) checkForUpdates();
  }, 6 * 60 * 60 * 1000);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("get-partition", () => "persist:shadow");
ipcMain.handle("set-ad-blocker", (_event, enabled) => {
  configureAdBlocker(enabled === true);
  return enabled === true;
});
ipcMain.handle("set-update-feed", (_event, url) => {
  try {
    configureUpdateFeed(String(url), true);
    checkForUpdates();
    return { success: true };
  } catch (error) {
    return { success: false, message: error.message };
  }
});
ipcMain.handle("check-for-updates", () => checkForUpdates());
ipcMain.handle("get-update-settings", () => ({
  url: updateFeedUrl,
  enabled: autoUpdatesEnabled,
  configured: hasUpdateFeed(),
  embedded: !updateFeedUrl && hasEmbeddedUpdateFeed()
}));
ipcMain.handle("open-window", (_event, incognito) => {
  const window = createWindow({ incognito: incognito === true, ownerMode: false });
  return window.id;
});
ipcMain.handle("toggle-fullscreen", (event) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window) return false;
  window.setFullScreen(!window.isFullScreen());
  return window.isFullScreen();
});
ipcMain.handle("clear-browsing-data", async (_event, incognito) => {
  const shadowSession = session.fromPartition(incognito === true ? "shadow-incognito" : "persist:shadow");
  await shadowSession.clearStorageData();
  await shadowSession.clearCache();
  return true;
});
ipcMain.handle("copy-text", (_event, value) => {
  clipboard.writeText(String(value));
  return true;
});
ipcMain.handle("quit-app", () => app.quit());
ipcMain.handle("set-auto-updates", (_event, enabled) => {
  autoUpdatesEnabled = enabled === true;
  autoUpdater.autoDownload = autoUpdatesEnabled;
  const configPath = path.join(app.getPath("userData"), "update-source.json");
  fs.writeFileSync(configPath, JSON.stringify({ url: updateFeedUrl, enabled: autoUpdatesEnabled }, null, 2), "utf8");
  if (autoUpdatesEnabled && updateFeedUrl) checkForUpdates();
  return autoUpdatesEnabled;
});
