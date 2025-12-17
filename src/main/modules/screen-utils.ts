import { screen } from 'electron';

/**
 * 屏幕工具类
 * 用于检测和定位窗口位置
 */
export class ScreenUtils {
  /**
   * 获取所有可见窗口的大致位置（通过截图分析）
   * 这是一个简化实现，实际可能需要更复杂的图像分析
   */
  static getScreenBounds(): Electron.Rectangle {
    const primaryDisplay = screen.getPrimaryDisplay();
    return primaryDisplay.bounds;
  }

  /**
   * 检查坐标是否在屏幕范围内
   */
  static isInBounds(bounds: Electron.Rectangle): boolean {
    const screenBounds = this.getScreenBounds();
    
    return (
      bounds.x >= 0 &&
      bounds.y >= 0 &&
      bounds.x + bounds.width <= screenBounds.width &&
      bounds.y + bounds.height <= screenBounds.height
    );
  }

  /**
   * 将坐标调整到屏幕范围内
   */
  static clampToScreen(bounds: Electron.Rectangle): Electron.Rectangle {
    const screenBounds = this.getScreenBounds();
    
    let x = Math.max(0, Math.min(bounds.x, screenBounds.width - bounds.width));
    let y = Math.max(0, Math.min(bounds.y, screenBounds.height - bounds.height));
    let width = Math.min(bounds.width, screenBounds.width - x);
    let height = Math.min(bounds.height, screenBounds.height - y);
    
    return { x, y, width, height };
  }
}

