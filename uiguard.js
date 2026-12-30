/* =====================================================================
   MangaFlow - uiguard.js   (ROUND 87: the "every floating button behaves the same" guard)
   ---------------------------------------------------------------------
   WHY it exists:
     The rule is: every small floating button hides while you scroll DOWN and comes back when you scroll UP - except the full-screen button.
     Before, each new button had to be added by hand to a list in style.css, and the draggable scroll button was forgotten. A forgotten button
     stays on screen and covers the pictures.
   HOW it works:
     1. style.css has ONE shared rule for the class "mf-autohide" (opacity 0 while body.scrolling or body.p2-hide).
     2. This file looks at the page (at start, and again a moment after anything is added) for small buttons that are pinned to the screen
        (position: fixed, not bigger than 96 px). Any such button that has no hide rule yet gets the class "mf-autohide".
     3. It never touches: dialogs and pop-ups, toasts, big bars, the full-screen buttons, and anything marked data-mf-keep.
     4. window.MFUiGuard.report() lists what it tagged (shown in Settings > Updates > App info) so you can see it works.
   HOW to opt out: add the attribute data-mf-keep to a button that must always stay visible.
   HOW to IMPROVE: also look inside the Browser-tab frame, or add a visual "unhidden" warning in the test page.
   ===================================================================== */
(() => {
  'use strict';
  if (window.MFUiGuard) return;                                   // a second load does nothing
  const KEEP_IDS = new Set(['btnFsNav', 'btnFsMenu', 'btnFsDl', 'fsExit', 'fsRead']);   // the full-screen buttons (the one allowed exception)
  const KNOWN_CLASSES = ['ui-hide', 'mf-autohide'];               // elements that already have a hide rule
  const KNOWN_IDS = new Set(['fabRead', 'btnOrigSite', 'mfSlider', 'mfWheel', 'mfEdge']);   // old buttons with the id list in style.css
  const tagged = [];                                              // what this guard added (for the report)
  let timer = null;

  // WHY: decide if an element is a small floating button. HOW: pinned (position fixed), small, and not inside a dialog or a pop-up.
  function isFloatingButton(el) {
    if (!(el instanceof HTMLElement) || el.hasAttribute('data-mf-keep') || KEEP_IDS.has(el.id)) return false;
    if (KNOWN_IDS.has(el.id) || KNOWN_CLASSES.some(c => el.classList.contains(c))) return false;
    if (el.closest('dialog, [role="dialog"], [role="alert"], [role="status"], #toast, .toast, [data-mf-keep], .fs-btn')) return false;
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' || cs.display === 'none') return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || r.width > 96 || r.height > 96) return false;   // big bars / panels are not "buttons"
    const isButton = el.tagName === 'BUTTON' || el.tagName === 'A' || el.getAttribute('role') === 'button' || el.tabIndex >= 0;
    return isButton;
  }

  // WHY: one scan. HOW: look at the direct children of <body> and of the main screens only (cheap; floating buttons live there).
  function scan() {
    timer = null;
    const roots = [document.body, document.getElementById('start'), document.getElementById('reader'), document.getElementById('browserWrap')].filter(Boolean);
    roots.forEach(root => {
      for (const el of root.children) {
        try { if (isFloatingButton(el)) { el.classList.add('mf-autohide'); tagged.push(el.id || el.className || el.tagName); } } catch (e) { /* one odd element must not stop the scan */ }
      }
    });
  }
  const later = () => { if (timer === null) timer = setTimeout(scan, 800); };   // debounce: many changes = one scan

  const mo = new MutationObserver(later);
  mo.observe(document.body, { childList: true });                 // only "something was added to the page", never attribute changes = very cheap
  window.addEventListener('mf-smartfab:visibility', later);
  setTimeout(scan, 1200); setTimeout(scan, 4000);                 // buttons built a little after start (profiles.js, pwa.js ...)

  window.MFUiGuard = {
    scan,
    report: () => ({ tagged: tagged.slice(), floating: [...document.querySelectorAll('body > *')].filter(e => { try { return getComputedStyle(e).position === 'fixed' && e.getBoundingClientRect().width <= 96 && e.getBoundingClientRect().width > 0; } catch (x) { return false; } }).map(e => ({ id: e.id || e.tagName, autohide: e.classList.contains('mf-autohide') || e.classList.contains('ui-hide') || KNOWN_IDS.has(e.id), keep: KEEP_IDS.has(e.id) || e.hasAttribute('data-mf-keep') })) })
  };
})();
