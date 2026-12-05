/* MangaFlow install helper (round 78). WHY: registers the service worker so the browser offers "Install app" / "Add to Home screen" and the Share menu entry.
   HOW: one register call, errors ignored (the site works the same without it). IMPROVE: show an "Install" button using the beforeinstallprompt event. */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* not allowed here: fine */ }); });
}

/* ROUND 78 - "CHECK FOR UPDATES" INSIDE THE INSTALLED APPS (Android / Windows / Mac). WHY: the standalone apps hold a copy of the site; new app builds are published as GitHub releases.
   HOW: only when the page runs inside the app (the app sets window.MF_APP = {version, platform}) a button is added to the Settings window; it reads the newest release of the app repo and
   compares the version numbers. IMPROVE: check automatically once a week. */
(function () {
  const REPO = 'DHARMAdr/Mangat1';
  function newer(a, b) { const x = String(a).replace(/^\D+/, '').split('.').map(Number), y = String(b).replace(/^\D+/, '').split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) > (y[i] || 0)) return true; if ((x[i] || 0) < (y[i] || 0)) return false; } return false; }
  window.MFCheckUpdate = async function () {
    const have = (window.MF_APP && window.MF_APP.version) || '0.0.0';
    try {
      const r = await fetch('https://api.github.com/repos/' + REPO + '/releases/latest', { headers: { Accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error('GitHub answered ' + r.status);
      const j = await r.json();
      if (newer(j.tag_name, have)) return { update: true, latest: j.tag_name, url: j.html_url };
      return { update: false, latest: j.tag_name };
    } catch (e) { return { error: String(e && e.message || e) }; }
  };
  function addButton() {
    if (!window.MF_APP) return;
    const dlg = document.getElementById('settings'); if (!dlg || document.getElementById('mfUpd')) return;
    const box = document.createElement('div'); box.style.cssText = 'margin:12px 0;padding:10px;border:1px solid #8884;border-radius:10px';
    box.innerHTML = '<b>App version ' + (window.MF_APP.version || '?') + '</b> (' + (window.MF_APP.platform || 'app') + ')<br><button type="button" id="mfUpd">Check for updates</button> <span id="mfUpdMsg"></span>';
    dlg.appendChild(box);
    document.getElementById('mfUpd').addEventListener('click', async () => {
      const m = document.getElementById('mfUpdMsg'); m.textContent = 'Checking…';
      const r = await window.MFCheckUpdate();
      if (r.error) m.textContent = 'Could not check: ' + r.error;
      else if (r.update) { m.innerHTML = 'New version ' + r.latest + ' - <a href="' + r.url + '" target="_blank" rel="noopener">download it here</a>'; }
      else m.textContent = 'You have the newest version (' + r.latest + ').';
    });
  }
  window.addEventListener('load', () => setTimeout(addButton, 600));
})();
