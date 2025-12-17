import { app, BrowserWindow, ipcMain, screen } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { ScreenshotCapture } from './modules/screenshot-capture';
import { TableStateParser } from './modules/table-state-parser';
import { GTOAnalyzer } from './modules/gto-analyzer';
import { OverlayWindow } from './overlay-window';
import { WindowFinder } from './modules/window-finder';

let mainWindow: BrowserWindow | null = null;
let overlayWindow: OverlayWindow;
let screenshotCapture: ScreenshotCapture;
let tableStateParser: TableStateParser;
let gtoAnalyzer: GTOAnalyzer;
let windowFinder: WindowFinder;

function createWindow(): void {
  const preloadPath = path.join(__dirname, 'preload.js');
  
  // 验证 preload 文件是否存在
  if (!fs.existsSync(preloadPath)) {
    console.error(`Preload 文件不存在: ${preloadPath}`);
    console.error('请确保已运行 npm run dev:main 编译主进程代码');
  } else {
    console.log(`Preload 文件已找到: ${preloadPath}`);
  }

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: preloadPath,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false, // 开发时需要，生产环境可考虑移除
      enableBlinkFeatures: 'DesktopCapture', // 启用桌面捕获功能
    },
    title: 'POKERIST 辅助工具',
    // icon: path.join(__dirname, '../assets/icon.png'), // 暂时注释，避免文件不存在报错
  });

  // 监听 preload 错误
  mainWindow.webContents.on('preload-error', (event, preloadPath, error) => {
    console.error('Preload 脚本加载失败:', preloadPath, error);
  });

  // 监听页面加载失败
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.error(`页面加载失败 [${errorCode}]: ${errorDescription} - ${validatedURL}`);
    if (errorCode === -105) {
      console.error('无法连接到开发服务器。请确保已运行 npm run dev:renderer');
    }
  });

  // 开发环境下加载 Vite 开发服务器
  if (process.env.NODE_ENV === 'development' || !process.env.NODE_ENV) {
    const devUrl = 'http://localhost:5173';
    console.log(`尝试加载开发服务器: ${devUrl}`);
      mainWindow.loadURL(devUrl).catch((error) => {
        console.error('加载开发服务器失败:', error);
        // 如果加载失败，显示错误页面
        if (mainWindow) {
          mainWindow.webContents.loadURL(`data:text/html;charset=utf-8,
        <!DOCTYPE html>
        <html>
          <head><title>加载失败</title></head>
          <body style="font-family: sans-serif; padding: 2rem; background: #1a1a2e; color: #eee;">
            <h1>无法连接到开发服务器</h1>
            <p>请确保 Vite 开发服务器正在运行：</p>
            <code style="background: #333; padding: 0.5rem; display: block; margin: 1rem 0;">
              npm run dev:renderer
            </code>
            <p>或者运行：</p>
            <code style="background: #333; padding: 0.5rem; display: block; margin: 1rem 0;">
              npm run dev
            </code>
          </body>
        </html>
      `);
        }
    });
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 初始化模块
  screenshotCapture = new ScreenshotCapture();
  tableStateParser = new TableStateParser();
  gtoAnalyzer = new GTOAnalyzer();
  windowFinder = new WindowFinder();
  
  // 创建覆盖层窗口
  overlayWindow = new OverlayWindow();
  overlayWindow.create();
  
  // 默认隐藏覆盖层，等待用户手动显示
  overlayWindow.setVisible(false);
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// 请求必要的权限（macOS）
if (process.platform === 'darwin') {
  app.on('ready', () => {
    // 设置应用名称，帮助用户在权限设置中识别
    app.setName('POKERIST 辅助工具');
    
    // 在 macOS 上，desktopCapturer 需要屏幕录制权限
    // 如果没有权限，会在使用时报错，提示用户去设置中授权
    
    // 尝试请求屏幕录制权限（需要用户手动授权）
    // 注意：macOS 不会自动弹出权限请求，需要用户手动在系统设置中授权
    console.log('提示：请在系统设置 > 隐私与安全性 > 屏幕录制中授予权限');
    console.log('在开发模式下，请选择"终端"或"Electron"');
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC 处理程序
ipcMain.handle('capture-screen', async (event, bounds?: Electron.Rectangle) => {
  try {
    const imageBuffer = await screenshotCapture.capture(bounds);
    // 将 Buffer 转换为 Uint8Array 以便在 IPC 中正确传递
    // Buffer 可以直接通过 IPC 传递，但为了兼容性，转换为 Uint8Array
    return new Uint8Array(imageBuffer);
  } catch (error) {
    console.error('截图失败:', error);
    const errorMessage = error instanceof Error ? error.message : '未知错误';
    throw new Error(`截图失败: ${errorMessage}`);
  }
});

ipcMain.handle('parse-table-state', async (event, imageBuffer: Buffer) => {
  try {
    const state = await tableStateParser.parse(imageBuffer);
    
    // 更新覆盖层显示（如果有识别结果）
    if (overlayWindow && overlayWindow.isVisible() && state) {
      overlayWindow.updateContent(state, null);
    }
    
    return state;
  } catch (error) {
    console.error('解析牌桌状态失败:', error);
    throw error;
  }
});

ipcMain.handle('analyze-gto', async (event, tableState: any) => {
  try {
    const analysis = await gtoAnalyzer.analyze(tableState);
    
    // 更新覆盖层显示
    if (overlayWindow && overlayWindow.isVisible()) {
      overlayWindow.updateContent(tableState, analysis);
    }
    
    return analysis;
  } catch (error) {
    console.error('GTO 分析失败:', error);
    throw error;
  }
});

// 覆盖层控制 IPC
ipcMain.handle('overlay-show', async (event, targetBounds?: Electron.Rectangle, side?: 'left' | 'right') => {
  if (!overlayWindow) {
    return;
  }

  try {
    // 如果没有指定目标窗口，尝试查找游戏窗口
    let gameWindowBounds: Electron.Rectangle | null = null;
    
    if (targetBounds) {
      gameWindowBounds = targetBounds;
    } else {
      // 尝试自动查找 POKERIST 游戏窗口
      console.log('[Main] 尝试查找 POKERIST 游戏窗口...');
      gameWindowBounds = await windowFinder.findPokeristWindow();
      
      if (!gameWindowBounds) {
        console.warn('[Main] 未找到游戏窗口，使用主窗口位置');
        // 如果找不到游戏窗口，使用主窗口
        if (mainWindow) {
          gameWindowBounds = mainWindow.getBounds();
        }
      } else {
        console.log('[Main] 找到游戏窗口位置:', gameWindowBounds);
      }
    }

    if (!gameWindowBounds) {
      // 如果仍然没有，使用屏幕中心区域
      const display = screen.getPrimaryDisplay();
      gameWindowBounds = {
        x: Math.floor(display.bounds.width / 4),
        y: Math.floor(display.bounds.height / 4),
        width: Math.floor(display.bounds.width / 2),
        height: Math.floor(display.bounds.height / 2),
      };
    }

    // 智能选择覆盖层位置（左侧或右侧）
    if (!side) {
      const bestPosition = windowFinder.getBestOverlayPosition(gameWindowBounds);
      side = bestPosition.side;
    }

    // 更新覆盖层位置
    overlayWindow.updatePosition(gameWindowBounds, side);
    
    // 显示覆盖层
    overlayWindow.setVisible(true);
    
    console.log('[Main] 覆盖层已显示在游戏窗口', side, '侧');
  } catch (error) {
    console.error('[Main] 显示覆盖层失败:', error);
  }
});

ipcMain.handle('overlay-hide', () => {
  if (overlayWindow) {
    overlayWindow.setVisible(false);
  }
});

ipcMain.handle('overlay-toggle-click-through', (event, enabled: boolean) => {
  if (overlayWindow) {
    overlayWindow.setClickThrough(enabled);
  }
});

ipcMain.handle('overlay-update-position', (event, bounds: Electron.Rectangle, side: 'left' | 'right') => {
  if (overlayWindow) {
    overlayWindow.updatePosition(bounds, side);
  }
});

ipcMain.handle('get-screen-bounds', () => {
  const primaryDisplay = screen.getPrimaryDisplay();
  return primaryDisplay.bounds;
});

