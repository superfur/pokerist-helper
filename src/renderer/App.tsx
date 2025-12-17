import React, { useEffect, useState } from 'react';
import { ControlPanel } from './components/ControlPanel';
import { TableDisplay } from './components/TableDisplay';
import { AnalysisPanel } from './components/AnalysisPanel';
import { StatusBar } from './components/StatusBar';
import { useTableMonitor } from './hooks/useTableMonitor';

const App: React.FC = () => {
  const [isElectronReady, setIsElectronReady] = useState(false);
  const [apiLoadError, setApiLoadError] = useState<string | null>(null);

  useEffect(() => {
    // 检查 electronAPI 是否可用
    let retryCount = 0;
    const maxRetries = 50; // 最多重试 5 秒
    
    const checkElectronAPI = () => {
      // 使用类型断言检查 window.electronAPI
      const electronAPI = (window as any).electronAPI;
      
      if (electronAPI) {
        console.log('[Renderer] electronAPI 已加载');
        setIsElectronReady(true);
        setApiLoadError(null);
      } else {
        retryCount++;
        if (retryCount < maxRetries) {
          // 延迟重试
          setTimeout(checkElectronAPI, 100);
        } else {
          console.error('[Renderer] electronAPI 加载超时');
          setApiLoadError('Electron API 加载失败。请检查 preload 脚本是否正确编译和加载。');
          // 即使失败也继续渲染，让用户能看到错误信息
          setIsElectronReady(false);
        }
      }
    };
    
    checkElectronAPI();
  }, []);

  const {
    isMonitoring,
    tableState,
    analysis,
    error,
    startMonitoring,
    stopMonitoring,
    captureOnce,
  } = useTableMonitor();

  // 如果还在加载中，显示加载界面
  if (!isElectronReady && !apiLoadError) {
    return (
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100vh',
        flexDirection: 'column',
        gap: '1rem',
        backgroundColor: '#16213e',
        color: '#eee'
      }}>
        <p>正在加载 Electron API...</p>
        <p style={{ fontSize: '0.875rem', color: '#888' }}>
          如果长时间未响应，请检查控制台错误信息
        </p>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>POKERIST 德州扑克辅助工具</h1>
        <StatusBar
          isMonitoring={isMonitoring}
          lastUpdate={tableState ? new Date() : null}
          error={error || apiLoadError || null}
        />
      </header>
      
      {apiLoadError && (
        <div style={{
          backgroundColor: '#e74c3c',
          color: '#fff',
          padding: '1rem',
          margin: '1rem',
          borderRadius: '6px',
          textAlign: 'center'
        }}>
          <strong>警告：</strong> {apiLoadError}
          <br />
          <span style={{ fontSize: '0.875rem' }}>
            请检查主进程是否正在运行，并确保已运行 <code>npm run dev:main</code>
          </span>
        </div>
      )}

      <main className="app-main">
        <div className="app-sidebar">
          <ControlPanel
            isMonitoring={isMonitoring}
            onStart={startMonitoring}
            onStop={stopMonitoring}
            onCapture={captureOnce}
          />
          
          <div className="overlay-controls" style={{ marginTop: '1rem', padding: '1rem', background: 'rgba(255,255,255,0.05)', borderRadius: '6px' }}>
            <h3 style={{ marginBottom: '0.75rem', fontSize: '1rem', color: '#fff' }}>覆盖层控制</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <button
                className="btn btn-primary"
                onClick={async () => {
                  const electronAPI = (window as any).electronAPI;
                  if (electronAPI) {
                    try {
                      // 尝试自动查找游戏窗口，如果找不到则使用主窗口
                      await electronAPI.overlayShow();
                      console.log('覆盖层已显示');
                    } catch (error) {
                      console.error('显示覆盖层失败:', error);
                    }
                  }
                }}
              >
                显示覆盖层
              </button>
              <button
                className="btn btn-secondary"
                onClick={async () => {
                  const electronAPI = (window as any).electronAPI;
                  if (electronAPI) {
                    await electronAPI.overlayHide();
                  }
                }}
              >
                隐藏覆盖层
              </button>
            </div>
          </div>
        </div>

        <div className="app-content">
          <TableDisplay tableState={tableState} />
          <AnalysisPanel analysis={analysis} />
        </div>
      </main>
    </div>
  );
};

export default App;

