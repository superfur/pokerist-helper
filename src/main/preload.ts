import { contextBridge, ipcRenderer } from 'electron';

console.log('[Preload] Preload 脚本开始加载...');

// 检查 contextBridge 是否可用
if (typeof contextBridge !== 'undefined') {
  console.log('[Preload] contextBridge 可用，正在暴露 API...');
  
  // 暴露受保护的方法给渲染进程
  try {
    contextBridge.exposeInMainWorld('electronAPI', {
  captureScreen: async (bounds?: Electron.Rectangle) => {
    // 接收 Uint8Array，转换为 Buffer
    const bufferArray = await ipcRenderer.invoke('capture-screen', bounds);
    // 在渲染进程中，我们需要返回 ArrayBuffer 或 Uint8Array
    // 因为 Buffer 可能在渲染进程中不可用
    return bufferArray instanceof Uint8Array 
      ? bufferArray.buffer 
      : new Uint8Array(bufferArray).buffer;
  },
  parseTableState: (imageBuffer: ArrayBuffer) =>
    ipcRenderer.invoke('parse-table-state', Buffer.from(imageBuffer)),
  analyzeGTO: (tableState: any) =>
    ipcRenderer.invoke('analyze-gto', tableState),
  getScreenBounds: () => ipcRenderer.invoke('get-screen-bounds'),
  onWindowMessage: (callback: (message: string) => void) => {
    ipcRenderer.on('window-message', (_, message) => callback(message));
  },
  // 覆盖层控制
  overlayShow: (targetBounds?: Electron.Rectangle, side?: 'left' | 'right') => 
    ipcRenderer.invoke('overlay-show', targetBounds, side),
  overlayHide: () => ipcRenderer.invoke('overlay-hide'),
  overlayToggleClickThrough: (enabled: boolean) => ipcRenderer.invoke('overlay-toggle-click-through', enabled),
  overlayUpdatePosition: (bounds: Electron.Rectangle, side: 'left' | 'right') => 
    ipcRenderer.invoke('overlay-update-position', bounds, side),
  onOverlayContentUpdate: (callback: (data: any) => void) => {
    ipcRenderer.on('update-overlay-content', (_, data) => callback(data));
  },
});
    
    console.log('[Preload] electronAPI 已成功暴露到 window.electronAPI');
  } catch (error) {
    console.error('[Preload] 暴露 API 时出错:', error);
  }
} else {
  // 如果 contextBridge 不可用（不应该发生，但作为备用）
  console.error('[Preload] contextBridge is not available');
  // @ts-ignore
  window.electronAPI = undefined;
}

console.log('[Preload] Preload 脚本加载完成');
