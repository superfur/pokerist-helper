import React from 'react';
import type { GTOAnalysis } from '../types/electron';

interface AnalysisPanelProps {
  analysis: GTOAnalysis | null;
}

const actionNames: Record<GTOAnalysis['recommendation'], string> = {
  fold: '弃牌',
  check: '过牌',
  call: '跟注',
  raise: '加注',
  allin: '全押',
};

const actionColors: Record<GTOAnalysis['recommendation'], string> = {
  fold: '#e74c3c',
  check: '#3498db',
  call: '#2ecc71',
  raise: '#f39c12',
  allin: '#9b59b6',
};

export const AnalysisPanel: React.FC<AnalysisPanelProps> = ({ analysis }) => {
  if (!analysis) {
    return (
      <div className="analysis-panel empty">
        <p>等待分析结果...</p>
      </div>
    );
  }

  const recommendationColor = actionColors[analysis.recommendation];
  const confidencePercent = (analysis.confidence * 100).toFixed(0);
  const equityPercent = (analysis.equity * 100).toFixed(1);
  const potOddsPercent = (analysis.potOdds * 100).toFixed(1);

  return (
    <div className="analysis-panel">
      <h2>GTO 分析结果</h2>

      <div className="recommendation-section">
        <div
          className="recommendation-badge"
          style={{ backgroundColor: recommendationColor }}
        >
          <div className="recommendation-action">
            {actionNames[analysis.recommendation]}
          </div>
          <div className="recommendation-confidence">
            置信度: {confidencePercent}%
          </div>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-item">
          <label>胜率 (Equity)</label>
          <div className="stat-value">
            {equityPercent}%
          </div>
          <div className="stat-bar">
            <div
              className="stat-bar-fill"
              style={{
                width: `${analysis.equity * 100}%`,
                backgroundColor: '#2ecc71',
              }}
            />
          </div>
        </div>

        <div className="stat-item">
          <label>底池赔率 (Pot Odds)</label>
          <div className="stat-value">
            {potOddsPercent}%
          </div>
          <div className="stat-bar">
            <div
              className="stat-bar-fill"
              style={{
                width: `${analysis.potOdds * 100}%`,
                backgroundColor: '#3498db',
              }}
            />
          </div>
        </div>

        <div className="stat-item">
          <label>期望价值 (EV)</label>
          <div
            className="stat-value"
            style={{
              color: analysis.ev > 0 ? '#2ecc71' : '#e74c3c',
            }}
          >
            {analysis.ev > 0 ? '+' : ''}
            {analysis.ev.toFixed(0)}
          </div>
        </div>
      </div>

      <div className="explanation-section">
        <h3>分析说明</h3>
        <p>{analysis.explanation}</p>
      </div>

      {analysis.ranges && (
        <div className="ranges-section">
          <h3>推荐范围</h3>
          <div className="ranges-grid">
            {analysis.ranges.value.length > 0 && (
              <div className="range-group">
                <label>价值下注范围:</label>
                <div className="range-cards">
                  {analysis.ranges.value.map((card, index) => (
                    <span key={index} className="range-card">
                      {card}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {analysis.ranges.bluff.length > 0 && (
              <div className="range-group">
                <label>诈唬范围:</label>
                <div className="range-cards">
                  {analysis.ranges.bluff.map((card, index) => (
                    <span key={index} className="range-card">
                      {card}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

