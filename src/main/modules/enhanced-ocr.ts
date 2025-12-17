import sharp from 'sharp';
import { createWorker } from 'tesseract.js';

/**
 * 增强的 OCR 识别器
 * 使用多种策略提高识别准确率
 */
export class EnhancedOCR {
  private ocrWorker: any = null;

  constructor() {
    this.initOCR();
  }

  /**
   * 初始化 OCR 工作器
   */
  private async initOCR() {
    try {
      this.ocrWorker = await createWorker('eng', 1, {
        logger: (m: any) => {
          if (m.status === 'recognizing text') {
            console.log(`[EnhancedOCR] OCR 进度: ${Math.round(m.progress * 100)}%`);
          }
        },
      });
      
      console.log('[EnhancedOCR] OCR 工作器初始化成功');
    } catch (error) {
      console.error('[EnhancedOCR] OCR 初始化失败:', error);
    }
  }

  /**
   * 多策略识别文本
   * 尝试多种预处理方法，返回最佳结果
   */
  async recognizeMultiStrategy(
    imageBuffer: Buffer,
    whitelist: string = 'A234567890JQK',
    options: {
      region?: { left: number; top: number; width: number; height: number };
      regions?: Array<{ left: number; top: number; width: number; height: number }>;
      strategies?: string[];
    } = {}
  ): Promise<{ text: string; confidence: number; method: string } | null> {
    if (!this.ocrWorker) {
      await this.initOCR();
      if (!this.ocrWorker) {
        return null;
      }
    }

    const strategies = options.strategies || [
      'high-contrast',
      'enhanced-brightness',
      'sharp-binary',
      'smooth-normalize',
      'edge-enhanced',
    ];

    const results: Array<{ text: string; confidence: number; method: string }> = [];

    // 如果指定了多个区域，尝试每个区域
    if (options.regions && options.regions.length > 0) {
      const regionResults: Array<{ text: string; confidence: number; method: string }> = [];
      
      for (const region of options.regions) {
        const regionOptions = {
          ...options,
          region,
        };
        delete (regionOptions as any).regions; // 移除 regions 避免递归
        
        const regionResult = await this.recognizeMultiStrategy(imageBuffer, whitelist, regionOptions);
        
        if (regionResult) {
          regionResults.push(regionResult);
        }
      }
      
      if (regionResults.length > 0) {
        regionResults.sort((a, b) => b.confidence - a.confidence);
        return regionResults[0];
      }
    }

    // 提取区域（如果指定）
    let baseImage = imageBuffer;
    if (options.region) {
      const metadata = await sharp(imageBuffer).metadata();
      const imgWidth = metadata.width || 0;
      const imgHeight = metadata.height || 0;
      
      baseImage = await sharp(imageBuffer)
        .extract({
          left: Math.min(options.region.left, imgWidth - 1),
          top: Math.min(options.region.top, imgHeight - 1),
          width: Math.min(options.region.width, imgWidth - options.region.left),
          height: Math.min(options.region.height, imgHeight - options.region.top),
        })
        .toBuffer();
    }

    // 尝试每种策略
    for (const strategy of strategies) {
      try {
        const processed = await this.applyStrategy(baseImage, strategy);
        const result = await this.recognizeWithConfig(processed, whitelist, strategy);
        
        if (result && result.text.trim() && result.confidence > 30) {
          results.push(result);
          console.log(`[EnhancedOCR] 策略 "${strategy}" 识别结果: "${result.text}" (置信度: ${result.confidence.toFixed(1)}%)`);
        }
      } catch (error) {
        console.warn(`[EnhancedOCR] 策略 "${strategy}" 失败:`, error);
      }
    }

    // 选择最佳结果（最高置信度，或者最常见的结果）
    if (results.length === 0) {
      return null;
    }

    // 按置信度排序
    results.sort((a, b) => b.confidence - a.confidence);

    // 如果多个结果相同，选择置信度最高的
    const bestResult = results[0];
    const sameResults = results.filter(r => r.text.trim() === bestResult.text.trim());
    
    if (sameResults.length > 1) {
      // 多个策略得到相同结果，使用平均置信度
      const avgConfidence = sameResults.reduce((sum, r) => sum + r.confidence, 0) / sameResults.length;
      console.log(`[EnhancedOCR] 多个策略识别到相同结果 "${bestResult.text}"，平均置信度: ${avgConfidence.toFixed(1)}%`);
      return {
        text: bestResult.text,
        confidence: avgConfidence,
        method: sameResults.map(r => r.method).join('+'),
      };
    }

    return bestResult;
  }

  /**
   * 应用预处理策略
   */
  private async applyStrategy(imageBuffer: Buffer, strategy: string): Promise<Buffer> {
    const metadata = await sharp(imageBuffer).metadata();
    const width = metadata.width || 0;
    const height = metadata.height || 0;
    const scale = 4; // 放大倍数

    let pipeline = sharp(imageBuffer).greyscale();

    switch (strategy) {
      case 'high-contrast':
        // 高对比度模式
        pipeline = pipeline
          .normalize({ lower: 5, upper: 95 })
          .modulate({ brightness: 1.1, saturation: 0 })
          .sharpen({ sigma: 1.2, m1: 2, m2: 1, x1: 1, y2: 10, y3: 20 });
        break;

      case 'enhanced-brightness':
        // 增强亮度模式
        pipeline = pipeline
          .normalize({ lower: 10, upper: 100 })
          .modulate({ brightness: 1.3, saturation: 0 })
          .linear(1.2, -(128 * 0.2));
        break;

      case 'sharp-binary':
        // 锐化 + 二值化
        pipeline = pipeline
          .normalize()
          .sharpen({ sigma: 1.5, m1: 3, m2: 2, x1: 1, y2: 15, y3: 25 })
          .threshold(140, { grayscale: true });
        break;

      case 'smooth-normalize':
        // 平滑 + 标准化
        pipeline = pipeline
          .blur(0.5)
          .normalize({ lower: 15, upper: 85 })
          .sharpen({ sigma: 0.8, m1: 1, m2: 1, x1: 1, y2: 5, y3: 10 });
        break;

      case 'edge-enhanced':
        // 边缘增强
        pipeline = pipeline
          .normalize()
          .convolve({
            width: 3,
            height: 3,
            kernel: [-1, -1, -1, -1, 9, -1, -1, -1, -1], // 锐化内核
          })
          .threshold(128, { grayscale: true });
        break;

      default:
        // 默认：基础处理
        pipeline = pipeline.normalize().sharpen();
    }

    // 放大提高分辨率
    return pipeline
      .resize({
        width: Math.floor(width * scale),
        height: Math.floor(height * scale),
        kernel: 'lanczos3',
      })
      .toBuffer();
  }

  /**
   * 使用指定配置进行 OCR 识别
   */
  private async recognizeWithConfig(
    imageBuffer: Buffer,
    whitelist: string,
    strategyName: string
  ): Promise<{ text: string; confidence: number; method: string } | null> {
    try {
      // 尝试不同的 PSM 模式
      const psmModes = ['8', '7', '6', '13']; // 8=单词, 7=单行, 6=单块, 13=原始行

      for (const psm of psmModes) {
        try {
          await this.ocrWorker.setParameters({
            tessedit_pageseg_mode: psm,
            tessedit_char_whitelist: whitelist,
            tessedit_enable_dict_correction: '0',
            classify_bln_numeric_mode: whitelist.includes('0') ? '1' : '0',
            tessedit_min_char_height: '10',
            tessedit_min_char_width: '10',
          });

          const { data } = await this.ocrWorker.recognize(imageBuffer);
          
          if (data.text.trim()) {
            // 计算平均置信度
            let avgConfidence = 0;
            if (data.words && data.words.length > 0) {
              const confidences = data.words
                .map((w: any) => w.confidence || 0)
                .filter((c: number) => c > 0);
              
              if (confidences.length > 0) {
                avgConfidence = confidences.reduce((sum: number, c: number) => sum + c, 0) / confidences.length;
              }
            }

            return {
              text: data.text.trim(),
              confidence: avgConfidence || 50, // 如果没有置信度信息，默认 50
              method: `${strategyName}-psm${psm}`,
            };
          }
        } catch (error) {
          // 继续尝试下一个 PSM 模式
          continue;
        }
      }

      return null;
    } catch (error) {
      console.error(`[EnhancedOCR] 识别失败 (${strategyName}):`, error);
      return null;
    }
  }

  /**
   * 多区域识别
   * 尝试多个不同的区域来识别文本
   */
  async recognizeMultiRegion(
    imageBuffer: Buffer,
    whitelist: string,
    baseRegions: Array<{ left: number; top: number; width: number; height: number }>
  ): Promise<{ text: string; confidence: number; region: string } | null> {
    const results: Array<{ text: string; confidence: number; region: string }> = [];

    for (const region of baseRegions) {
      const result = await this.recognizeMultiStrategy(imageBuffer, whitelist, { region });
      
      if (result) {
        results.push({
          text: result.text,
          confidence: result.confidence,
          region: `x${region.left}-y${region.top}-w${region.width}-h${region.height}`,
        });
      }
    }

    if (results.length === 0) {
      return null;
    }

    // 选择最佳结果
    results.sort((a, b) => b.confidence - a.confidence);
    return results[0];
  }

  /**
   * 清理资源
   */
  async terminate() {
    if (this.ocrWorker) {
      await this.ocrWorker.terminate();
      this.ocrWorker = null;
    }
  }
}

