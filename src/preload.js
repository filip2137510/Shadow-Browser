const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("shadow", {
  version: process.versions.electron,
  isIncognito: process.argv.includes("--shadow-incognito"),
  setAdBlocker: (enabled) => ipcRenderer.invoke("set-ad-blocker", enabled),
  setAutoUpdates: (enabled) => ipcRenderer.invoke("set-auto-updates", enabled),
  setUpdateFeed: (url) => ipcRenderer.invoke("set-update-feed", url),
  checkForUpdates: () => ipcRenderer.invoke("check-for-updates"),
  getUpdateSettings: () => ipcRenderer.invoke("get-update-settings"),
  onUpdateStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("update-status", listener);
    return () => ipcRenderer.removeListener("update-status", listener);
  },
  openWindow: (incognito = false) => ipcRenderer.invoke("open-window", incognito),
  toggleFullscreen: () => ipcRenderer.invoke("toggle-fullscreen"),
  clearBrowsingData: (incognito = false) => ipcRenderer.invoke("clear-browsing-data", incognito),
  copyText: (value) => ipcRenderer.invoke("copy-text", value),
  quit: () => ipcRenderer.invoke("quit-app")
});
