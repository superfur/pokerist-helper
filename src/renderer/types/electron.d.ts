/// <reference types="electron" />

export interface Card {
  rank: string; // '2'-'A'
  suit: string; // 'spades', 'hearts', 'diamonds', 'clubs'
}

export interface Player {
  position: number; // 0-8 (9人桌)
  name: string;
  chips: number;
  cards?: Card[]; // 手牌（仅自己的可见）
  isDealer: boolean;
  isActive: boolean;
  isHero: boolean; // 是否为玩家自己
  bet?: number;
}

export interface TableState {
  communityCards: Card[];
  pot: number;
  players: Player[];
  heroCards: Card[];
  street: 'preflop' | 'flop' | 'turn' | 'river';
  action: {
    position: number;
    action: 'fold' | 'check' | 'call' | 'raise' | 'allin';
    amount?: number;
  };
  smallBlind: number;
  bigBlind: number;
}

export interface GTOAnalysis {
  recommendation: 'fold' | 'check' | 'call' | 'raise' | 'allin';
  confidence: number; // 0-1
  ev: number; // 期望价值
  ranges: {
    value: string[]; // 价值下注范围
    bluff: string[]; // 诈唬范围
    call: string[]; // 跟注范围
  };
  equity: number; // 胜率
  potOdds: number; // 底池赔率
  explanation: string; // 分析说明
}

export interface ElectronAPI {
  captureScreen: (bounds?: Electron.Rectangle) => Promise<ArrayBuffer>;
  parseTableState: (imageBuffer: ArrayBuffer) => Promise<TableState>;
  analyzeGTO: (tableState: TableState) => Promise<GTOAnalysis>;
  getScreenBounds: () => Promise<Electron.Rectangle>;
  onWindowMessage: (callback: (message: string) => void) => void;
  // 覆盖层控制
  overlayShow: (targetBounds?: Electron.Rectangle, side?: 'left' | 'right') => Promise<void>;
  overlayHide: () => Promise<void>;
  overlayToggleClickThrough: (enabled: boolean) => Promise<void>;
  overlayUpdatePosition: (bounds: Electron.Rectangle, side: 'left' | 'right') => Promise<void>;
  onOverlayContentUpdate: (callback: (data: { tableState: TableState | null; analysis: GTOAnalysis | null }) => void) => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

