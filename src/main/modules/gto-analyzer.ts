import type { TableState, GTOAnalysis, Card } from '../types';

/**
 * GTO 分析器
 * 基于博弈论最优策略进行牌局分析
 */
export class GTOAnalyzer {
  /**
   * 执行 GTO 分析
   * @param tableState 当前牌桌状态
   * @returns GTO 分析结果
   */
  async analyze(tableState: TableState): Promise<GTOAnalysis> {
    try {
      // 计算胜率
      const equity = this.calculateEquity(
        tableState.heroCards,
        tableState.communityCards,
        tableState.players.length
      );

      // 计算底池赔率
      const potOdds = this.calculatePotOdds(tableState);

      // 计算期望价值
      const ev = this.calculateEV(tableState, equity, potOdds);

      // 生成建议
      const recommendation = this.generateRecommendation(
        tableState,
        equity,
        potOdds,
        ev
      );

      // 计算范围
      const ranges = this.calculateRanges(tableState, equity);

      // 生成说明
      const explanation = this.generateExplanation(
        recommendation,
        equity,
        potOdds,
        ev,
        tableState
      );

      return {
        recommendation,
        confidence: this.calculateConfidence(equity, potOdds),
        ev,
        ranges,
        equity,
        potOdds,
        explanation,
      };
    } catch (error) {
      console.error('GTO 分析失败:', error);
      throw error;
    }
  }

  /**
   * 计算胜率（Equity）
   * 简化实现，实际应该使用 Monte Carlo 模拟或查表
   */
  private calculateEquity(
    heroCards: Card[],
    communityCards: Card[],
    playerCount: number
  ): number {
    if (heroCards.length < 2) {
      return 0;
    }

    // 简化的胜率计算
    // 实际应该使用更精确的算法（如 Monte Carlo 模拟）
    const cardStrength = this.estimateHandStrength(heroCards, communityCards);
    
    // 根据对手数量调整胜率
    const baseEquity = cardStrength;
    const adjustment = Math.pow(0.8, playerCount - 1); // 对手越多，胜率越低
    
    return Math.max(0, Math.min(1, baseEquity * adjustment));
  }

  /**
   * 估算手牌强度
   */
  private estimateHandStrength(
    heroCards: Card[],
    communityCards: Card[]
  ): number {
    // 简化实现，根据手牌和公共牌估算强度
    // 实际应该使用完整的手牌评估算法
    
    const allCards = [...heroCards, ...communityCards];
    
    // 基础评估逻辑（占位符）
    // 实际需要实现完整的手牌评估（对子、两对、三条等）
    
    return 0.5; // 占位符返回值
  }

  /**
   * 计算底池赔率
   */
  private calculatePotOdds(tableState: TableState): number {
    // 底池赔率 = 需要跟注的金额 / (底池 + 需要跟注的金额)
    // 这里需要根据实际下注情况计算
    const pot = tableState.pot;
    const callAmount = tableState.action.amount || 0;
    
    if (callAmount === 0) {
      return 0;
    }
    
    return callAmount / (pot + callAmount);
  }

  /**
   * 计算期望价值（EV）
   */
  private calculateEV(
    tableState: TableState,
    equity: number,
    potOdds: number
  ): number {
    const pot = tableState.pot;
    const callAmount = tableState.action.amount || 0;
    
    // 简化的 EV 计算
    // EV = (equity * pot) - (callAmount)
    const ev = equity * pot - callAmount;
    
    return ev;
  }

  /**
   * 生成行动建议
   */
  private generateRecommendation(
    tableState: TableState,
    equity: number,
    potOdds: number,
    ev: number
  ): GTOAnalysis['recommendation'] {
    // GTO 决策逻辑
    // 简化实现，实际需要更复杂的计算
    
    if (potOdds === 0) {
      // 无人下注，可以 check 或 bet
      return equity > 0.4 ? 'check' : 'fold';
    }
    
    if (equity > potOdds) {
      // 胜率高于底池赔率，应该跟注或加注
      if (ev > tableState.pot * 0.3) {
        return 'raise';
      }
      return 'call';
    } else {
      // 胜率低于底池赔率，通常应该弃牌
      return 'fold';
    }
  }

  /**
   * 计算推荐范围
   */
  private calculateRanges(
    tableState: TableState,
    equity: number
  ): GTOAnalysis['ranges'] {
    // TODO: 实现范围计算
    // 需要根据位置、行动历史等计算推荐范围
    return {
      value: [],
      bluff: [],
      call: [],
    };
  }

  /**
   * 计算置信度
   */
  private calculateConfidence(equity: number, potOdds: number): number {
    // 根据数据完整性和分析结果的确定性计算置信度
    // 简化实现
    return Math.min(1, Math.abs(equity - potOdds) * 2);
  }

  /**
   * 生成分析说明
   */
  private generateExplanation(
    recommendation: GTOAnalysis['recommendation'],
    equity: number,
    potOdds: number,
    ev: number,
    tableState: TableState
  ): string {
    const equityPercent = (equity * 100).toFixed(1);
    const potOddsPercent = (potOdds * 100).toFixed(1);
    
    let explanation = `当前胜率: ${equityPercent}%, 底池赔率: ${potOddsPercent}%, EV: ${ev.toFixed(0)}。`;
    
    switch (recommendation) {
      case 'fold':
        explanation += ` 建议弃牌，因为胜率低于底池赔率。`;
        break;
      case 'call':
        explanation += ` 建议跟注，胜率略高于底池赔率，有正的期望价值。`;
        break;
      case 'raise':
        explanation += ` 建议加注，你有强牌或可以价值下注，期望价值较高。`;
        break;
      case 'check':
        explanation += ` 可以过牌，等待更好的机会。`;
        break;
      case 'allin':
        explanation += ` 建议全押，当前情况适合全押。`;
        break;
    }
    
    return explanation;
  }
}

