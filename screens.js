/* =====================================================================
   MangaFlow - screens.js  (ROUND 84)
   WHY: the three screens now have fixed names everywhere (labels, tab title, notes, code):
          HOME          = the start page / dashboard (search card, bookmarks, continue reading)
          BROWSER TAB   = the mini browser that shows another website (was called "Page 2")
          READING MODE  = the chapter reader (was called "Page 3")
   HOW: a MutationObserver watches the three things that decide which screen is visible (#start hidden?, body.reading, #reader hidden?)
        and writes the name into  document.body.dataset.screen  ("home" | "browser" | "reading"), into the browser tab title, and into the
        button tooltips. Nothing is moved or restyled, so Home and Reading mode behave exactly as before. Other scripts can read
        document.body.dataset.screen (for example the adapter or the Back button logic).
   IMPROVE: show the name as a small chip in the header on wide screens.
   ===================================================================== */
(function () {
  'use strict';
  var NAMES = { home: 'Home', browser: 'Browser tab', reading: 'Reading mode' };
  // WHY: decide which screen is on top. HOW: reader open wins, then "start page visible" = Home, anything else = the Browser tab.
  function which() {
    var reader = document.getElementById('reader'), start = document.getElementById('start');
    if (document.body.classList.contains('reading') || (reader && !reader.hidden)) return 'reading';
    if (start && !start.hidden) return 'home';
    return 'browser';
  }
  var last = '';
  function sync() {
    var s = which(); if (s === last) return; last = s;
    document.body.dataset.screen = s;
    try { document.title = 'MangaFlow - ' + NAMES[s]; } catch (e) { /* title not writable: ignore */ }
  }
  // WHY: fixed, friendly tooltips (the old ones said "Start page"). HOW: set once at start-up.
  function labels() {
    var h = document.getElementById('btnHome'); if (h) { h.title = 'Home'; h.setAttribute('aria-label', 'Home'); }
    var f = document.getElementById('frame'); if (f) f.title = 'Browser tab';
    var r = document.getElementById('fabRead'); if (r) { r.title = 'Reading mode'; r.setAttribute('aria-label', 'Reading mode'); }
  }
  function start() {
    labels(); sync();
    try {
      var mo = new MutationObserver(sync), opt = { attributes: true, attributeFilter: ['hidden', 'class'] };
      ['start', 'reader', 'frame'].forEach(function (id) { var el = document.getElementById(id); if (el) mo.observe(el, opt); });
      mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    } catch (e) { /* old browser: the name just stays at its first value */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
