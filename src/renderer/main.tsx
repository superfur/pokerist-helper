import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/index.css';

console.log('[Renderer] React 应用开始加载...');

const rootElement = document.getElementById('root');

if (!rootElement) {
  console.error('[Renderer] 找不到 root 元素！');
  throw new Error('找不到 #root 元素');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

console.log('[Renderer] React 应用已挂载');

