/* MangaFlow desktop - main process.
   WHY: shows the site (a copy stored inside the app, so the page itself opens offline) in its own window.
   HOW: loads www/index.html from disk. Manga pages still come from the internet through the same Cloudflare proxy as the website.
        A link can be given to the app (command line: MangaFlow.exe "https://site/chapter-5/", or by pasting it in the search bar) and opens in reading mode.
   IMPROVE: register the app as the handler of a "mangaflow://" link so a browser can send links to it. */
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { ipcMain } = require('electron');
const pkg = require('./package.json');
let win;

// ---- AUTOMATIC CORE-FILE UPDATES (round 79, rewritten in ROUND 86) ----------------------------------------------------------------------
// WHY: the app keeps a copy of the site; this keeps that copy equal to the repository the app was built from, without building a new app.
//      BUG THAT WAS FIXED: the downloaded copy (<user data>/live) was ALWAYS preferred and survived an app upgrade, so a newly installed app kept running OLD files
//      (new buttons never appeared) and every update re-downloaded all 21 MB.
// HOW: www/build-info.json (written at build time) says which build this app is and the GitHub fingerprint of every built-in file.
//      * The live copy is used ONLY when its saved build id equals this app's build id (a newer installed app therefore ignores and deletes an older copy).
//      * An update asks GitHub for the newest commit, downloads ONLY the new / changed files (size checked + git fingerprint checked), copies the built-in www folder and puts them on top,
//        and switches over only when everything arrived.
// IMPROVE: show progress; offer "restart now".
const wwwDir = path.join(__dirname, 'www');
let builtInfo = null;
try { builtInfo = JSON.parse(fs.readFileSync(path.join(wwwDir, 'build-info.json'), 'utf8')); } catch { /* a development run has no build info: updates stay off */ }
const REPO = (builtInfo && builtInfo.repo) || 'DHARMAdr/Mangat1';
const SKIP = /^(worker\.js|accounts-worker\.js|server\.js|check-guide\.js|.*\.test\.js|sw\.js|live-update\.js|build-info\.json|_headers|googledb.*|.*\.md|.*\.txt|.*\.zip)$/;
const liveDir = () => path.join(app.getPath('userData'), 'live');
const readIf = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const liveOk = () => !!builtInfo && fs.existsSync(path.join(liveDir(), 'index.html')) && readIf(path.join(liveDir(), '.build')) === builtInfo.build;   // only a copy made for THIS build counts
function dropStaleLive() { if (fs.existsSync(liveDir()) && !liveOk()) fs.rmSync(liveDir(), { recursive: true, force: true }); }
function copyDir(from, to) {                                         // plain recursive copy (works for the files packed inside the app)
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) { const f = path.join(from, e.name), t = path.join(to, e.name); if (e.isDirectory()) copyDir(f, t); else fs.writeFileSync(t, fs.readFileSync(f)); }
}
async function liveUpdate(force) {
  try {
    if (!builtInfo) return { state: 'error', message: 'This app has no build information.' };
    const hdr = { Accept: 'application/vnd.github+json', 'User-Agent': 'MangaFlow-app' };
    const c = await (await fetch('https://api.github.com/repos/' + REPO + '/commits/main', { headers: hdr })).json();
    if (!c.sha) throw new Error('GitHub gave no answer');
    if (c.sha === builtInfo.commit) return { state: 'same', message: 'This app already has the newest files (build ' + builtInfo.build + ').' };
    const have = liveOk() ? readIf(path.join(liveDir(), '.sha')) : '';
    if (!force && have === c.sha) return { state: 'same', message: 'Core files are already the newest.' };
    const tree = await (await fetch('https://api.github.com/repos/' + REPO + '/git/trees/' + c.sha + '?recursive=1', { headers: hdr })).json();
    const all = (tree.tree || []).filter(t => t.type === 'blob' && !/^(apps|\.github)\//.test(t.path) && !SKIP.test(t.path.split('/').pop()) && /\.(html|js|css|webmanifest|png|json|wasm|traineddata|gz|svg|ico|jpg)$/i.test(t.path));
    if (!all.length) throw new Error('no files listed');
    const changed = all.filter(t => builtInfo.files[t.path] !== t.sha);                   // only what is new or different from the built-in copy
    if (!changed.length) { fs.rmSync(liveDir(), { recursive: true, force: true }); return { state: 'same', message: 'Core files are already the newest.' }; }
    const tmp = liveDir() + '.tmp'; fs.rmSync(tmp, { recursive: true, force: true });
    copyDir(wwwDir, tmp);                                                                   // start from the complete built-in copy ...
    for (const f of changed) {                                                              // ... and lay the changed files on top
      const r = await fetch('https://raw.githubusercontent.com/' + REPO + '/' + c.sha + '/' + f.path.split('/').map(encodeURIComponent).join('/'));
      if (!r.ok) throw new Error(f.path + ' -> ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      // ROUND 84 - UPDATE SAFETY. WHY: the update downloads code that the app then runs, so a damaged or swapped file must never be accepted. HOW: (1) the file's git fingerprint (SHA-1 of "blob <size>\0" + bytes)
      //   must equal the one GitHub's tree lists for that exact commit, (2) the final path must stay INSIDE the update folder (no "../" tricks). IMPROVE: sign releases and check the signature too.
      const gitSha = require('crypto').createHash('sha1').update(Buffer.concat([Buffer.from('blob ' + buf.length + '\0'), buf])).digest('hex');
      if (f.sha && gitSha !== f.sha) throw new Error(f.path + ' failed the integrity check');
      const dest = path.resolve(tmp, f.path); if (!dest.startsWith(path.resolve(tmp) + path.sep)) throw new Error('unsafe path in update');
      fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, buf);
    }
    fs.writeFileSync(path.join(tmp, '.sha'), c.sha); fs.writeFileSync(path.join(tmp, '.build'), builtInfo.build);
    fs.rmSync(liveDir(), { recursive: true, force: true }); fs.renameSync(tmp, liveDir());      // switch over only now: everything arrived
    return { state: 'updated', message: 'Updated (' + changed.length + ' changed file' + (changed.length === 1 ? '' : 's') + '). Restart the app to use the new version.' };
  } catch (e) { return { state: 'error', message: 'Could not update: ' + (e && e.message || e) }; }
}
function liveReset() { fs.rmSync(liveDir(), { recursive: true, force: true }); return { state: 'updated', message: 'Built-in version restored. Restart the app.' }; }
ipcMain.handle('mf-app-info', () => ({ build: builtInfo && builtInfo.build, builtAt: builtInfo && builtInfo.builtAt, commit: builtInfo && builtInfo.commit && builtInfo.commit.slice(0, 7), repo: REPO, usingUpdatedCopy: liveOk(), updatedCommit: liveOk() ? readIf(path.join(liveDir(), '.sha')).slice(0, 7) : '' }));
ipcMain.handle('mf-live-update', (_e, force) => liveUpdate(!!force));
ipcMain.handle('mf-live-reset', () => liveReset());

// find a web address in the command line (the Share / "open with" way on a PC)
function linkFrom(argv) { return (argv || []).find(a => /^https?:\/\//i.test(a)) || null; }

function openSite(link) {
  const opts = link ? { search: 'url=' + encodeURIComponent(link) } : {};
  dropStaleLive();                                                       // ROUND 86: a copy made for an older build is deleted, never used
  const root = liveOk() ? liveDir() : path.join(__dirname, 'www');        // newer downloaded files first, built-in copy as the fallback
  win.loadFile(path.join(root, 'index.html'), opts);
}

// (The "Check for updates" button now lives in the site's own Settings window - see pwa.js - so no menu entry is needed.)

// ---- SERVER ORIGIN FIX (round 80) -------------------------------------------------------------------------------------------------------
// WHY: the page of the PC app is a local file (file://). The browser engine sends "Origin: null" or "Origin: file://" with every request to your Cloudflare servers, which only
//      accept your website's address, so the app showed "Could not reach the accounts server". HOW: for requests to *.workers.dev ONLY, the app (a) sends your website's address as the
//      origin, so the server accepts it exactly like from the website, and (b) tells the page the answer is allowed (the server's reply names the website, the page is a file).
//      Nothing else is changed: manga sites and public proxies are untouched. IMPROVE: read SITE_ORIGIN from a setting if the website ever moves.
const SITE_ORIGIN = 'https://dharmadr.github.io';
const SERVER_URLS = process.env.MF_TEST_SERVER ? [process.env.MF_TEST_SERVER] : ['https://*.workers.dev/*'];
function fixServerOrigin(ses) {
  ses.webRequest.onBeforeSendHeaders({ urls: SERVER_URLS }, (d, cb) => { const h = d.requestHeaders; h['Origin'] = SITE_ORIGIN; cb({ requestHeaders: h }); });
  ses.webRequest.onHeadersReceived({ urls: SERVER_URLS }, (d, cb) => {
    const h = d.responseHeaders || {};
    Object.keys(h).forEach(k => { if (/^access-control-allow-origin$/i.test(k)) delete h[k]; });
    h['Access-Control-Allow-Origin'] = ['*'];
    cb({ responseHeaders: h });
  });
}

function createWindow(link) {
  fixServerOrigin(require('electron').session.defaultSession);
  win = new BrowserWindow({ width: 1100, height: 850, backgroundColor: '#ffffff', autoHideMenuBar: true, webPreferences: { additionalArguments: ['--mf-version=' + pkg.version], preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false, allowRunningInsecureContent: false } });
  // links that leave the site (not our own files) open in the normal browser
  // ROUND 84 - ELECTRON SECURITY CHECKLIST. WHY: the window shows web content, so it is locked down like a browser tab. HOW: (1) only http/https links may be handed to the system browser (never file:, javascript: or app-protocol links),
  //   (2) the window can never navigate away from the app's own files (a link click goes to the normal browser instead), (3) <webview> tags are refused, (4) every permission request (camera, microphone, location, notifications...) is denied,
  //   (5) sandbox + contextIsolation stay ON and nodeIntegration stays OFF (set in webPreferences). IMPROVE: add a Content-Security-Policy meta tag to index.html once inline scripts are moved out.
  const safeExternal = u => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };
  win.webContents.setWindowOpenHandler(({ url }) => { if (safeExternal(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!/^file:/i.test(url)) { e.preventDefault(); if (safeExternal(url)) shell.openExternal(url); } });
  win.webContents.on('will-attach-webview', e => e.preventDefault());
  require('electron').session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(['clipboard-sanitized-write', 'fullscreen', 'screen-wake-lock'].includes(perm)));   // only harmless ones are allowed (copy buttons, full screen, keep screen awake)
  // ROUND 80: NO menu bar (File / Edit / View). WHY: it looked bad and "Check for updates" now lives in the site's own Settings window. HOW: Windows/Linux get no menu at all (copy and paste
  //   still work with Ctrl+C / Ctrl+V). The Mac needs a tiny Edit menu for Cmd+C / Cmd+V to work, so only that is kept. IMPROVE: add a keyboard shortcut F11 for full screen.
  if (process.platform === 'darwin') Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'MangaFlow', submenu: [{ role: 'quit' }] }, { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] }]));
  else Menu.setApplicationMenu(null);
  win.setMenuBarVisibility(false);
  // ROUND 84: mouse/keyboard "Back" buttons (Windows app-command) go through the page's own Back logic (closes pop-ups first). IMPROVE: same for macOS swipe.
  win.on('app-command', (e, cmd) => { if (cmd === 'browser-backward') win.webContents.executeJavaScript('window.MFBack&&window.MFBack()').catch(() => {}); else if (cmd === 'browser-forward') win.webContents.goForward(); });
  win.webContents.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && input.key === 'F11') win.setFullScreen(!win.isFullScreen()); });
  openSite(link);
}

// only one window: a second start just hands its link to the first one
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); const l = linkFrom(argv); if (l) openSite(l); } });
  app.whenReady().then(() => { createWindow(linkFrom(process.argv)); setTimeout(() => liveUpdate(false), 5000); });   // quiet check a few seconds after start
  app.on('window-all-closed', () => app.quit());
}
