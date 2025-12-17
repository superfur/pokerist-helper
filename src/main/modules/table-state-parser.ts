import sharp from 'sharp';
import { createWorker } from 'tesseract.js';
import * as fs from 'fs';
import * as path from 'path';
import type { Card, Player, TableState } from '../types';
import { TemplateMatcher } from './template-matcher';
import { EnhancedOCR } from './enhanced-ocr';

/**
 * 牌桌状态解析器
 * 使用 OCR 和图像识别技术解析牌桌信息
 */
export class TableStateParser {
  private ocrWorker: any = null;
  private templateMatcher: TemplateMatcher;
  private enhancedOCR: EnhancedOCR;

  constructor() {
    this.initOCR();
    this.templateMatcher = new TemplateMatcher();
    this.enhancedOCR = new EnhancedOCR();
  }

  /**
   * 初始化 OCR 工作器
   */
  private async initOCR() {
    try {
      // 优化 OCR 配置：使用纯英文模式（扑克牌主要是英文）
      // 添加 PSM（页面分割模式）参数以提高识别准确度
      this.ocrWorker = await createWorker('eng', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            console.log(`OCR 进度: ${Math.round(m.progress * 100)}%`);
          }
        },
      });
      
      // 设置 OCR 参数优化
      await this.ocrWorker.setParameters({
        tessedit_pageseg_mode: '8', // PSM_SINGLE_WORD - 单个单词模式
        tessedit_char_whitelist: 'A234567890JQK', // 限制字符集
        tessedit_enable_dict_correction: '0', // 禁用字典纠正（避免误判）
        classify_bln_numeric_mode: '1', // 启用数字模式
      });
      
      console.log('[TableParser] OCR 工作器初始化成功');
    } catch (error) {
      console.error('OCR 初始化失败:', error);
    }
  }

  /**
   * 解析牌桌状态
   * @param imageBuffer 截图 Buffer
   * @returns 解析后的牌桌状态
   */
  async parse(imageBuffer: Buffer): Promise<TableState> {
    try {
      console.log('[TableParser] 开始解析牌桌状态...');
      
      // 保存原始截图用于调试（开发模式）
      if (process.env.NODE_ENV === 'development') {
        await this.saveDebugImage(imageBuffer, 'original');
      }

      // 预处理图像
      const processedImage = await this.preprocessImage(imageBuffer);
      
      if (process.env.NODE_ENV === 'development') {
        await this.saveDebugImage(processedImage, 'processed');
      }

      // 提取关键信息
      console.log('[TableParser] 提取社区牌...');
      const communityCards = await this.extractCommunityCards(processedImage);
      console.log(`[TableParser] 识别到 ${communityCards.length} 张社区牌`);
      
      console.log('[TableParser] 提取底池...');
      const pot = await this.extractPot(processedImage);
      console.log(`[TableParser] 底池: ${pot}`);
      
      console.log('[TableParser] 提取玩家信息...');
      const players = await this.extractPlayers(processedImage);
      console.log(`[TableParser] 识别到 ${players.length} 个玩家`);
      
      console.log('[TableParser] 提取手牌...');
      const heroCards = await this.extractHeroCards(processedImage);
      console.log(`[TableParser] 识别到 ${heroCards.length} 张手牌`);
      
      const street = await this.detectStreet(communityCards);
      console.log(`[TableParser] 当前阶段: ${street}`);

      // 构建状态对象
      const state: TableState = {
        communityCards,
        pot,
        players,
        heroCards,
        street,
        action: {
          position: -1,
          action: 'check',
        },
        smallBlind: 0, // 需要从图像中提取
        bigBlind: 0, // 需要从图像中提取
      };

      return state;
    } catch (error) {
      console.error('解析牌桌状态失败:', error);
      throw error;
    }
  }

  /**
   * 图像预处理（增强对比度、去噪等）
   */
  private async preprocessImage(imageBuffer: Buffer): Promise<Buffer> {
    return sharp(imageBuffer)
      .greyscale() // 转为灰度
      .normalize() // 归一化
      .sharpen() // 锐化
      .toBuffer();
  }

  /**
   * 提取社区牌
   */
  private async extractCommunityCards(image: Buffer): Promise<Card[]> {
    const cards: Card[] = [];
    
    try {
      // 示例：从图像中间区域提取社区牌
      // ⚠️ 注意：这些坐标是硬编码的，需要根据实际游戏界面调整
      // 建议：打开游戏，截图后手动测量并更新这些坐标
      const extractBounds = { left: 400, top: 300, width: 500, height: 150 };
      
      // 检查图像尺寸
      const metadata = await sharp(image).metadata();
      const imageWidth = metadata.width || 0;
      const imageHeight = metadata.height || 0;
      
      console.log(`[TableParser] 图像尺寸: ${imageWidth}x${imageHeight}`);
      console.log(`[TableParser] 社区牌识别区域: x=${extractBounds.left}, y=${extractBounds.top}, w=${extractBounds.width}, h=${extractBounds.height}`);
      
      // 确保区域在图像范围内，如果超出则使用自适应区域
      if (extractBounds.left + extractBounds.width > imageWidth ||
          extractBounds.top + extractBounds.height > imageHeight) {
        console.warn('[TableParser] 社区牌识别区域超出图像范围，尝试使用自适应区域');
        // 使用图像中央区域
        const adaptiveBounds = {
          left: Math.max(0, Math.floor(imageWidth / 2 - 250)),
          top: Math.max(0, Math.floor(imageHeight / 2 - 75)),
          width: Math.min(500, imageWidth),
          height: Math.min(150, imageHeight),
        };
        
        if (adaptiveBounds.left + adaptiveBounds.width > imageWidth ||
            adaptiveBounds.top + adaptiveBounds.height > imageHeight) {
          console.warn('[TableParser] 自适应区域仍然超出范围，跳过社区牌识别');
          return cards;
        }
        
        const communityCardRegion = await sharp(image)
          .extract(adaptiveBounds)
          .toBuffer();
        
        if (process.env.NODE_ENV === 'development') {
          await this.saveDebugImage(communityCardRegion, 'community-cards-region');
        }
        
        // 识别社区牌（可能有 0-5 张）
        const recognizedCards = await this.recognizeCommunityCards(communityCardRegion);
        return recognizedCards;
      }
      
      const communityCardRegion = await sharp(image)
        .extract(extractBounds)
        .toBuffer();

      // 保存识别区域用于调试
      if (process.env.NODE_ENV === 'development') {
        await this.saveDebugImage(communityCardRegion, 'community-cards-region');
      }

      // 识别社区牌（可能有 0-5 张）
      const recognizedCards = await this.recognizeCommunityCards(communityCardRegion);
      return recognizedCards;
    } catch (error) {
      console.error('[TableParser] 提取社区牌失败:', error);
    }
    
    return cards;
  }

  /**
   * 识别社区牌区域中的牌（可能有 0-5 张）
   */
  private async recognizeCommunityCards(cardRegionImage: Buffer): Promise<Card[]> {
    const cards: Card[] = [];
    
    try {
      const metadata = await sharp(cardRegionImage).metadata();
      const regionWidth = metadata.width || 0;
      const regionHeight = metadata.height || 0;
      
      console.log(`[TableParser] 社区牌区域尺寸: ${regionWidth}x${regionHeight}`);
      
      // 假设社区牌横向排列，每张牌宽度大致相等
      // 最多 5 张牌（翻牌、转牌、河牌）
      const maxCards = 5;
      const cardWidth = Math.floor(regionWidth / maxCards) * 0.85; // 每张牌大约占 1/5，留出间距
      const cardHeight = regionHeight;
      const spacing = Math.floor((regionWidth - cardWidth * maxCards) / (maxCards + 1));
      
      console.log(`[TableParser] 单张牌尺寸: ${cardWidth}x${cardHeight}, 间距: ${spacing}`);
      
      // 识别每张牌
      for (let i = 0; i < maxCards; i++) {
        const cardLeft = spacing + i * (cardWidth + spacing);
        
        // 检查是否有牌（通过检测非背景区域）
        const cardBounds = {
          left: Math.floor(cardLeft),
          top: 0,
          width: Math.floor(cardWidth),
          height: cardHeight,
        };
        
        // 提取单张牌区域
        const cardImage = await sharp(cardRegionImage)
          .extract(cardBounds)
          .toBuffer();
        
        // 检查是否为有效牌（不是空白区域）
        if (await this.isValidCard(cardImage)) {
          if (process.env.NODE_ENV === 'development') {
            await this.saveDebugImage(cardImage, `community-card-${i + 1}`);
          }
          
          const card = await this.recognizeCard(cardImage);
          if (card) {
            console.log(`[TableParser] 识别到第 ${i + 1} 张社区牌: ${card.rank}${this.getSuitSymbol(card.suit)}`);
            cards.push(card);
          } else {
            console.warn(`[TableParser] 未能识别第 ${i + 1} 张社区牌`);
          }
        } else {
          // 空白区域，说明没有更多的牌了
          console.log(`[TableParser] 第 ${i + 1} 个位置为空，停止识别`);
          break;
        }
      }
      
      console.log(`[TableParser] 总共识别到 ${cards.length} 张社区牌`);
    } catch (error) {
      console.error('[TableParser] 识别社区牌失败:', error);
    }
    
    return cards;
  }

  /**
   * 检查图像是否为有效的牌（不是空白背景）
   */
  private async isValidCard(cardImage: Buffer): Promise<boolean> {
    try {
      // 分析图像是否包含足够的非背景像素
      const stats = await sharp(cardImage)
        .greyscale()
        .stats();
      
      // 如果图像大部分是单一颜色（背景），可能不是有效牌
      const channels = stats.channels[0];
      const stdDev = channels.stdev; // 标准差
      
      // 如果标准差太小，说明图像颜色很单一，可能是空白背景
      const threshold = 20; // 可调整的阈值
      
      return stdDev > threshold;
    } catch (error) {
      console.error('[TableParser] 检查牌有效性失败:', error);
      return true; // 出错时假设有效，继续尝试识别
    }
  }

  /**
   * 提取底池大小
   */
  private async extractPot(image: Buffer): Promise<number> {
    // TODO: 实现底池识别
    // 从图像中定位底池显示区域，使用 OCR 识别数字
    if (!this.ocrWorker) {
      await this.initOCR();
      if (!this.ocrWorker) {
        console.warn('[TableParser] OCR 工作器未初始化，无法识别底池');
        return 0;
      }
    }

    try {
      // ⚠️ 注意：这些坐标是硬编码的，需要根据实际游戏界面调整
      const extractBounds = { left: 600, top: 400, width: 200, height: 50 };
      
      const metadata = await sharp(image).metadata();
      console.log(`[TableParser] 底池识别区域: x=${extractBounds.left}, y=${extractBounds.top}, w=${extractBounds.width}, h=${extractBounds.height}`);
      
      // 确保区域在图像范围内
      if (extractBounds.left + extractBounds.width > (metadata.width || 0) ||
          extractBounds.top + extractBounds.height > (metadata.height || 0)) {
        console.warn('[TableParser] 底池识别区域超出图像范围，跳过识别');
        return 0;
      }
      
      // 预处理底池区域：增强对比度，便于 OCR 识别
      const potRegion = await sharp(image)
        .extract(extractBounds)
        .greyscale()
        .normalize()
        .sharpen()
        .threshold(128) // 二值化
        .toBuffer();

      // 保存识别区域用于调试
      if (process.env.NODE_ENV === 'development') {
        await this.saveDebugImage(potRegion, 'pot-region');
      }

      console.log('[TableParser] 使用 OCR 识别底池...');
      const { data: { text } } = await this.ocrWorker.recognize(potRegion);
      console.log(`[TableParser] OCR 识别结果: "${text}"`);
      
      // 解析文本，提取数字（支持中文数字格式）
      // 例如："底池: 1.1亿" 或 "110,000,000" 或 "110000000"
      const numberMatch = text.match(/[\d,，.]+/);
      if (numberMatch) {
        const potStr = numberMatch[0].replace(/[,，]/g, '');
        
        // 处理中文单位
        if (text.includes('亿') || text.includes('万')) {
          const num = parseFloat(potStr);
          if (text.includes('亿')) {
            return Math.floor(num * 100000000);
          } else if (text.includes('万')) {
            return Math.floor(num * 10000);
          }
        }
        
        const pot = parseInt(potStr, 10);
        if (!isNaN(pot)) {
          console.log(`[TableParser] 识别到底池: ${pot.toLocaleString()}`);
          return pot;
        }
      }
      
      console.warn('[TableParser] 无法从 OCR 结果中提取底池数字');
    } catch (error) {
      console.error('[TableParser] 底池识别失败:', error);
    }

    return 0;
  }

  /**
   * 提取玩家信息
   */
  private async extractPlayers(_image: Buffer): Promise<Player[]> {
    // TODO: 实现玩家信息提取
    // 需要识别每个位置上的玩家名称、筹码、状态等
    const players: Player[] = [];
    
    console.warn('[TableParser] 玩家信息识别功能尚未实现');
    // 9 人桌的玩家位置坐标需要根据实际界面调整
    // 这里返回空数组作为占位符
    return players;
  }

  /**
   * 提取玩家手牌（仅自己的）
   */
  private async extractHeroCards(image: Buffer): Promise<Card[]> {
    const cards: Card[] = [];
    
    try {
      // ⚠️ 注意：这些坐标是硬编码的，需要根据实际游戏界面调整
      // 手牌通常在底部中央区域，两张牌并排显示
      const extractBounds = { left: 600, top: 700, width: 200, height: 100 };
      
      const metadata = await sharp(image).metadata();
      const imageWidth = metadata.width || 0;
      const imageHeight = metadata.height || 0;
      
      console.log(`[TableParser] 手牌识别区域: x=${extractBounds.left}, y=${extractBounds.top}, w=${extractBounds.width}, h=${extractBounds.height}`);
      console.log(`[TableParser] 图像尺寸: ${imageWidth}x${imageHeight}`);
      
      // 确保区域在图像范围内
      if (extractBounds.left + extractBounds.width > imageWidth ||
          extractBounds.top + extractBounds.height > imageHeight) {
        console.warn('[TableParser] 手牌识别区域超出图像范围，尝试使用自适应区域');
        // 尝试使用底部中央区域（自适应）
        const adaptiveBounds = {
          left: Math.max(0, Math.floor(imageWidth / 2 - 100)),
          top: Math.max(0, imageHeight - 150),
          width: Math.min(200, imageWidth),
          height: Math.min(100, imageHeight),
        };
        console.log(`[TableParser] 使用自适应区域: x=${adaptiveBounds.left}, y=${adaptiveBounds.top}, w=${adaptiveBounds.width}, h=${adaptiveBounds.height}`);
        
        if (adaptiveBounds.left + adaptiveBounds.width > imageWidth ||
            adaptiveBounds.top + adaptiveBounds.height > imageHeight) {
          console.warn('[TableParser] 自适应区域仍然超出范围，跳过手牌识别');
          return cards;
        }
        
        // 使用自适应区域
        const heroCardRegion = await sharp(image)
          .extract(adaptiveBounds)
          .toBuffer();
        
        if (process.env.NODE_ENV === 'development') {
          await this.saveDebugImage(heroCardRegion, 'hero-cards-region');
        }
        
        // 识别手牌
        const recognizedCards = await this.recognizeHeroCards(heroCardRegion);
        return recognizedCards;
      }
      
      // 从底部中央区域提取手牌
      const heroCardRegion = await sharp(image)
        .extract(extractBounds)
        .toBuffer();

      // 保存识别区域用于调试
      if (process.env.NODE_ENV === 'development') {
        await this.saveDebugImage(heroCardRegion, 'hero-cards-region');
      }

      // 识别手牌
      const recognizedCards = await this.recognizeHeroCards(heroCardRegion);
      return recognizedCards;
    } catch (error) {
      console.error('[TableParser] 提取手牌失败:', error);
    }
    
    return cards;
  }

  /**
   * 识别手牌区域中的牌（通常有2张）
   */
  private async recognizeHeroCards(cardRegionImage: Buffer): Promise<Card[]> {
    const cards: Card[] = [];
    
    try {
      const metadata = await sharp(cardRegionImage).metadata();
      const regionWidth = metadata.width || 0;
      const regionHeight = metadata.height || 0;
      
      console.log(`[TableParser] 手牌区域尺寸: ${regionWidth}x${regionHeight}`);
      
      // 假设两张牌并排显示，每张牌大约占一半宽度
      const cardWidth = Math.floor(regionWidth / 2.2); // 稍微小一点，留出间距
      const cardHeight = regionHeight;
      const cardSpacing = Math.floor((regionWidth - cardWidth * 2) / 3); // 卡片间距
      
      console.log(`[TableParser] 单张牌尺寸: ${cardWidth}x${cardHeight}, 间距: ${cardSpacing}`);
      
      // 提取第一张牌
      const card1Bounds = {
        left: cardSpacing,
        top: 0,
        width: cardWidth,
        height: cardHeight,
      };
      
      const card1Image = await sharp(cardRegionImage)
        .extract(card1Bounds)
        .toBuffer();
      
      if (process.env.NODE_ENV === 'development') {
        await this.saveDebugImage(card1Image, 'hero-card-1');
      }
      
      const card1 = await this.recognizeCard(card1Image);
      if (card1) {
        console.log(`[TableParser] 识别到第一张牌: ${card1.rank}${this.getSuitSymbol(card1.suit)}`);
        cards.push(card1);
      } else {
        console.warn('[TableParser] 未能识别第一张牌');
      }
      
      // 提取第二张牌
      const card2Bounds = {
        left: cardSpacing + cardWidth + cardSpacing,
        top: 0,
        width: cardWidth,
        height: cardHeight,
      };
      
      const card2Image = await sharp(cardRegionImage)
        .extract(card2Bounds)
        .toBuffer();
      
      if (process.env.NODE_ENV === 'development') {
        await this.saveDebugImage(card2Image, 'hero-card-2');
      }
      
      const card2 = await this.recognizeCard(card2Image);
      if (card2) {
        console.log(`[TableParser] 识别到第二张牌: ${card2.rank}${this.getSuitSymbol(card2.suit)}`);
        cards.push(card2);
      } else {
        console.warn('[TableParser] 未能识别第二张牌');
      }
      
      console.log(`[TableParser] 总共识别到 ${cards.length} 张手牌`);
    } catch (error) {
      console.error('[TableParser] 识别手牌失败:', error);
    }
    
    return cards;
  }

  /**
   * 检测当前街（翻牌前、翻牌圈、转牌圈、河牌圈）
   */
  private async detectStreet(communityCards: Card[]): Promise<TableState['street']> {
    switch (communityCards.length) {
      case 0:
        return 'preflop';
      case 3:
        return 'flop';
      case 4:
        return 'turn';
      case 5:
        return 'river';
      default:
        return 'preflop';
    }
  }

  /**
   * 识别单张牌（根据牌面图像）
   * 使用颜色识别花色，OCR 识别点数
   */
  private async recognizeCard(cardImage: Buffer): Promise<Card | null> {
    try {
      // 1. 识别花色（通过颜色）
      const suit = await this.recognizeSuit(cardImage);
      if (!suit) {
        console.warn('[TableParser] 无法识别花色');
        return null;
      }
      
      // 2. 识别点数（使用 OCR）
      const rank = await this.recognizeRank(cardImage);
      if (!rank) {
        console.warn('[TableParser] 无法识别点数');
        return null;
      }
      
      return { rank, suit };
    } catch (error) {
      console.error('[TableParser] 识别单张牌失败:', error);
      return null;
    }
  }

  /**
   * 识别牌的花色（通过颜色分析和 OCR）
   * 红色 = hearts(♥) 或 diamonds(♦)
   * 黑色 = spades(♠) 或 clubs(♣)
   */
  private async recognizeSuit(cardImage: Buffer): Promise<string | null> {
    try {
      // 首先尝试使用 OCR 识别花色符号（最准确）
      const suitByOCR = await this.recognizeSuitByOCR(cardImage);
      if (suitByOCR) {
        console.log(`[TableParser] 通过 OCR 识别花色: ${suitByOCR}`);
        return suitByOCR;
      }
      
      // 如果 OCR 失败，使用颜色分析
      const { data, info } = await sharp(cardImage)
        .raw()
        .toBuffer({ resolveWithObject: true });
      
      const width = info.width;
      const height = info.height;
      const channels = info.channels;
      
      // 统计红色和黑色像素
      let redPixels = 0;
      let blackPixels = 0;
      let totalPixels = 0;
      
      // 采样中间区域（通常花色符号在中间）
      const sampleMargin = Math.floor(Math.min(width, height) * 0.2);
      
      for (let y = sampleMargin; y < height - sampleMargin; y++) {
        for (let x = sampleMargin; x < width - sampleMargin; x++) {
          const idx = (y * width + x) * channels;
          
          if (channels >= 3) {
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            
            // 判断是否为红色（红色的 R 值明显大于 G 和 B）
            if (r > 150 && r > g * 1.3 && r > b * 1.3) {
              redPixels++;
            }
            // 判断是否为黑色（RGB 值都很低）
            else if (r < 80 && g < 80 && b < 80) {
              blackPixels++;
            }
          }
          
          totalPixels++;
        }
      }
      
      const redRatio = redPixels / totalPixels;
      const blackRatio = blackPixels / totalPixels;
      
      console.log(`[TableParser] 颜色分析 - 红色: ${(redRatio * 100).toFixed(1)}%, 黑色: ${(blackRatio * 100).toFixed(1)}%`);
      
      // 根据颜色比例判断花色
      if (redRatio > 0.1) {
        // 红色牌，需要进一步区分 hearts 和 diamonds
        // 尝试通过形状特征区分（hearts 更圆润，diamonds 更尖锐）
        // 这里简化处理，返回最常见的心形（后续可以改进）
        console.log('[TableParser] 识别为红色牌，默认为 hearts');
        return 'hearts';
      } else if (blackRatio > 0.2) {
        // 黑色牌，需要进一步区分 spades 和 clubs
        // 尝试通过形状特征区分（spades 更尖锐，clubs 更像三叶草）
        // 这里简化处理，返回最常见的黑桃（后续可以改进）
        console.log('[TableParser] 识别为黑色牌，默认为 spades');
        return 'spades';
      }
      
      console.warn('[TableParser] 无法通过颜色识别花色');
      return null;
    } catch (error) {
      console.error('[TableParser] 识别花色失败:', error);
      return null;
    }
  }

  /**
   * 使用增强 OCR 识别花色符号
   */
  private async recognizeSuitByOCR(cardImage: Buffer): Promise<string | null> {
    try {
      const metadata = await sharp(cardImage).metadata();
      const width = metadata.width || 0;
      const height = metadata.height || 0;

      // 尝试多个区域（中间、左上角、右上角）
      const regions = [
        { left: Math.floor(width * 0.3), top: Math.floor(height * 0.3), width: Math.floor(width * 0.4), height: Math.floor(height * 0.4) }, // 中间区域
        { left: Math.floor(width * 0.25), top: Math.floor(height * 0.25), width: Math.floor(width * 0.5), height: Math.floor(height * 0.5) }, // 稍大中间区域
        { left: 0, top: Math.floor(height * 0.3), width: Math.floor(width * 0.4), height: Math.floor(height * 0.4) }, // 左侧
        { left: Math.floor(width * 0.6), top: Math.floor(height * 0.3), width: Math.floor(width * 0.4), height: Math.floor(height * 0.4) }, // 右侧
      ];

      console.log('[TableParser] 开始多策略 OCR 识别花色...');

      // 使用增强 OCR 多区域识别（尝试所有区域）
      const result = await this.enhancedOCR.recognizeMultiRegion(
        cardImage,
        '', // 不限制字符，允许识别 Unicode 符号
        regions
      );

      if (result) {
        const text = result.text.trim();
        console.log(`[TableParser] 增强 OCR 识别花色文本: "${text}" (置信度: ${result.confidence.toFixed(1)}%)`);
        
        // 检查文本中是否包含花色符号（Unicode 字符）
        const textUpper = text.toUpperCase();
        
        if (text.includes('♥') || text.includes('♡') || textUpper.includes('HEART') || textUpper.includes('H')) {
          return 'hearts';
        } else if (text.includes('♦') || text.includes('♢') || textUpper.includes('DIAMOND') || textUpper.includes('D')) {
          return 'diamonds';
        } else if (text.includes('♠') || text.includes('♤') || textUpper.includes('SPADE') || textUpper.includes('S')) {
          return 'spades';
        } else if (text.includes('♣') || text.includes('♧') || textUpper.includes('CLUB') || textUpper.includes('C')) {
          return 'clubs';
        }
      }

      // 如果增强 OCR 失败，回退到原始方法
      return await this.recognizeSuitByOCRLegacy(cardImage);
    } catch (error) {
      console.error('[TableParser] 增强 OCR 识别花色失败:', error);
      return await this.recognizeSuitByOCRLegacy(cardImage);
    }
  }

  /**
   * 原始的 OCR 识别花色方法（作为备用）
   */
  private async recognizeSuitByOCRLegacy(cardImage: Buffer): Promise<string | null> {
    if (!this.ocrWorker) {
      await this.initOCR();
      if (!this.ocrWorker) {
        return null;
      }
    }

    try {
      // 提取中间区域（花色符号通常在中间）
      const metadata = await sharp(cardImage).metadata();
      const width = metadata.width || 0;
      const height = metadata.height || 0;
      
      const centerRegion = await sharp(cardImage)
        .extract({
          left: Math.floor(width * 0.3),
          top: Math.floor(height * 0.3),
          width: Math.floor(width * 0.4),
          height: Math.floor(height * 0.4),
        })
        .greyscale()
        .normalize()
        .sharpen()
        .resize({ width: width * 2, height: height * 2 }) // 放大提高识别率
        .toBuffer();
      
      if (process.env.NODE_ENV === 'development') {
        await this.saveDebugImage(centerRegion, 'suit-region-legacy');
      }
      
      const { data: { text } } = await this.ocrWorker.recognize(centerRegion);
      
      console.log(`[TableParser] 原始 OCR 识别花色文本: "${text.trim()}"`);
      
      // 检查文本中是否包含花色符号（Unicode 字符）
      const textUpper = text.toUpperCase();
      
      if (text.includes('♥') || text.includes('♡') || textUpper.includes('HEART') || textUpper.includes('H')) {
        return 'hearts';
      } else if (text.includes('♦') || text.includes('♢') || textUpper.includes('DIAMOND') || textUpper.includes('D')) {
        return 'diamonds';
      } else if (text.includes('♠') || text.includes('♤') || textUpper.includes('SPADE') || textUpper.includes('S')) {
        return 'spades';
      } else if (text.includes('♣') || text.includes('♧') || textUpper.includes('CLUB') || textUpper.includes('C')) {
        return 'clubs';
      }
      
      return null;
    } catch (error) {
      console.error('[TableParser] 原始 OCR 识别花色失败:', error);
      return null;
    }
  }

  /**
   * 识别牌的点数（使用 OCR + 备用方法）
   */
  private async recognizeRank(cardImage: Buffer): Promise<string | null> {
    // 方法1: 尝试优化的 OCR
    const ocrResult = await this.recognizeRankByOCR(cardImage);
    if (ocrResult) {
      return ocrResult;
    }

    // 方法2: 尝试基于图像特征的方法
    const featureResult = await this.recognizeRankByFeatures(cardImage);
    if (featureResult) {
      return featureResult;
    }

    console.warn('[TableParser] 所有点数识别方法均失败');
    return null;
  }

  /**
   * 使用增强的 OCR 识别点数（多策略）
   */
  private async recognizeRankByOCR(cardImage: Buffer): Promise<string | null> {
    try {
      const metadata = await sharp(cardImage).metadata();
      const width = metadata.width || 0;
      const height = metadata.height || 0;

      // 尝试多个区域（左上角的不同大小区域）
      const regions = [
        { left: 0, top: 0, width: Math.floor(width * 0.4), height: Math.floor(height * 0.4) }, // 标准区域
        { left: 0, top: 0, width: Math.floor(width * 0.35), height: Math.floor(height * 0.35) }, // 稍小区域
        { left: 0, top: 0, width: Math.floor(width * 0.45), height: Math.floor(height * 0.45) }, // 稍大区域
        { left: Math.floor(width * 0.05), top: Math.floor(height * 0.05), width: Math.floor(width * 0.35), height: Math.floor(height * 0.35) }, // 偏移区域
      ];

      console.log('[TableParser] 开始多策略 OCR 识别点数...');

      // 使用增强 OCR 多区域识别
      const result = await this.enhancedOCR.recognizeMultiRegion(
        cardImage,
        'A234567890JQK',
        regions
      );

      if (result) {
        console.log(`[TableParser] 增强 OCR 识别结果: "${result.text}" (置信度: ${result.confidence.toFixed(1)}%, 区域: ${result.region})`);
        
        const rank = this.parseRank(result.text);
        if (rank && result.confidence >= 50) { // 置信度阈值
          console.log(`[TableParser] 增强 OCR 识别成功: ${rank} (置信度: ${result.confidence.toFixed(1)}%)`);
          return rank;
        } else if (rank) {
          console.warn(`[TableParser] OCR 识别结果置信度过低: ${result.confidence.toFixed(1)}%，结果: ${rank}`);
        }
      }

      // 如果增强 OCR 失败，回退到原始方法
      console.log('[TableParser] 增强 OCR 未成功，尝试原始 OCR 方法...');
      return await this.recognizeRankByOCRLegacy(cardImage);
    } catch (error) {
      console.error('[TableParser] 增强 OCR 识别点数失败:', error);
      // 回退到原始方法
      return await this.recognizeRankByOCRLegacy(cardImage);
    }
  }

  /**
   * 原始的 OCR 识别方法（作为备用）
   */
  private async recognizeRankByOCRLegacy(cardImage: Buffer): Promise<string | null> {
    if (!this.ocrWorker) {
      await this.initOCR();
      if (!this.ocrWorker) {
        return null;
      }
    }

    try {
      const metadata = await sharp(cardImage).metadata();
      const width = metadata.width || 0;
      const height = metadata.height || 0;
      
      // 提取左上角区域（通常点数在这里）
      // 优化预处理：更强的对比度和清晰度
      const rankRegion = await sharp(cardImage)
        .extract({
          left: 0,
          top: 0,
          width: Math.floor(width * 0.4),
          height: Math.floor(height * 0.4),
        })
        .greyscale()
        .normalize({ lower: 0, upper: 100 }) // 更强的对比度
        .sharpen({ sigma: 1.2, m1: 2, m2: 1, x1: 1, y2: 10, y3: 20 })
        .modulate({ brightness: 1.2, saturation: 0 }) // 提高亮度
        .threshold(128) // 二值化
        .resize({ 
          width: Math.floor(width * 0.4 * 4), // 放大 4 倍提高分辨率
          height: Math.floor(height * 0.4 * 4),
          kernel: 'lanczos3' // 使用高质量插值算法
        })
        .toBuffer();
      
      if (process.env.NODE_ENV === 'development') {
        await this.saveDebugImage(rankRegion, 'rank-region-ocr-legacy');
      }
      
      // 使用优化后的 OCR 参数
      await this.ocrWorker.setParameters({
        tessedit_pageseg_mode: '8',
        tessedit_char_whitelist: 'A234567890JQK',
        tessedit_enable_dict_correction: '0',
        classify_bln_numeric_mode: '1',
      });

      const { data: { text, words } } = await this.ocrWorker.recognize(rankRegion);
      
      console.log(`[TableParser] 原始 OCR 识别点数结果: "${text.trim()}"`);
      if (words && words.length > 0) {
        console.log(`[TableParser] 原始 OCR 识别置信度: ${words.map((w: any) => `${w.text}(${(w.confidence || 0).toFixed(1)}%)`).join(', ')}`);
      }
      
      // 解析识别结果
      const rank = this.parseRank(text.trim());
      if (rank) {
        console.log(`[TableParser] 原始 OCR 识别成功: ${rank}`);
        return rank;
      }
      
      return null;
    } catch (error) {
      console.error('[TableParser] 原始 OCR 识别点数失败:', error);
      return null;
    }
  }

  /**
   * 基于图像特征识别点数（备用方法）
   * 通过分析图像区域的特征来识别
   */
  private async recognizeRankByFeatures(cardImage: Buffer): Promise<string | null> {
    try {
      // 提取左上角区域
      const metadata = await sharp(cardImage).metadata();
      const width = metadata.width || 0;
      const height = metadata.height || 0;
      
      const rankRegion = await sharp(cardImage)
        .extract({
          left: 0,
          top: 0,
          width: Math.floor(width * 0.5),
          height: Math.floor(height * 0.5),
        })
        .greyscale()
        .normalize()
        .toBuffer();

      if (process.env.NODE_ENV === 'development') {
        await this.saveDebugImage(rankRegion, 'rank-region-feature');
      }

      // 获取图像统计信息
      const stats = await sharp(rankRegion).stats();
      const channel = stats.channels[0];
      
      // 基于亮度和对比度的简单特征识别
      // 注意：这是简化的方法，准确度有限
      const brightness = channel.mean;
      const contrast = channel.stdev;
      
      console.log(`[TableParser] 图像特征 - 亮度: ${brightness.toFixed(1)}, 对比度: ${contrast.toFixed(1)}`);
      
      // 这里可以添加更复杂的特征识别逻辑
      // 例如：检测特定形状、线条数量等
      
      return null;
    } catch (error) {
      console.error('[TableParser] 特征识别失败:', error);
      return null;
    }
  }

  /**
   * 解析 OCR 识别的文本，转换为标准点数
   */
  private parseRank(text: string): string | null {
    // 清理文本
    const cleaned = text.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    
    // 映射表
    const rankMap: Record<string, string> = {
      'A': 'A',
      'ACE': 'A',
      '1': 'A',
      '2': '2',
      '3': '3',
      '4': '4',
      '5': '5',
      '6': '6',
      '7': '7',
      '8': '8',
      '9': '9',
      '10': '10',
      'T': '10', // 有时 10 被识别为 T
      'J': 'J',
      'JACK': 'J',
      'Q': 'Q',
      'QUEEN': 'Q',
      'K': 'K',
      'KING': 'K',
    };
    
    // 尝试直接匹配
    if (rankMap[cleaned]) {
      return rankMap[cleaned];
    }
    
    // 尝试匹配第一个字符
    if (cleaned.length > 0 && rankMap[cleaned[0]]) {
      return rankMap[cleaned[0]];
    }
    
    // 尝试模糊匹配
    for (const [key, value] of Object.entries(rankMap)) {
      if (cleaned.includes(key)) {
        return value;
      }
    }
    
    return null;
  }

  /**
   * 获取花色符号（用于日志显示）
   */
  private getSuitSymbol(suit: string): string {
    const symbols: Record<string, string> = {
      spades: '♠',
      hearts: '♥',
      diamonds: '♦',
      clubs: '♣',
    };
    return symbols[suit] || '?';
  }

  /**
   * 保存调试图像（仅在开发模式）
   */
  private async saveDebugImage(imageBuffer: Buffer, name: string): Promise<void> {
    if (process.env.NODE_ENV !== 'development') {
      return;
    }

    try {
      const debugDir = path.join(process.cwd(), 'debug-screenshots');
      
      // 创建调试目录
      if (!fs.existsSync(debugDir)) {
        fs.mkdirSync(debugDir, { recursive: true });
      }
      
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `${name}-${timestamp}.png`;
      const filepath = path.join(debugDir, filename);
      
      await sharp(imageBuffer).toFile(filepath);
      console.log(`[TableParser] 调试图像已保存: ${filepath}`);
    } catch (error) {
      console.error(`[TableParser] 保存调试图像失败 (${name}):`, error);
    }
  }

  /**
   * 清理资源
   */
  async cleanup() {
    if (this.ocrWorker) {
      await this.ocrWorker.terminate();
      this.ocrWorker = null;
    }
  }
}

