import { useState, useEffect, useCallback, useRef } from 'react';
import type { TableState, GTOAnalysis } from '../types/electron';

export const useTableMonitor = () => {
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [tableState, setTableState] = useState<TableState | null>(null);
  const [analysis, setAnalysis] = useState<GTOAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const isProcessingRef = useRef(false);

  /**
   * 捕获并分析一次牌桌状态
   */
  const captureAndAnalyze = useCallback(async () => {
    if (isProcessingRef.current) {
      return; // 避免重复处理
    }

    // 检查 electronAPI 是否可用
    const electronAPI = (window as any).electronAPI;
    if (!electronAPI) {
      setError('Electron API 未加载，请确保应用在 Electron 环境中运行');
      console.error('window.electronAPI is undefined');
      return;
    }

    isProcessingRef.current = true;
    setError(null);

    try {
      // 1. 捕获屏幕（返回 ArrayBuffer）
      const electronAPI = (window as any).electronAPI;
      const imageBuffer = await electronAPI.captureScreen();
      
      // 2. 解析牌桌状态
      const state = await electronAPI.parseTableState(imageBuffer);
      setTableState(state);

      // 3. 执行 GTO 分析
      if (state) {
        const gtoAnalysis = await electronAPI.analyzeGTO(state);
        setAnalysis(gtoAnalysis);
        
        // 确保覆盖层显示（如果有识别结果）
        if (state.heroCards.length > 0 || state.communityCards.length > 0 || state.pot > 0) {
          try {
            await electronAPI.overlayShow();
          } catch (error) {
            console.error('显示覆盖层失败:', error);
          }
        }
      }
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : '未知错误';
      setError(errorMessage);
      console.error('监控出错:', err);
    } finally {
      isProcessingRef.current = false;
    }
  }, []);

  /**
   * 开始监控
   */
  const startMonitoring = useCallback(() => {
    if (isMonitoring) {
      return;
    }

    setIsMonitoring(true);
    setError(null);

    // 立即执行一次
    captureAndAnalyze();

    // 每 2 秒执行一次（可根据需要调整）
    intervalRef.current = setInterval(() => {
      captureAndAnalyze();
    }, 2000);
  }, [isMonitoring, captureAndAnalyze]);

  /**
   * 停止监控
   */
  const stopMonitoring = useCallback(() => {
    setIsMonitoring(false);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  /**
   * 单次捕获
   */
  const captureOnce = useCallback(() => {
    captureAndAnalyze();
  }, [captureAndAnalyze]);

  // 清理
  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  return {
    isMonitoring,
    tableState,
    analysis,
    error,
    startMonitoring,
    stopMonitoring,
    captureOnce,
  };
};

