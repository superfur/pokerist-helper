import React from 'react';
import type { TableState, Card } from '../types/electron';

interface TableDisplayProps {
  tableState: TableState | null;
}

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

const CardDisplay: React.FC<{ card: Card }> = ({ card }) => {
  const suitSymbol = suitSymbols[card.suit] || '?';
  const suitColor = suitColors[card.suit] || '#000';
  
  return (
    <div
      className="card"
      style={{ color: suitColor }}
    >
      <span className="card-rank">{card.rank}</span>
      <span className="card-suit">{suitSymbol}</span>
    </div>
  );
};

export const TableDisplay: React.FC<TableDisplayProps> = ({ tableState }) => {
  if (!tableState) {
    return (
      <div className="table-display empty">
        <p>等待捕获牌桌状态...</p>
      </div>
    );
  }

  const streetNames = {
    preflop: '翻牌前',
    flop: '翻牌圈',
    turn: '转牌圈',
    river: '河牌圈',
  };

  return (
    <div className="table-display">
      <div className="table-header">
        <h2>牌桌状态</h2>
        <span className="street-badge">{streetNames[tableState.street]}</span>
      </div>

      <div className="table-info">
        <div className="pot-display">
          <label>底池:</label>
          <span className="pot-amount">
            {tableState.pot.toLocaleString()}
          </span>
        </div>
      </div>

      <div className="community-cards">
        <h3>社区牌</h3>
        <div className="cards-container">
          {tableState.communityCards.length > 0 ? (
            tableState.communityCards.map((card, index) => (
              <CardDisplay key={index} card={card} />
            ))
          ) : (
            <p className="no-cards">暂无社区牌</p>
          )}
        </div>
      </div>

      <div className="hero-cards">
        <h3>你的手牌</h3>
        <div className="cards-container">
          {tableState.heroCards.length > 0 ? (
            tableState.heroCards.map((card, index) => (
              <CardDisplay key={index} card={card} />
            ))
          ) : (
            <p className="no-cards">未识别到手牌</p>
          )}
        </div>
      </div>

      <div className="players-list">
        <h3>玩家信息</h3>
        <div className="players-grid">
          {tableState.players.map((player) => (
            <div
              key={player.position}
              className={`player-item ${player.isActive ? 'active' : ''} ${
                player.isDealer ? 'dealer' : ''
              }`}
            >
              <div className="player-name">{player.name}</div>
              <div className="player-chips">
                {player.chips.toLocaleString()}
              </div>
              {player.isDealer && (
                <span className="dealer-badge">D</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

