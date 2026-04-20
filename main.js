const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

// Import service modules
const videoRenamer = require('./services/videoRenamer');
const promptMerger = require('./services/promptMerger');
const logger = require('./utils/logger');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 650,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    },
    icon: path.join(__dirname, 'assets', 'icon.png')
  });

  mainWindow.loadFile('index.html');

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();
  
  // Set dock icon for macOS
  if (process.platform === 'darwin') {
    const iconPath = path.join(__dirname, 'assets', 'icon.png');
    if (fs.existsSync(iconPath)) {
      app.dock.setIcon(iconPath);
    }
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// ─── Window Controls ─────────────────────────────────────────────
ipcMain.on('window:minimize', () => mainWindow?.minimize());
ipcMain.on('window:maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow?.maximize();
  }
});
ipcMain.on('window:close', () => mainWindow?.close());

// ─── Dialog Handlers ─────────────────────────────────────────────
ipcMain.handle('dialog:selectFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('dialog:selectTextFile', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Text Files', extensions: ['txt'] }]
  });
  return result.canceled ? null : result.filePaths[0];
});

// ─── Shell Handlers ──────────────────────────────────────────────
ipcMain.handle('shell:openFolder', async (event, folderPath) => {
  if (folderPath && fs.existsSync(folderPath)) {
    shell.openPath(folderPath);
    return true;
  }
  return false;
});

// ─── Video Renamer Handlers ──────────────────────────────────────
ipcMain.handle('renamer:preview', async (event, { folderPath, textFilePath }) => {
  try {
    return await videoRenamer.preview(folderPath, textFilePath);
  } catch (err) {
    logger.error('Renamer preview error', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('renamer:execute', async (event, { folderPath, textFilePath, cleanFolder }) => {
  try {
    const result = await videoRenamer.execute(folderPath, textFilePath, cleanFolder, (progress) => {
      mainWindow?.webContents.send('renamer:progress', progress);
    });
    return result;
  } catch (err) {
    logger.error('Renamer execution error', err);
    return { success: false, error: err.message };
  }
});

// ─── Prompt Merger Handlers ──────────────────────────────────────
let mergerAbortController = null;

ipcMain.handle('merger:scan', async (event, { mainFolder, promptFile }) => {
  try {
    return await promptMerger.scan(mainFolder, promptFile);
  } catch (err) {
    logger.error('Merger scan error', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('merger:preview', async (event, { mainFolder, promptFile }) => {
  try {
    return await promptMerger.preview(mainFolder, promptFile);
  } catch (err) {
    logger.error('Merger preview error', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('merger:start', async (event, { mainFolder, promptFile }) => {
  try {
    mergerAbortController = { aborted: false };
    const result = await promptMerger.merge(mainFolder, promptFile, mergerAbortController, (progress) => {
      mainWindow?.webContents.send('merger:progress', progress);
    });
    mergerAbortController = null;
    return result;
  } catch (err) {
    logger.error('Merger execution error', err);
    mergerAbortController = null;
    return { success: false, error: err.message };
  }
});

ipcMain.handle('merger:stop', async () => {
  if (mergerAbortController) {
    mergerAbortController.aborted = true;
    return { success: true };
  }
  return { success: false, error: 'No merge in progress' };
});

ipcMain.handle('logger:export', async (event, { section }) => {
  try {
    const logContent = logger.getLog(section);
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: `storycut-${section}-log-${Date.now()}.txt`,
      filters: [{ name: 'Text Files', extensions: ['txt'] }]
    });
    if (!result.canceled && result.filePath) {
      fs.writeFileSync(result.filePath, logContent, 'utf-8');
      return { success: true, path: result.filePath };
    }
    return { success: false, error: 'Cancelled' };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// ─── FFmpeg Check ────────────────────────────────────────────────
ipcMain.handle('system:checkFfmpeg', async () => {
  return new Promise((resolve) => {
    const { exec } = require('child_process');
    exec('ffmpeg -version', (error) => {
      resolve(!error);
    });
  });
});
