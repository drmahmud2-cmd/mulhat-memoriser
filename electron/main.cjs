const { app, BrowserWindow } = require("electron");
const path = require("path");

// Ensures Windows taskbar displays your custom icon instead of Electron's default icon
if (process.platform === "win32") {
  app.setAppUserModelId("com.mulhat.memoriser");
}

function createWindow() {
  const iconPath = app.isPackaged
    ? path.join(__dirname, "../dist/favicon.png")
    : path.join(__dirname, "../build/icon.ico");

  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 640,
    title: "Mulhat al-I'rab Memoriser (2nd Edition)",
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadFile(path.join(__dirname, "../dist/index.html"));
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});