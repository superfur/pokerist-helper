import sharp from 'sharp';

/**
 * 模板匹配器
 * 用于通过图像相似度匹配识别扑克牌
 * 比 OCR 更准确，但需要预先准备模板图像
 */
export class TemplateMatcher {
  /**
   * 计算两张图像的相似度（使用结构相似性指数 SSIM 简化版）
   * @param image1 图像1的 Buffer
   * @param image2 图像2的 Buffer
   * @returns 相似度 (0-1)
   */
  async calculateSimilarity(image1: Buffer, image2: Buffer): Promise<number> {
    try {
      // 将图像调整为相同尺寸并转为灰度
      const size = 100; // 标准尺寸
      
      const img1Processed = await sharp(image1)
        .greyscale()
        .resize(size, size, { fit: 'fill' })
        .normalize()
        .raw()
        .toBuffer();
      
      const img2Processed = await sharp(image2)
        .greyscale()
        .resize(size, size, { fit: 'fill' })
        .normalize()
        .raw()
        .toBuffer();
      
      // 计算均方误差 (MSE)
      let mse = 0;
      for (let i = 0; i < img1Processed.length; i++) {
        const diff = img1Processed[i] - img2Processed[i];
        mse += diff * diff;
      }
      mse /= img1Processed.length;
      
      // 转换为相似度 (MSE 越小，相似度越高)
      const maxMSE = 255 * 255;
      const similarity = 1 - (mse / maxMSE);
      
      return Math.max(0, Math.min(1, similarity));
    } catch (error) {
      console.error('[TemplateMatcher] 计算相似度失败:', error);
      return 0;
    }
  }

  /**
   * 使用直方图比较法计算相似度（更快）
   */
  async calculateHistogramSimilarity(image1: Buffer, image2: Buffer): Promise<number> {
    try {
      const size = 64;
      
      // 计算直方图
      const hist1 = await this.calculateHistogram(image1, size);
      const hist2 = await this.calculateHistogram(image2, size);
      
      // 计算直方图相关性（Bhattacharyya 系数）
      let correlation = 0;
      let sum1 = 0;
      let sum2 = 0;
      
      for (let i = 0; i < hist1.length; i++) {
        correlation += Math.sqrt(hist1[i] * hist2[i]);
        sum1 += hist1[i];
        sum2 += hist2[i];
      }
      
      // 归一化
      if (sum1 > 0 && sum2 > 0) {
        correlation /= Math.sqrt(sum1 * sum2);
      }
      
      return correlation;
    } catch (error) {
      console.error('[TemplateMatcher] 直方图相似度计算失败:', error);
      return 0;
    }
  }

  /**
   * 计算图像的直方图
   */
  private async calculateHistogram(image: Buffer, bins: number): Promise<number[]> {
    const histogram = new Array(bins).fill(0);
    
    const { data } = await sharp(image)
      .greyscale()
      .resize(64, 64, { fit: 'fill' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    
    for (let i = 0; i < data.length; i++) {
      const bin = Math.floor((data[i] / 256) * bins);
      histogram[Math.min(bin, bins - 1)]++;
    }
    
    return histogram;
  }

  /**
   * 在多个模板中查找最佳匹配
   * @param targetImage 目标图像
   * @param templates 模板数组 { name: string, image: Buffer }
   * @param threshold 相似度阈值（默认 0.7）
   * @returns 最佳匹配的模板名称，如果没有达到阈值则返回 null
   */
  async findBestMatch(
    targetImage: Buffer,
    templates: Array<{ name: string; image: Buffer }>,
    threshold: number = 0.7
  ): Promise<string | null> {
    let bestMatch: { name: string; similarity: number } | null = null;

    for (const template of templates) {
      const similarity = await this.calculateHistogramSimilarity(
        targetImage,
        template.image
      );
      
      if (similarity > threshold && (!bestMatch || similarity > bestMatch.similarity)) {
        bestMatch = { name: template.name, similarity };
      }
    }

    if (bestMatch) {
      console.log(`[TemplateMatcher] 最佳匹配: ${bestMatch.name} (相似度: ${(bestMatch.similarity * 100).toFixed(1)}%)`);
      return bestMatch.name;
    }

    return null;
  }

  /**
   * 预处理图像以便模板匹配
   */
  async preprocessForMatching(image: Buffer): Promise<Buffer> {
    return sharp(image)
      .greyscale()
      .normalize()
      .sharpen()
      .toBuffer();
  }
}

