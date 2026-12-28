/* MangaFlow desktop - preload.
   WHY: the site needs to know it runs inside the app (to show "Check for updates" and the version).
   HOW: contextBridge puts a small read-only object called MF_APP on the page.
   IMPROVE: add more app-only functions here (e.g. "save chapter to a folder"). */
const { contextBridge, ipcRenderer } = require('electron');
// ROUND 80: a preload file cannot read other files (the window is sandboxed), so main.js hands the version over as a start argument "--mf-version=1.0.2".
const arg = process.argv.find(a => a.startsWith('--mf-version=')) || '';
contextBridge.exposeInMainWorld('MF_APP', { version: arg.slice(13) || '0.0.0', platform: process.platform });

// the Settings buttons call these (see pwa.js): download newer core files / go back to the built-in ones
contextBridge.exposeInMainWorld('MFLiveUpdate', force => ipcRenderer.invoke('mf-live-update', !!force));
contextBridge.exposeInMainWorld('MFLiveReset', () => ipcRenderer.invoke('mf-live-reset'));

contextBridge.exposeInMainWorld('MFAppInfo', () => ipcRenderer.invoke('mf-app-info'));   // ROUND 86: Settings > App info
