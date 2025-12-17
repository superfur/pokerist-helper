import { screen } from 'electron';

/**
 * 窗口查找器
 * 用于查找 POKERIST 游戏窗口的位置
 */
export class WindowFinder {
  /**
   * 通过截图分析查找游戏窗口位置
   * 通过检测屏幕上的游戏界面特征来定位窗口
   */
  async findGameWindowByScreenshot(): Promise<Electron.Rectangle | null> {
    try {
      // 获取所有显示器的屏幕截图
      const displays = screen.getAllDisplays();
      
      for (const display of displays) {
        // 尝试从屏幕截图中检测游戏窗口位置
        // 这里需要实现图像识别逻辑来检测游戏界面
        // 暂时返回主显示器的工作区域作为占位
        return display.bounds;
      }
      
      return null;
    } catch (error) {
      console.error('[WindowFinder] 查找游戏窗口失败:', error);
      return null;
    }
  }

  /**
   * 使用 AppleScript 查找窗口（macOS）
   */
  async findWindowByTitleMacOS(title: string): Promise<Electron.Rectangle | null> {
    if (process.platform !== 'darwin') {
      return null;
    }

    try {
      const { execSync } = require('child_process');
      
      // 使用 AppleScript 查找包含指定标题的窗口
      const script = `
        tell application "System Events"
          repeat with proc in processes
            try
              if name of proc contains "${title}" then
                repeat with win in windows of proc
                  try
                    set winPos to position of win
                    set winSize to size of win
                    return {item 1 of winPos, item 2 of winPos, item 1 of winSize, item 2 of winSize}
                  end try
                end repeat
              end if
            end try
          end repeat
        end tell
        return {}
      `;
      
      const result = execSync(`osascript -e '${script}'`, { 
        encoding: 'utf8',
        timeout: 5000 
      }).trim();
      
      console.log('[WindowFinder] AppleScript 结果:', result);
      
      // 解析结果格式: "{x, y, width, height}"
      const match = result.match(/\\{(-?\\d+),\\s*(-?\\d+),\\s*(\\d+),\\s*(\\d+)\\}/);
      if (match) {
        const x = parseInt(match[1], 10);
        const y = parseInt(match[2], 10);
        const width = parseInt(match[3], 10);
        const height = parseInt(match[4], 10);
        
        return { x, y, width, height };
      }
      
      return null;
    } catch (error) {
      console.error('[WindowFinder] AppleScript 查找窗口失败:', error);
      return null;
    }
  }

  /**
   * 查找 POKERIST 游戏窗口
   * 尝试多种方法定位游戏窗口
   */
  async findPokeristWindow(): Promise<Electron.Rectangle | null> {
    // 方法1: 尝试通过窗口标题查找（macOS）
    if (process.platform === 'darwin') {
      // 尝试多个可能的窗口标题
      const possibleTitles = ['POKERIST', 'Pokerist', 'pokerist', 'Poker'];
      
      for (const title of possibleTitles) {
        const window = await this.findWindowByTitleMacOS(title);
        if (window && window.width > 0 && window.height > 0) {
          console.log(`[WindowFinder] 找到窗口: ${title}`, window);
          return window;
        }
      }
    }

    // 方法2: 使用截图分析（需要实现图像识别）
    const window = await this.findGameWindowByScreenshot();
    if (window) {
      return window;
    }

    // 方法3: 返回主显示器的中心区域（作为默认值）
    // 这是最安全的后备方案
    const primaryDisplay = screen.getPrimaryDisplay();
    const defaultBounds = {
      x: Math.floor(primaryDisplay.bounds.width / 4),
      y: Math.floor(primaryDisplay.bounds.height / 4),
      width: Math.floor(primaryDisplay.bounds.width / 2),
      height: Math.floor(primaryDisplay.bounds.height / 2),
    };
    
    console.log('[WindowFinder] 使用默认窗口位置:', defaultBounds);
    return defaultBounds;
  }

  /**
   * 智能定位覆盖层位置
   * 自动检测最佳位置（左侧或右侧有更多空间）
   */
  getBestOverlayPosition(
    gameWindowBounds: Electron.Rectangle,
    overlayWidth: number = 400
  ): { x: number; y: number; side: 'left' | 'right' } {
    const display = screen.getPrimaryDisplay();
    const screenWidth = display.bounds.width;
    
    // 检查左侧空间
    const leftSpace = gameWindowBounds.x;
    // 检查右侧空间
    const rightSpace = screenWidth - (gameWindowBounds.x + gameWindowBounds.width);
    
    let x: number;
    let side: 'left' | 'right';
    
    if (rightSpace >= overlayWidth) {
      // 右侧有足够空间
      side = 'right';
      x = gameWindowBounds.x + gameWindowBounds.width;
    } else if (leftSpace >= overlayWidth) {
      // 左侧有足够空间
      side = 'left';
      x = gameWindowBounds.x - overlayWidth;
    } else {
      // 两侧空间都不足，选择空间更大的一侧
      if (rightSpace > leftSpace) {
        side = 'right';
        x = gameWindowBounds.x + gameWindowBounds.width;
      } else {
        side = 'left';
        x = Math.max(0, gameWindowBounds.x - overlayWidth);
      }
    }
    
    // 确保在屏幕内
    x = Math.max(0, Math.min(x, screenWidth - overlayWidth));
    
    return { x, y: gameWindowBounds.y, side };
  }
}

