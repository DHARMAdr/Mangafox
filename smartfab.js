/* =====================================================================
   MangaFlow - smartfab.js   (ROUND 87: version 2 of the DRAGGABLE SCROLL BUTTON)
   ---------------------------------------------------------------------
   WHY it exists:
     Very long chapters are slow to cross with a finger or a wheel. This small round button can be dragged ANYWHERE on the screen (like the
     floating button in Chrome / Opera). Drag it DOWN and the page scrolls down, drag it UP and the page scrolls up. Let go and the page glides to a stop.
   WHAT CHANGED IN ROUND 87 (and why):
     1. LOOK: a plain solid circle with two short lines and a down arrow (like Opera / Chrome). No glass / blur and no "will-change": a blurred layer over
        a scrolling picture page costs the graphics chip a lot and made the app feel slow on phones.
     2. SCROLL ENGINE: it used to turn the finger SPEED into page speed and stopped 90 ms after the finger stopped, so one long drag only moved about ONE screen.
        Now it works like a joystick: the further the finger is from where it first touched (up or down), the faster the page moves, and it KEEPS moving while the
        finger stays held away from that start point. Back to the start point = stop. A long drag also speeds up slowly (x1.5 after 1.2 s). The loop never
        gives up at the bottom of the page, so chapters that load while you scroll (endless reading) are followed to the very end.
     3. HIDE / SHOW: the button now uses the SAME rule as every other floating button: class "mf-autohide" (style.css). It hides when you scroll down and comes back
        when you scroll up once (and always at the top of the page). The rule lives in ONE place (style.css) and uiguard.js tags any new button the same way.
        The only exception is while you are dragging it: it never hides under your finger.
   WHERE it works: Reading mode (window scrolls), the Browser tab (the site scrolls inside the frame) and Home (only when Home is long enough to scroll).
   SWITCH: Settings > Search & extras > "Draggable scroll button" (app.js calls MangaFlowSmartFab.setEnabled(true/false)).
   POSITION is saved in localStorage ("mf_smartfab_pos_v1") as a fraction of the screen, so rotating the phone keeps it on screen.
   KEYS (button focused): Arrow Up / Down, Page Up / Down, Home, End.
   API: window.MangaFlowSmartFab = { setEnabled, setConfig, show, hide, resetPosition, destroy, config, state }.
   HOW to IMPROVE: add a speed slider to Settings, remember a different spot for portrait and landscape, vibration at the top / bottom of the page.
   ===================================================================== */
(() => {                                                   // WHY: an IIFE keeps every variable private (no clashes with app.js)
  'use strict';                                            // WHY: strict mode turns silent mistakes into real errors
  if (window.MangaFlowSmartFab) return;                    // WHY: a second load builds nothing

  /* ---- 1. SETTINGS (change with MangaFlowSmartFab.setConfig({...})) ---- */
  const CONFIG = {
    storageKey: 'mf_smartfab_pos_v1',   // WHY: where the position is remembered
    deadZone: 10,                       // WHY: px of finger movement that count as "holding still" (no accidental scroll)
    fullSpeedOffset: 0.34,              // WHY: finger distance (as a part of the screen height) from the start point that gives the top speed
    minScrollSpeed: 40,                 // WHY: slowest page speed (px/s) = precision
    maxScrollSpeed: 3200,               // WHY: fastest page speed (px/s)
    speedFactor: 1,                     // WHY: one knob to make everything slower / faster
    curve: 1.6,                         // WHY: exponent. Above 1 = gentle near the start point, strong far away
    accelerationDuration: 1200,         // WHY: ms of steady dragging until the extra speed-up is complete
    accelerationMultiplier: 1.5,        // WHY: how much faster a long drag becomes (1.5 = 50% faster)
    smoothingTime: 0.14,                // WHY: seconds the speed takes to catch up when speeding up
    decelerationTime: 0.22,             // WHY: seconds the speed takes to fade when slowing down / letting go
    stopThreshold: 8,                   // WHY: below this speed (px/s) the glide is finished
    edgePadding: 4,                     // WHY: gap (px) kept between the button and the screen edge
    snap: true,                         // WHY: after letting go, slide to the nearest left / right edge
    keyboardScrollAmount: 400,          // WHY: px per Arrow key press
    minScrollable: 120,                 // WHY: do not show the button when the page has less than this much to scroll
    checkEvery: 1500                    // WHY: ms between the cheap "is the page scrollable / is a dialog open" checks
  };

  /* ---- 2. CSS (inside this file so the feature really is one file). Everything is namespaced .mf-sfab / #mfSmartFab ---- */
  // WHY no backdrop-filter / will-change: see the header. The hide rule for scrolling is NOT here: it is the shared ".mf-autohide" rule in style.css.
  const css = `
  #mfSmartFab.mf-sfab{--sfab-size:52px;position:fixed;top:0;left:0;width:var(--sfab-size);height:var(--sfab-size);display:flex;align-items:center;justify-content:center;
    box-sizing:border-box;border-radius:50%;z-index:55;opacity:.92;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;
    -webkit-tap-highlight-color:transparent;background:#2c2c34;color:#fff;border:1px solid rgba(255,255,255,.22);box-shadow:0 2px 8px rgba(0,0,0,.35);
    transition:opacity .25s ease,background .15s ease,left .2s ease,top .2s ease;}
  [data-theme="light"] #mfSmartFab.mf-sfab{background:#fff;color:#222;border-color:rgba(0,0,0,.2);box-shadow:0 2px 8px rgba(0,0,0,.25);}
  #mfSmartFab .mf-sfab__icon{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;pointer-events:none;}
  #mfSmartFab.mf-sfab.is-dragging{cursor:grabbing;opacity:1 !important;pointer-events:auto !important;background:#44445a;transition:opacity .25s ease,background .15s ease;}   /* never hides under the finger; follows it exactly */
  [data-theme="light"] #mfSmartFab.mf-sfab.is-dragging{background:#e6e6f2;}
  #mfSmartFab.mf-sfab.is-hidden,body.no-smartfab #mfSmartFab.mf-sfab,body.sfab-off #mfSmartFab.mf-sfab{visibility:hidden;opacity:0;pointer-events:none;}   /* visibility (not display:none) so the size can still be measured for the position */
  #mfSmartFab.mf-sfab:focus-visible{outline:3px solid #7c9cff;outline-offset:4px;}
  @media (max-width:600px){#mfSmartFab.mf-sfab{--sfab-size:50px;}}
  @media (prefers-reduced-motion:reduce){#mfSmartFab.mf-sfab{transition:none;}}`;

  /* ---- 3. BUILD THE BUTTON ---- */
  const style = document.createElement('style'); style.id = 'mfSmartFabCss'; style.textContent = css;
  const fab = document.createElement('div');
  // WHY the class "mf-autohide": the shared rule (style.css) hides every floating button while the person scrolls DOWN and shows it again when scrolling UP.
  fab.id = 'mfSmartFab'; fab.className = 'mf-sfab mf-autohide is-hidden'; fab.setAttribute('role', 'button'); fab.tabIndex = 0;
  fab.setAttribute('aria-label', 'Scroll button: drag down or up to scroll'); fab.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown PageUp PageDown Home End');
  fab.title = 'Drag down / up to scroll the page';
  // The icon: two short lines on top and an arrow pointing down (simple, like Opera / Chrome).
  fab.innerHTML = '<svg class="mf-sfab__icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h10"/><path d="M7 9h10"/><path d="M12 12.5v7.5"/><path d="M8.5 16.5L12 20l3.5-3.5"/></svg>';

  /* ---- 4. STATE ---- */
  const ac = new AbortController(), signal = ac.signal;   // WHY: one switch that removes every listener in destroy()
  let enabled = true, destroyed = false, dragging = false, pointerId = null;
  let lastX = 0, lastY = 0, originY = 0, dragStart = 0;   // originY = where the finger first touched: the "joystick centre"
  let curV = 0, tgtV = 0, acc = 0;                        // WHY: real scroll speed, wanted scroll speed, saved-up fraction of a pixel
  let raf = null, prevFrame = 0, checkTimer = null;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const frameEl = () => document.getElementById('frame');

  /* ---- 5. WHICH THING SCROLLS? ---- */
  // WHY: Reading mode and Home scroll the whole window; the Browser tab shows another site INSIDE a frame, and that frame's window scrolls.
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
    if (s && Number.isFinite(s.fx) && Number.isFinite(s.fy)) applyPos(s.fx * w, s.fy * h); else applyPos(w - 6, h * 0.55);   // default: right edge, a bit below the middle
  }
  function snapToEdge() {
    if (!CONFIG.snap) return;
    const r = fab.getBoundingClientRect(), left = r.left + r.width / 2 < window.innerWidth / 2;
    applyPos(left ? CONFIG.edgePadding : window.innerWidth - r.width - CONFIG.edgePadding, r.top);
  }

  /* ---- 7. EXISTENCE (not the scroll-hide: that is CSS) ---- */
  // WHY: the button is only "there" when it is enabled, no dialog covers the page, and the page can really scroll. Hiding while scrolling is done by the shared CSS rule.
  const coasting = () => Math.abs(curV) > CONFIG.stopThreshold;
  function paint() {
    const show = enabled && !destroyed && !document.querySelector('dialog[open]') && (dragging || coasting() || scrollableNow());
    if (fab.classList.contains('is-hidden') === !show) return;
    fab.classList.toggle('is-hidden', !show);
    if (show) { const r = fab.getBoundingClientRect(); applyPos(r.left, r.top); }                // WHY: after showing, make sure it is fully on the screen
    try { window.dispatchEvent(new CustomEvent('mf-smartfab:visibility', { detail: { visible: show } })); } catch (e) { /* ignore */ }
  }

  /* ---- 8. THE JOYSTICK SPEED CURVE ---- */
  // offset = finger distance from the start point (+ = down). Inside the dead zone = 0. Then min..max with a curve, times the slow acceleration.
  function speedFor(offset, dur) {
    const a = Math.abs(offset) - CONFIG.deadZone; if (a <= 0) return 0;
    const full = Math.max(80, window.innerHeight * CONFIG.fullSpeedOffset) - CONFIG.deadZone;
    const n = clamp(a / full, 0, 1);
    const base = CONFIG.minScrollSpeed + Math.pow(n, CONFIG.curve) * (CONFIG.maxScrollSpeed - CONFIG.minScrollSpeed);
    const accel = 1 + clamp(dur / CONFIG.accelerationDuration, 0, 1) * (CONFIG.accelerationMultiplier - 1);
    return Math.sign(offset) * Math.min(CONFIG.maxScrollSpeed, base * accel) * CONFIG.speedFactor;
  }

  /* ---- 9. THE ANIMATION LOOP ---- */
  function hold() { try { if (window.MFUi) window.MFUi.hold(1200); } catch (e) { /* the page keeps working without it */ } }   // WHY: tell the app "this scroll is mine": other buttons must not flicker
  function startLoop() { if (raf !== null) return; prevFrame = performance.now(); raf = requestAnimationFrame(frame); }
  function frame(ts) {
    raf = null; if (destroyed) return;
    const dt = Math.min((ts - prevFrame) / 1000, 0.05); prevFrame = ts;
    if (dragging) tgtV = speedFor(lastY - originY, ts - dragStart);                        // the wanted speed follows the finger's distance from the start point
    const tc = Math.abs(tgtV) < Math.abs(curV) ? CONFIG.decelerationTime : CONFIG.smoothingTime;
    curV += (tgtV - curV) * (1 - Math.exp(-dt / tc));
    if (Math.abs(curV) > 0.01) {
      const s = scroller();
      // WHY no permanent stop at the top / bottom: at the end of the page we just do not move this frame. If the app loads another chapter, the next frame scrolls on.
      acc += curV * dt; const step = Math.trunc(acc);                                      // only whole pixels are sent; the rest is kept for the next frame
      if (step) { acc -= step; hold(); try { s.w.scrollBy(0, step); } catch (e) { curV = tgtV = 0; } }
    }
    if (!dragging && Math.abs(curV) < CONFIG.stopThreshold && Math.abs(tgtV) < 0.01) { curV = 0; acc = 0; paint(); return; }   // the glide is over: the loop ENDS (no idle cost)
    raf = requestAnimationFrame(frame);
  }

  /* ---- 10. POINTER INPUT ---- */
  fab.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    dragging = true; pointerId = e.pointerId; lastX = e.clientX; lastY = originY = e.clientY; dragStart = performance.now();
    tgtV = 0; fab.classList.add('is-dragging'); paint(); hold();
    try { fab.setPointerCapture(e.pointerId); } catch (err) { /* capture can fail on odd WebViews: dragging still works inside the button */ }
    startLoop();
  }, { signal });
  fab.addEventListener('pointermove', e => {
    if (!dragging || e.pointerId !== pointerId) return; e.preventDefault();
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    const r = fab.getBoundingClientRect(); applyPos(r.left + dx, r.top + dy);              // the button follows the finger
    lastX = e.clientX; lastY = e.clientY;                                                   // the loop reads lastY to get the distance from the start point
    if (Math.abs(lastY - originY) <= CONFIG.deadZone) dragStart = performance.now();      // back at the start point: the acceleration clock restarts
    startLoop();
  }, { signal });
  function finish(e) {
    if (!dragging || (e && e.pointerId !== undefined && e.pointerId !== pointerId)) return;
    dragging = false; pointerId = null; fab.classList.remove('is-dragging'); tgtV = 0;
    snapToEdge(); setTimeout(savePos, 230);                                                 // saved after the snap animation ends
    startLoop();                                                                             // the loop lets the speed fade out smoothly, then ends
  }
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => fab.addEventListener(n, finish, { signal }));

  /* ---- 11. KEYBOARD ---- */
  function keyScroll(amount) { const s = scroller(); hold(); try { s.w.scrollBy({ top: amount, behavior: 'auto' }); } catch (e) { /* ignore */ } }
  fab.addEventListener('keydown', e => {
    const s = scroller(), h = s.w.innerHeight;
    switch (e.key) {
      case 'ArrowUp': e.preventDefault(); keyScroll(-CONFIG.keyboardScrollAmount); break;
      case 'ArrowDown': e.preventDefault(); keyScroll(CONFIG.keyboardScrollAmount); break;
      case 'PageUp': e.preventDefault(); keyScroll(-h * 0.8); break;
      case 'PageDown': e.preventDefault(); keyScroll(h * 0.8); break;
      case 'Home': e.preventDefault(); hold(); s.w.scrollTo(0, 0); break;
      case 'End': e.preventDefault(); hold(); s.w.scrollTo(0, maxOf(s)); break;
      default: return;
    }
  }, { signal });

  /* ---- 12. WINDOW EVENTS ---- */
  window.addEventListener('resize', () => { const r = fab.getBoundingClientRect(); applyPos(r.left, r.top); savePos(); paint(); }, { passive: true, signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { tgtV = curV = 0; } }, { signal });   // WHY: no animation keeps running in a hidden tab
  // WHY a slow check and no scroll listener: the old version listened to every scroll and polled every second. Now it only asks every 1.5 s (and only while the tab is visible).
  checkTimer = setInterval(() => { if (!document.hidden) paint(); }, CONFIG.checkEvery);

  /* ---- 13. START + API ---- */
  document.head.appendChild(style); document.body.appendChild(fab); restorePos();
  setTimeout(paint, 400);
  window.MangaFlowSmartFab = {
    config: CONFIG,
    setConfig: o => { Object.keys(o || {}).forEach(k => { if (k in CONFIG && typeof o[k] === typeof CONFIG[k]) CONFIG[k] = o[k]; }); },   // WHY: only known settings with the right type are accepted
    setEnabled: on => { enabled = !!on; if (!enabled) { tgtV = curV = 0; } paint(); },
    show: () => { enabled = true; paint(); }, hide: () => { enabled = false; paint(); },
    resetPosition: () => { try { localStorage.removeItem(CONFIG.storageKey); } catch (e) { /* ignore */ } restorePos(); },
    state: () => ({ enabled, dragging, speed: Math.round(curV), exists: !fab.classList.contains('is-hidden') }),   // WHY: for tests and the App info report
    destroy: () => { destroyed = true; clearInterval(checkTimer); if (raf !== null) cancelAnimationFrame(raf); ac.abort(); fab.remove(); style.remove(); delete window.MangaFlowSmartFab; }
  };
})();
