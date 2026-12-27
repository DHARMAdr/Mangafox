/* =====================================================================
   MangaFlow - smartfab.js   (ROUND 85: the DRAGGABLE SCROLL BUTTON, "Smart scroll button")
   ---------------------------------------------------------------------
   WHY it exists:
     Very long chapters are slow to cross with a finger or a wheel. This small round button can be dragged ANYWHERE on the screen (like the
     floating buttons in Chrome / Opera). While you drag it up or down the page scrolls: a slow drag = slow, precise scrolling, a fast drag =
     fast scrolling, a long drag speeds up smoothly. Let go and the page glides to a stop. The button then snaps to the nearest left / right edge
     (switch snapping off with MangaFlowSmartFab.setConfig({ snap: false })).
   WHY a separate file: exactly like edge-slider.js / reload-wheel.js. If the <script> line is removed from index.html, nothing else breaks.
   WHERE it works: Reading mode (the page scrolls), the Browser tab (the other site scrolls inside the frame) and Home (only when Home is long enough
     to scroll). It hides while you scroll normally (finger / wheel) and comes back 0.75 s after you stop. It never hides while you drag it.
   SWITCH: Settings > Search & extras > "Draggable scroll button" (app.js calls MangaFlowSmartFab.setEnabled(true/false)).
   HOW it works (short):
     1. It builds one <div id="mfSmartFab"> and its own namespaced CSS (.mf-sfab...), once (a second load does nothing).
     2. Pointer Events (mouse, touch and pen all work). Pointer capture keeps the drag alive when the finger leaves the button.
     3. Two independent things happen on every drag move: (a) the button follows the finger, (b) the vertical finger SPEED is turned into a page
        scroll speed with a curve:  speed = min + (finger speed / max finger speed)^exponent * (max - min), times a gradual "acceleration" factor.
        The real scroll speed chases that target with smoothing (fast when speeding up, slower when slowing down = smooth stop).
     4. A requestAnimationFrame loop applies the scroll. Fractions of a pixel are saved up so very slow speeds still move the page.
     5. If the finger stops moving (but is still down) the target speed drops to 0 after 90 ms, so the page does not run away.
     6. The scroll target is found fresh every time: window for Reading mode and Home, the frame's window for the Browser tab.
   POSITION is saved in localStorage ("mf_smartfab_pos_v1") as a fraction of the screen, so rotating the phone keeps it on screen.
   KEYS (button focused): Arrow Up / Down, Page Up / Down, Home, End.
   EVENTS: window 'mf-smartfab:visibility' { detail: { visible } }.
   API: window.MangaFlowSmartFab = { setEnabled, setConfig, show, hide, resetPosition, destroy, config }.
   HOW to IMPROVE: add a speed slider to Settings, remember a different spot for portrait and landscape, a tiny page-position number next to the button,
     vibration at the top / bottom of the page (navigator.vibrate).
   ===================================================================== */
(() => {                                                   // WHY: an IIFE keeps every variable private (no clashes with app.js)
  'use strict';                                            // WHY: strict mode turns silent mistakes into real errors
  if (window.MangaFlowSmartFab) return;                    // WHY: multiple initialisation prevention - a second load builds nothing

  /* ---- 1. SETTINGS (change with MangaFlowSmartFab.setConfig({...})) ---- */
  const CONFIG = {
    storageKey: 'mf_smartfab_pos_v1',   // WHY: where the position is remembered (its own key: no clash with MangaFlow settings)
    maxPointerSpeed: 1200,              // WHY: finger speed (px/s) that counts as "as fast as it gets"
    minPointerSpeed: 12,                // WHY: slower finger movement than this is treated as holding still (no tiny accidental scrolls)
    minScrollSpeed: 35,                 // WHY: slowest page speed (px/s) = precision
    maxScrollSpeed: 3000,               // WHY: fastest page speed (px/s)
    speedFactor: 1,                     // WHY: one knob to make everything slower / faster (Settings could use it later)
    sensitivity: 1.35,                  // WHY: curve exponent. Above 1 = gentle for slow drags, strong for fast drags
    accelerationDuration: 1200,         // WHY: ms of steady dragging until the extra speed-up is complete
    accelerationMultiplier: 1.5,        // WHY: how much faster a long drag becomes (1.5 = 50% faster)
    smoothingTime: 0.16,                // WHY: seconds the speed takes to catch up when speeding up
    decelerationTime: 0.22,             // WHY: seconds the speed takes to fade when slowing down / letting go
    stopThreshold: 8,                   // WHY: below this speed (px/s) the glide is finished
    idleStopMs: 90,                     // WHY: finger down but not moving for this long = target speed 0
    hideDelay: 750,                     // WHY: ms after normal scrolling stops until the button comes back
    edgePadding: 4,                     // WHY: gap (px) kept between the button and the screen edge
    snap: true,                         // WHY: after letting go, slide to the nearest left / right edge (like Chrome / Opera)
    keyboardScrollAmount: 400,          // WHY: px per Arrow key press
    minScrollable: 120                  // WHY: do not show the button when the page has less than this much to scroll
  };

  /* ---- 2. CSS (inside this file so the feature really is one file). Everything is namespaced .mf-sfab / #mfSmartFab ---- */
  const css = `
  #mfSmartFab.mf-sfab{--sfab-size:56px;position:fixed;top:0;left:0;width:var(--sfab-size);height:var(--sfab-size);display:flex;align-items:center;justify-content:center;
    box-sizing:border-box;border-radius:50%;z-index:55;opacity:.88;visibility:visible;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;
    -webkit-tap-highlight-color:transparent;will-change:transform,opacity;
    background:rgba(35,35,45,.88);color:#fff;border:1px solid rgba(255,255,255,.25);
    box-shadow:0 5px 22px rgba(0,0,0,.22),0 2px 6px rgba(0,0,0,.12);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
    transition:opacity .22s ease,visibility .22s ease,background .2s ease,box-shadow .2s ease,left .2s ease,top .2s ease;}   /* left/top move smoothly only while snapping (see .is-dragging) */
  [data-theme="light"] #mfSmartFab.mf-sfab{background:rgba(255,255,255,.9);color:#222;border-color:rgba(0,0,0,.18);box-shadow:0 5px 22px rgba(0,0,0,.18),0 2px 6px rgba(0,0,0,.1);}
  #mfSmartFab .mf-sfab__icon{width:25px;height:25px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;pointer-events:none;}
  #mfSmartFab.mf-sfab.is-dragging{cursor:grabbing;opacity:1;background:rgba(75,75,100,.97);transition:opacity .22s ease,visibility .22s ease,background .2s ease;}   /* no left/top animation: it must follow the finger exactly */
  [data-theme="light"] #mfSmartFab.mf-sfab.is-dragging{background:rgba(235,235,245,.98);}
  #mfSmartFab.mf-sfab.is-hidden,body.no-smartfab #mfSmartFab.mf-sfab,body.sfab-off #mfSmartFab.mf-sfab{opacity:0;visibility:hidden;pointer-events:none;}
  #mfSmartFab.mf-sfab:focus-visible{outline:3px solid #7c9cff;outline-offset:4px;}
  @media (max-width:600px){#mfSmartFab.mf-sfab{--sfab-size:54px;}}
  @media (prefers-reduced-motion:reduce){#mfSmartFab.mf-sfab{transition:none;}}`;

  /* ---- 3. BUILD THE BUTTON ---- */
  const style = document.createElement('style'); style.id = 'mfSmartFabCss'; style.textContent = css;
  const fab = document.createElement('div');
  fab.id = 'mfSmartFab'; fab.className = 'mf-sfab is-hidden'; fab.setAttribute('role', 'button'); fab.tabIndex = 0;
  fab.setAttribute('aria-label', 'Smart scroll button: drag up or down to scroll'); fab.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown PageUp PageDown Home End');
  fab.title = 'Drag to scroll the page (slow = precise, fast = quick)';
  fab.innerHTML = '<svg class="mf-sfab__icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18"/><path d="M6 9l6-6 6 6"/><path d="M6 15l6 6 6-6"/></svg>';

  /* ---- 4. STATE ---- */
  const ac = new AbortController(), signal = ac.signal;   // WHY: one switch that removes every listener in destroy()
  let enabled = true, destroyed = false, dragging = false, pointerId = null;
  let lastX = 0, lastY = 0, lastT = 0, dragStart = 0, lastMoveAt = 0;
  let pointerVel = 0;                                     // WHY: smoothed finger speed (px/s)
  let curV = 0, tgtV = 0, acc = 0;                        // WHY: real scroll speed, wanted scroll speed, saved-up fraction of a pixel
  let raf = null, prevFrame = 0, showTimer = null, internalUntil = 0, wantVisible = false;
  let boundDoc = null, boundAc = null;                    // WHY: the scroll listener currently attached to the Browser-tab frame's window

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const frameEl = () => document.getElementById('frame');

  /* ---- 5. WHICH THING SCROLLS? ---- */
  // WHY: Reading mode and Home scroll the whole window; the Browser tab shows another site INSIDE a frame, and that frame's window scrolls.
  // HOW: body.dataset.screen is set by screens.js ("browser" = frame). If it is missing we look at whether the frame is visible.
  function scroller() {
    const f = frameEl(), browser = document.body.dataset.screen === 'browser' || (f && !f.hidden && !document.body.classList.contains('reading'));
    if (browser && f && !f.hidden) { try { const w = f.contentWindow, d = f.contentDocument; if (w && d && d.documentElement) return { w, d, frame: true }; } catch (e) { /* cross-origin: cannot scroll */ } }
    return { w: window, d: document, frame: false };
  }
  const posOf = s => s.w.pageYOffset || (s.d.scrollingElement ? s.d.scrollingElement.scrollTop : 0) || 0;
  const maxOf = s => Math.max(0, Math.max(s.d.documentElement.scrollHeight, s.d.body ? s.d.body.scrollHeight : 0) - s.w.innerHeight);
  function scrollableNow() { try { return maxOf(scroller()) >= CONFIG.minScrollable; } catch (e) { return false; } }

  /* ---- 6. POSITION (saved as a fraction of the screen) ---- */
  function applyPos(x, y) {
    const r = fab.getBoundingClientRect(), p = CONFIG.edgePadding;
    x = clamp(x, p, Math.max(p, window.innerWidth - r.width - p)); y = clamp(y, p, Math.max(p, window.innerHeight - r.height - p));
    fab.style.left = x + 'px'; fab.style.top = y + 'px'; return { x, y };
  }
  function savePos() {
    try { const r = fab.getBoundingClientRect(); localStorage.setItem(CONFIG.storageKey, JSON.stringify({ fx: r.left / Math.max(1, window.innerWidth - r.width), fy: r.top / Math.max(1, window.innerHeight - r.height) })); } catch (e) { /* storage blocked: the spot is simply not remembered */ }
  }
  function restorePos() {
    let s = null; try { s = JSON.parse(localStorage.getItem(CONFIG.storageKey)); } catch (e) { /* ignore */ }
    const r = fab.getBoundingClientRect(), w = Math.max(1, window.innerWidth - r.width), h = Math.max(1, window.innerHeight - r.height);
    if (s && Number.isFinite(s.fx) && Number.isFinite(s.fy)) applyPos(s.fx * w, s.fy * h); else applyPos(w - 6, h * 0.55);   // default: right edge, a bit below the middle (the Reading button is lower right)
  }
  function snapToEdge() {
    if (!CONFIG.snap) return;
    const r = fab.getBoundingClientRect(), left = r.left + r.width / 2 < window.innerWidth / 2;
    applyPos(left ? CONFIG.edgePadding : window.innerWidth - r.width - CONFIG.edgePadding, r.top);
  }

  /* ---- 7. VISIBILITY ---- */
  function emit(v) { try { window.dispatchEvent(new CustomEvent('mf-smartfab:visibility', { detail: { visible: v } })); } catch (e) { /* ignore */ } }
  function paint() {                                       // WHY: the ONE place that decides if the button is drawn
    const show = enabled && wantVisible && !destroyed && !document.querySelector('dialog[open]') && (dragging || coasting() || scrollableNow());
    if (fab.classList.contains('is-hidden') === !show) return;
    fab.classList.toggle('is-hidden', !show); emit(show);
  }
  const coasting = () => Math.abs(curV) > CONFIG.stopThreshold;
  function showSoon() { clearTimeout(showTimer); showTimer = setTimeout(() => { wantVisible = true; paint(); }, CONFIG.hideDelay); }
  function onNormalScroll() {                              // WHY: a scroll the button did NOT make (finger, wheel, keys, the app) hides it, then it returns after hideDelay
    if (destroyed || dragging || coasting() || performance.now() < internalUntil) return;
    wantVisible = false; paint(); showSoon();
  }
  // WHY: a frame keeps the SAME window object when a new page loads, but its listeners are lost, so we compare the DOCUMENT (it changes every load) and re-attach when it differs.
  function bindScroll() {
    const s = scroller(), d = s.frame ? s.d : null;
    if (d === boundDoc) return;
    if (boundAc) boundAc.abort(); boundAc = null; boundDoc = d;
    if (d) { boundAc = new AbortController(); try { s.w.addEventListener('scroll', onNormalScroll, { passive: true, signal: boundAc.signal }); } catch (e) { boundDoc = null; } }
  }

  /* ---- 8. THE ADAPTIVE SPEED CURVE ---- */
  function speedFor(pv, dur) {
    const a = Math.abs(pv); if (a < CONFIG.minPointerSpeed) return 0;
    const n = clamp(a / CONFIG.maxPointerSpeed, 0, 1);
    const base = CONFIG.minScrollSpeed + Math.pow(n, CONFIG.sensitivity) * (CONFIG.maxScrollSpeed - CONFIG.minScrollSpeed);
    const accel = 1 + clamp(dur / CONFIG.accelerationDuration, 0, 1) * (CONFIG.accelerationMultiplier - 1);
    return Math.sign(pv) * Math.min(CONFIG.maxScrollSpeed, base * accel) * CONFIG.speedFactor;
  }

  /* ---- 9. THE ANIMATION LOOP ---- */
  function startLoop() { if (raf !== null) return; prevFrame = performance.now(); raf = requestAnimationFrame(frame); }
  function frame(ts) {
    raf = null; if (destroyed) return;
    const dt = Math.min((ts - prevFrame) / 1000, 0.05); prevFrame = ts;
    if (dragging && ts - lastMoveAt > CONFIG.idleStopMs) { tgtV = 0; pointerVel = 0; dragStart = ts; }   // finger holding still: stop wanting to scroll, and restart the acceleration clock
    const tc = Math.abs(tgtV) < Math.abs(curV) ? CONFIG.decelerationTime : CONFIG.smoothingTime;
    curV += (tgtV - curV) * (1 - Math.exp(-dt / tc));
    if (Math.abs(curV) > 0.01) {
      const s = scroller(), pos = posOf(s), max = maxOf(s);
      if ((curV < 0 && pos <= 0) || (curV > 0 && pos >= max - 0.5)) { curV = 0; tgtV = 0; acc = 0; }      // the top / bottom of the page: stop
      else {
        acc += curV * dt; const step = Math.trunc(acc);                                                      // WHY: only whole pixels are sent; the rest is kept for the next frame
        if (step) { acc -= step; internalUntil = performance.now() + 250; try { s.w.scrollBy(0, step); } catch (e) { curV = tgtV = 0; } }
      }
    }
    if (Math.abs(curV) < CONFIG.stopThreshold && Math.abs(tgtV) < 0.01 && !dragging) { curV = 0; acc = 0; paint(); showSoon(); return; }   // the glide is over
    raf = requestAnimationFrame(frame);
  }

  /* ---- 10. POINTER INPUT ---- */
  fab.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault(); bindScroll();
    dragging = true; pointerId = e.pointerId; lastX = e.clientX; lastY = e.clientY; lastT = lastMoveAt = dragStart = performance.now();
    pointerVel = 0; tgtV = 0; clearTimeout(showTimer); wantVisible = true; fab.classList.add('is-dragging'); paint();
    try { fab.setPointerCapture(e.pointerId); } catch (err) { /* capture can fail on odd WebViews: dragging still works inside the button */ }
    startLoop();
  }, { signal });
  fab.addEventListener('pointermove', e => {
    if (!dragging || e.pointerId !== pointerId) return; e.preventDefault();
    const now = performance.now(), dx = e.clientX - lastX, dy = e.clientY - lastY, dt = Math.max(1, now - lastT);
    const r = fab.getBoundingClientRect(); applyPos(r.left + dx, r.top + dy);                  // (a) the button follows the finger
    const inst = (dy / dt) * 1000;                                                             // (b) finger speed -> page speed. Smoothed so uneven event timing does not jerk the page
    pointerVel = pointerVel * 0.6 + inst * 0.4;
    if (Math.abs(pointerVel) < CONFIG.minPointerSpeed) dragStart = now;
    tgtV = speedFor(pointerVel, now - dragStart);
    lastX = e.clientX; lastY = e.clientY; lastT = lastMoveAt = now; startLoop();
  }, { signal });
  function finish(e) {
    if (!dragging || (e && e.pointerId !== undefined && e.pointerId !== pointerId)) return;
    dragging = false; pointerId = null; fab.classList.remove('is-dragging'); tgtV = 0;
    snapToEdge(); setTimeout(savePos, 230);                                                     // saved after the snap animation ends
    startLoop(); showSoon();                                                                     // the loop lets the speed fade out smoothly
  }
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => fab.addEventListener(n, finish, { signal }));

  /* ---- 11. KEYBOARD ---- */
  function keyScroll(amount) { const s = scroller(); internalUntil = performance.now() + 250; try { s.w.scrollBy({ top: amount, behavior: 'auto' }); } catch (e) { /* ignore */ } }
  fab.addEventListener('keydown', e => {
    const s = scroller(), h = s.w.innerHeight;
    switch (e.key) {
      case 'ArrowUp': e.preventDefault(); keyScroll(-CONFIG.keyboardScrollAmount); break;
      case 'ArrowDown': e.preventDefault(); keyScroll(CONFIG.keyboardScrollAmount); break;
      case 'PageUp': e.preventDefault(); keyScroll(-h * 0.8); break;
      case 'PageDown': e.preventDefault(); keyScroll(h * 0.8); break;
      case 'Home': e.preventDefault(); internalUntil = performance.now() + 250; s.w.scrollTo(0, 0); break;
      case 'End': e.preventDefault(); internalUntil = performance.now() + 250; s.w.scrollTo(0, maxOf(s)); break;
      default: return;
    }
    wantVisible = true; paint();
  }, { signal });

  /* ---- 12. WINDOW EVENTS ---- */
  window.addEventListener('resize', () => { const r = fab.getBoundingClientRect(); applyPos(r.left, r.top); restoreAfterResize(); paint(); }, { passive: true, signal });
  function restoreAfterResize() { savePos(); }
  window.addEventListener('scroll', onNormalScroll, { passive: true, signal });                     // Reading mode / Home scroll the window
  document.addEventListener('visibilitychange', () => { if (document.hidden) { tgtV = curV = 0; } }, { signal });   // WHY: no animation keeps running in a hidden tab
  { const f = frameEl(); if (f) f.addEventListener('load', () => setTimeout(bindScroll, 50), { signal }); }   // WHY: re-attach the moment a new page finishes loading in the Browser tab (not only on the 1 s check)
  const poll = setInterval(() => { bindScroll(); paint(); }, 1000);                                  // WHY: cheap check: new frame window, page became (un)scrollable, dialog opened

  /* ---- 13. START + API ---- */
  document.head.appendChild(style); document.body.appendChild(fab); restorePos(); bindScroll();
  wantVisible = true; setTimeout(paint, 400);
  window.MangaFlowSmartFab = {
    config: CONFIG,
    setConfig: o => { Object.keys(o || {}).forEach(k => { if (k in CONFIG && typeof o[k] === typeof CONFIG[k]) CONFIG[k] = o[k]; }); },   // WHY: only known settings with the right type are accepted
    setEnabled: on => { enabled = !!on; if (!enabled) { tgtV = curV = 0; } wantVisible = true; paint(); },
    show: () => { wantVisible = true; paint(); }, hide: () => { wantVisible = false; paint(); },
    resetPosition: () => { try { localStorage.removeItem(CONFIG.storageKey); } catch (e) { /* ignore */ } restorePos(); },
    destroy: () => { destroyed = true; clearInterval(poll); clearTimeout(showTimer); if (raf !== null) cancelAnimationFrame(raf); if (boundAc) boundAc.abort(); ac.abort(); fab.remove(); style.remove(); delete window.MangaFlowSmartFab; }
  };
})();
