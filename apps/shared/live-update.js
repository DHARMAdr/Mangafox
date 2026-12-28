/* MangaFlow APP - automatic core-file updates from GitHub (Android app).  ROUND 86 rewrite (the old one downloaded EVERYTHING, 21 MB, and its cache survived app upgrades).
   WHY: the app holds a copy of the site files; this keeps that copy equal to the repository the app was built from, without building a new app.
   HOW: 1) read build-info.json (written at build time: which files, with their GitHub fingerprints, this app was built with);
        2) ask GitHub for the newest commit; if it is the one the app was built from, or the one we already applied, nothing to do;
        3) otherwise compare GitHub's file list with the built-in fingerprints and download ONLY the files that are new or changed (usually 3-8 small files; the OCR data is never downloaded again);
        4) every file must have exactly the size GitHub lists; only when ALL arrived they are stored in the cache "mf-live-<BUILD>" (the service worker serves from it first);
        5) a NEW app build has a NEW name for that cache, so a stale download can never override a newer installed app.
        A failed download changes nothing, so the app can never end up half updated.
   IMPROVE: show a small progress bar; verify the git fingerprint of each file (needs a SHA-1 function for big files).  */
(function () {
  const KEY0 = 'mfLiveSha-';
  const SKIP = /^(worker\.js|accounts-worker\.js|server\.js|check-guide\.js|.*\.test\.js|sw\.js|live-update\.js|build-info\.json|_headers|googledb.*|.*\.md|.*\.txt|.*\.zip)$/;     // server code, notes and packages are not part of the app
  const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', webmanifest: 'application/manifest+json', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', ico: 'image/x-icon', wasm: 'application/wasm', gz: 'application/gzip' };
  const typeOf = p => TYPES[(p.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
  const get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
  let infoP = null;
  // the built-in description of this app (never answered from the live cache - see sw.js)
  function buildInfo() { return infoP || (infoP = fetch('build-info.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)); }
  window.MFBuildInfo = buildInfo;

  // Returns {state:'same'|'updated'|'error', message}. force=true re-checks even when the commit was applied before.
  window.MFLiveUpdate = async function (force) {
    if (!('caches' in window) || !navigator.serviceWorker) return { state: 'error', message: 'This phone cannot store updates.' };
    try {
      const info = await buildInfo();
      if (!info || !info.build) return { state: 'error', message: 'This app has no build information (an old app): install the newest app once.' };
      const REPO = info.repo || 'DHARMAdr/Mangat1', LIVE = 'mf-live-' + info.build, KEY = KEY0 + info.build;
      const c = await (await fetch('https://api.github.com/repos/' + REPO + '/commits/main', { headers: { Accept: 'application/vnd.github+json' } })).json();
      if (!c || !c.sha) throw new Error('GitHub gave no answer');
      if (c.sha === info.commit) return { state: 'same', message: 'This app already has the newest files (build ' + info.build + ').' };
      if (!force && c.sha === get(KEY)) return { state: 'same', message: 'Core files are already the newest.' };
      const tree = await (await fetch('https://api.github.com/repos/' + REPO + '/git/trees/' + c.sha + '?recursive=1')).json();
      const all = (tree.tree || []).filter(t => t.type === 'blob' && !/^(apps|\.github)\//.test(t.path) && !SKIP.test(t.path.split('/').pop()) && /\.(html|js|css|webmanifest|png|json|wasm|traineddata|gz|svg|ico|jpg)$/i.test(t.path));
      if (!all.length) throw new Error('no files listed');
      const changed = all.filter(t => info.files[t.path] !== t.sha);                 // new or different from what is built in
      if (!changed.length) { set(KEY, c.sha); return { state: 'same', message: 'Core files are already the newest.' }; }
      const stage = []; let next = 0;
      async function worker() {                                                       // 3 downloads at the same time: quick, but gentle on a phone
        while (next < changed.length) {
          const f = changed[next++];
          const r = await fetch('https://raw.githubusercontent.com/' + REPO + '/' + c.sha + '/' + f.path.split('/').map(encodeURIComponent).join('/'));
          if (!r.ok) throw new Error(f.path + ' -> ' + r.status);
          const blob = await r.blob();
          if (f.size != null && blob.size !== f.size) throw new Error(f.path + ' has the wrong size');   // a cut-off download is never accepted
          stage.push([f.path, blob]);
        }
      }
      await Promise.all([worker(), worker(), worker()]);
      await caches.delete(LIVE);                                                      // switch over only now: everything arrived
      const cache = await caches.open(LIVE);
      for (const [p, blob] of stage) {
        let body = blob;
        // the repository's index.html does not know about this updater: add its <script> line, or the next start would have no updater any more
        if (p === 'index.html') { let t = await blob.text(); if (!/live-update\.js/.test(t)) t = t.replace('</body>', '<script src="live-update.js"></script></body>'); body = t; }
        await cache.put(location.origin + '/' + p, new Response(body, { headers: { 'Content-Type': typeOf(p) } }));
      }
      const idx = await cache.match(location.origin + '/index.html'); if (idx) await cache.put(location.origin + '/', idx.clone());   // the start address shows the new index too
      set(KEY, c.sha);
      return { state: 'updated', message: 'Updated (' + changed.length + ' changed file' + (changed.length === 1 ? '' : 's') + '). Close the app fully and open it again to use the new version.' };
    } catch (e) { return { state: 'error', message: 'Could not update: ' + (e && e.message || e) }; }
  };
  // "Use the built-in version again" if an update ever misbehaves
  window.MFLiveReset = async function () {
    try { (await caches.keys()).filter(n => /^mf-live/.test(n)).forEach(n => caches.delete(n)); (await buildInfo() || {}).build && set(KEY0 + (await buildInfo()).build, ''); } catch { /* ignore */ }
    return { state: 'updated', message: 'Built-in version restored. Close and reopen the app.' };
  };
  // what this app is made of (shown in Settings > "App info" and useful for support)
  window.MFAppInfo = async function () {
    const info = await buildInfo(); let live = [];
    try { if (info) { const c = await caches.open('mf-live-' + info.build); live = (await c.keys()).map(r => new URL(r.url).pathname.slice(1) || '/'); } } catch { /* ignore */ }
    return { build: info && info.build, builtAt: info && info.builtAt, commit: info && info.commit && info.commit.slice(0, 7), repo: info && info.repo, filesFromUpdate: live, smartFab: !!window.MangaFlowSmartFab, sw: !!(navigator.serviceWorker && navigator.serviceWorker.controller) };
  };

  // quiet check a little after start (at most once every 6 hours, never while the page is hidden); the person is told only when something changed
  window.addEventListener('load', () => setTimeout(async () => {
    if (document.hidden) return;
    const last = +get('mfLiveAt') || 0; if (Date.now() - last < 6 * 3600e3) return;
    set('mfLiveAt', String(Date.now()));
    const r = await window.MFLiveUpdate(false);
    if (r.state === 'updated') { try { alert(r.message); } catch { /* ignore */ } }
  }, 20000));
})();
