import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/overlay.css';
import type { TableState, GTOAnalysis } from './types/electron';

// 确保有 root 元素
const rootElement = document.getElementById('root');
if (!rootElement) {
  const root = document.createElement('div');
  root.id = 'root';
  document.body.appendChild(root);
}

const actionNames: Record<string, string> = {
  fold: '弃牌',
  check: '过牌',
  call: '跟注',
  raise: '加注',
  allin: '全押',
};

const suitSymbols: Record<string, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

const suitColors: Record<string, string> = {
  spades: '#000',
  hearts: '#f00',
  diamonds: '#f00',
  clubs: '#000',
};

function CardDisplay({ card }: { card: { rank: string; suit: string } }) {
  const suitSymbol = suitSymbols[card.suit] || '?';
  const suitColor = suitColors[card.suit] || '#000';

  return (
    <div className="card" style={{ color: suitColor }}>
      <span className="card-rank">{card.rank}</span>
      <span className="card-suit">{suitSymbol}</span>
    </div>
  );
}

function OverlayApp() {
  const [tableState, setTableState] = React.useState<TableState | null>(null);
  const [analysis, setAnalysis] = React.useState<GTOAnalysis | null>(null);

  React.useEffect(() => {
    // 监听来自主进程的数据更新
    const electronAPI = (window as any).electronAPI;
    if (electronAPI && electronAPI.onOverlayContentUpdate) {
      const handleUpdate = (data: { tableState: TableState | null; analysis: GTOAnalysis | null }) => {
        console.log('[Overlay] 收到数据更新:', data);
        setTableState(data.tableState || null);
        setAnalysis(data.analysis || null);
      };
      
      electronAPI.onOverlayContentUpdate(handleUpdate);
      
      // 清理函数
      return () => {
        // 可以在这里移除监听器
      };
    }
  }, []);

  const hasData = tableState || analysis;
  const heroCards = tableState?.heroCards || [];
  const communityCards = tableState?.communityCards || [];
  const pot = tableState?.pot || 0;

  return (
    <div className="overlay-container">
      <div className="overlay-header">
        <h2>POKERIST 辅助</h2>
        <div className="overlay-subtitle">实时分析</div>
      </div>

      {!hasData && (
        <div className="empty-state">
          等待识别数据...
        </div>
      )}

      {hasData && (
        <div className="content">
          {/* 手牌显示 */}
          {heroCards.length > 0 && (
            <div className="section">
              <h3>你的手牌</h3>
              <div className="cards-display">
                {heroCards.map((card, index) => (
                  <CardDisplay key={index} card={card} />
                ))}
              </div>
            </div>
          )}

          {/* 社区牌显示 */}
          {communityCards.length > 0 && (
            <div className="section">
              <h3>社区牌</h3>
              <div className="cards-display">
                {communityCards.map((card, index) => (
                  <CardDisplay key={index} card={card} />
                ))}
              </div>
            </div>
          )}

          {/* 底池 */}
          {pot > 0 && (
            <div className="section">
              <h3>底池</h3>
              <div className="pot-display">{pot.toLocaleString()}</div>
            </div>
          )}

          {/* GTO 分析 */}
          {analysis && (
            <div className="section">
              <h3>GTO 建议</h3>
              <div className="recommendation">
                <div className="recommendation-action">
                  {actionNames[analysis.recommendation] || analysis.recommendation}
                </div>
                <div className="recommendation-confidence">
                  置信度: {Math.round(analysis.confidence * 100)}%
                </div>
              </div>

              <div className="stats-grid">
                <div className="stat-item">
                  <div className="stat-label">胜率 (Equity)</div>
                  <div className="stat-value">{Math.round(analysis.equity * 100)}%</div>
                </div>
                <div className="stat-item">
                  <div className="stat-label">底池赔率</div>
                  <div className="stat-value">{Math.round(analysis.potOdds * 100)}%</div>
                </div>
                <div className="stat-item">
                  <div className="stat-label">期望价值 (EV)</div>
                  <div className="stat-value" style={{ color: analysis.ev > 0 ? '#2ecc71' : '#e74c3c' }}>
                    {analysis.ev > 0 ? '+' : ''}{Math.round(analysis.ev)}
                  </div>
                </div>
              </div>

              {analysis.explanation && (
                <div className="explanation">
                  {analysis.explanation}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const root = document.getElementById('root');
if (root) {
  ReactDOM.createRoot(root).render(<OverlayApp />);
}

