import React from 'react';

interface StatusBarProps {
  isMonitoring: boolean;
  lastUpdate: Date | null;
  error: string | null;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  isMonitoring,
  lastUpdate,
  error,
}) => {
  const formatTime = (date: Date | null) => {
    if (!date) return '--:--:--';
    return date.toLocaleTimeString('zh-CN');
  };

  return (
    <div className="status-bar">
      <div className="status-indicator">
        <span
          className={`status-dot ${isMonitoring ? 'active' : 'inactive'}`}
        />
        <span>{isMonitoring ? '监控中' : '已停止'}</span>
      </div>

      <div className="status-time">
        最后更新: {formatTime(lastUpdate)}
      </div>

      {error && (
        <div className="status-error">
          错误: {error}
        </div>
      )}
    </div>
  );
};

