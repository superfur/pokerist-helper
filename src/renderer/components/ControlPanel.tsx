import React from 'react';

interface ControlPanelProps {
  isMonitoring: boolean;
  onStart: () => void;
  onStop: () => void;
  onCapture: () => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  isMonitoring,
  onStart,
  onStop,
  onCapture,
}) => {
  return (
    <div className="control-panel">
      <h2>控制面板</h2>
      
      <div className="control-buttons">
        {!isMonitoring ? (
          <button
            className="btn btn-primary"
            onClick={onStart}
          >
            开始监控
          </button>
        ) : (
          <button
            className="btn btn-danger"
            onClick={onStop}
          >
            停止监控
          </button>
        )}
        
        <button
          className="btn btn-secondary"
          onClick={onCapture}
          disabled={isMonitoring}
        >
          单次捕获
        </button>
      </div>

      <div className="control-info">
        <p>
          使用说明：
          <br />
          1. 打开 POKERIST 游戏窗口
          <br />
          2. 点击"开始监控"进行实时分析
          <br />
          3. 程序会自动捕获屏幕并分析
        </p>
      </div>

      <div className="settings-section">
        <h3>设置</h3>
        <label>
          <input type="checkbox" />
          自动建议最优行动
        </label>
        <label>
          <input type="checkbox" />
          显示范围建议
        </label>
      </div>
    </div>
  );
};

