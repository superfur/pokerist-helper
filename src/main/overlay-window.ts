import { BrowserWindow, screen } from 'electron';
import * as path from 'path';
import type { TableState, GTOAnalysis } from './types';
import { ScreenUtils } from './modules/screen-utils';

/**
 * 透明覆盖层窗口
 * 用于在游戏窗口上显示识别结果和分析
 */
export class OverlayWindow {
  private overlayWindow: BrowserWindow | null = null;
  private targetWindowBounds: Electron.Rectangle | null = null;

  /**
   * 创建覆盖层窗口
   */
  create(): void {
    if (this.overlayWindow) {
      return; // 已经存在
    }

    // 获取主屏幕信息
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.workAreaSize;

    this.overlayWindow = new BrowserWindow({
      width: 400, // 覆盖层宽度
      height: height,
      x: 0, // 初始位置，后续会根据目标窗口调整
      y: 0,
      frame: false, // 无边框
      transparent: true, // 透明背景
      alwaysOnTop: true, // 始终置顶
      skipTaskbar: true, // 不在任务栏显示
      resizable: false, // 不可调整大小
      movable: true, // 可移动（用于调试）
      focusable: false, // 不获取焦点（不会抢焦点）
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, 'preload.js'),
        webSecurity: false,
      },
      show: false, // 初始不显示，等待定位后再显示
    });

    // 开发环境加载开发服务器，生产环境加载本地文件
    if (process.env.NODE_ENV === 'development' || !process.env.NODE_ENV) {
      this.overlayWindow.loadURL('http://localhost:5173/overlay.html').catch((error) => {
        console.error('[OverlayWindow] 加载覆盖层页面失败:', error);
      });
    } else {
      this.overlayWindow.loadFile(path.join(__dirname, '../renderer/overlay.html'));
    }

    // 监听窗口就绪
    this.overlayWindow.webContents.once('did-finish-load', () => {
      console.log('[OverlayWindow] 覆盖层页面加载完成');
    });

    // 点击穿透（允许点击穿透到下层窗口）
    // 默认开启点击穿透，用户可以通过控制面板切换
    this.overlayWindow.setIgnoreMouseEvents(true, { forward: true });

    // 窗口关闭时清理
    this.overlayWindow.on('closed', () => {
      this.overlayWindow = null;
    });

    console.log('[OverlayWindow] 覆盖层窗口已创建');
  }

  /**
   * 更新覆盖层位置（相对于目标窗口）
   */
  updatePosition(targetBounds: Electron.Rectangle, side: 'left' | 'right' = 'right'): void {
    if (!this.overlayWindow) {
      return;
    }

    this.targetWindowBounds = targetBounds;

    const display = screen.getPrimaryDisplay();
    const overlayWidth = 400;
    const overlayHeight = targetBounds.height;

    let x: number;
    if (side === 'left') {
      // 显示在左侧
      x = targetBounds.x - overlayWidth;
    } else {
      // 显示在右侧
      x = targetBounds.x + targetBounds.width;
    }

    const y = targetBounds.y;

    // 确保窗口在屏幕内（使用工具类）
    const overlayBounds = ScreenUtils.clampToScreen({
      x,
      y,
      width: overlayWidth,
      height: overlayHeight,
    });

    // 设置窗口边界
    try {
      this.overlayWindow.setBounds(overlayBounds, false); // false = 不要触发 resize 事件

      // 确保窗口可见并在最前面
      if (!this.overlayWindow.isVisible()) {
        this.overlayWindow.show();
      }
      
      // 确保始终置顶
      this.overlayWindow.setAlwaysOnTop(true);

      console.log(`[OverlayWindow] 位置已更新: x=${overlayBounds.x}, y=${overlayBounds.y}, width=${overlayBounds.width}, height=${overlayBounds.height}`);
      console.log(`[OverlayWindow] 目标窗口位置: x=${targetBounds.x}, y=${targetBounds.y}, width=${targetBounds.width}, height=${targetBounds.height}`);
    } catch (error) {
      console.error('[OverlayWindow] 设置窗口位置失败:', error);
    }
  }

  /**
   * 更新显示内容
   */
  updateContent(tableState: TableState | null, analysis: GTOAnalysis | null): void {
    if (!this.overlayWindow) {
      return;
    }

    // 通过 IPC 发送数据到渲染进程
    this.overlayWindow.webContents.send('update-overlay-content', {
      tableState,
      analysis,
    });
  }

  /**
   * 显示/隐藏覆盖层
   */
  setVisible(visible: boolean): void {
    if (!this.overlayWindow) {
      return;
    }

    if (visible) {
      this.overlayWindow.show();
      // 确保窗口在最前面
      this.overlayWindow.setAlwaysOnTop(true);
      // macOS 上需要调用这个方法确保窗口显示
      if (process.platform === 'darwin') {
        this.overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      }
      console.log('[OverlayWindow] 覆盖层已显示');
    } else {
      this.overlayWindow.hide();
      console.log('[OverlayWindow] 覆盖层已隐藏');
    }
  }

  /**
   * 切换点击穿透
   */
  setClickThrough(enabled: boolean): void {
    if (!this.overlayWindow) {
      return;
    }

    this.overlayWindow.setIgnoreMouseEvents(enabled, { forward: true });
  }

  /**
   * 关闭覆盖层窗口
   */
  destroy(): void {
    if (this.overlayWindow) {
      this.overlayWindow.close();
      this.overlayWindow = null;
    }
  }

  /**
   * 检查窗口是否可见
   */
  isVisible(): boolean {
    return this.overlayWindow !== null && this.overlayWindow.isVisible();
  }
}

