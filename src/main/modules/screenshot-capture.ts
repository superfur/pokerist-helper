import { desktopCapturer, screen } from 'electron';
import { nativeImage } from 'electron';

/**
 * 屏幕截图捕获模块
 * 用于捕获指定区域的屏幕内容
 */
export class ScreenshotCapture {
  /**
   * 捕获屏幕截图
   * @param bounds 可选，指定捕获区域，如果不提供则捕获整个屏幕
   * @returns 图片的 Buffer
   */
  async capture(bounds?: Electron.Rectangle): Promise<Buffer> {
    try {
      const primaryDisplay = screen.getPrimaryDisplay();

      // 使用 desktopCapturer API 获取屏幕截图
      // 注意：desktopCapturer 需要从 BrowserWindow.webContents 调用才能正常工作
      // 但我们可以在这里尝试，如果失败会抛出错误
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: primaryDisplay.size,
      });

      if (sources.length === 0) {
        throw new Error(
          '无法获取屏幕源。\n' +
          '请确保已授予屏幕录制权限：\n' +
          '1. 打开"系统设置" > "隐私与安全性" > "屏幕录制"\n' +
          '2. 在开发模式下，请勾选"终端"（或运行应用的进程）\n' +
          '3. 重启应用后重试\n' +
          '详细说明请查看 PERMISSIONS.md 文件'
        );
      }

      // 获取主屏幕源
      const primarySource = sources.find(
        (source) => source.display_id === primaryDisplay.id.toString()
      ) || sources[0];

      if (!primarySource || !primarySource.thumbnail) {
        throw new Error('无法获取屏幕缩略图');
      }

      // 获取截图
      const thumbnail = primarySource.thumbnail;
      
      // 如果需要裁剪特定区域
      if (bounds && (
        bounds.x !== 0 || 
        bounds.y !== 0 || 
        bounds.width !== primaryDisplay.size.width || 
        bounds.height !== primaryDisplay.size.height
      )) {
        // 裁剪图像
        const image = nativeImage.createFromDataURL(thumbnail.toDataURL());
        const cropped = image.crop({
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
        });
        return cropped.toPNG();
      }

      return thumbnail.toPNG();
    } catch (error) {
      console.error('截图捕获失败:', error);
      throw new Error(`截图失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 捕获指定窗口区域的截图（需要窗口位置信息）
   * @param windowBounds 窗口边界
   * @param captureBounds 相对于窗口的捕获区域
   */
  async captureWindowArea(
    windowBounds: Electron.Rectangle,
    captureBounds: Electron.Rectangle
  ): Promise<Buffer> {
    const absoluteBounds = {
      x: windowBounds.x + captureBounds.x,
      y: windowBounds.y + captureBounds.y,
      width: captureBounds.width,
      height: captureBounds.height,
    };

    return this.capture(absoluteBounds);
  }

  /**
   * 将 Buffer 转换为 Base64 字符串
   */
  bufferToBase64(buffer: Buffer): string {
    return buffer.toString('base64');
  }
}

