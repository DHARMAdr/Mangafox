/* =====================================================================================================================================================================================
   MangaFlow SITE ADAPTER  (round 80)  -  makes the buttons of the OTHER site work on Page 2 (the "site view") without ever running that site's own code.

   THE PROBLEM
     Page 2 shows another website inside a locked frame. For your safety MangaFlow never runs that site's scripts. A site's script normally opens its theme menu, switches dark/light mode, opens
     pop-up windows, tabs and "read more" boxes, so on Page 2 those buttons did nothing (or the menus stayed open as plain text).

   THE IDEA  (three layers, from simple to clever)
     LAYER 1  WIDGET LIBRARY.  Ready-made behaviours for the things almost every site has: Bootstrap dropdowns / collapses / tabs / modals / offcanvas, aria-expanded buttons, theme (dark/light)
              switches, "read more", search boxes that open, close (x) buttons. We watch the click and do the job ourselves.
     LAYER 2  SCRIPT READER  (the part that "writes the code by itself").  Before the site's scripts are thrown away, learn() READS them as plain text and looks for the common simple patterns:
                  jQuery   $('.btn').click(function(){ $('.menu').toggleClass('open'); })      $(document).on('click', '.x', ...)      $(this).next().slideToggle()
                  vanilla  document.querySelector('.btn').addEventListener('click', () => body.classList.toggle('dark'))     el.onclick = ...     onclick="toggleTheme()" in the HTML
              Every pattern becomes a tiny RULE  { trigger: '.btn', steps: [ {op:'toggleClass', target:'.menu', arg:'open'} ] }.  Rules are plain data, so there is nothing to execute: the small
              interpreter below (run) only knows a fixed list of safe operations (add/remove/toggle a class, show/hide, set an attribute). The site's code is NEVER run.
     LAYER 3  LAZY DEEP READ.  When a click is not understood by layer 1 or 2, the first time only, the site's own script FILES (same website, at most 3 files, 400 KB each) are downloaded
              through MangaFlow's normal servers, read the same way, and the click is tried again. The learned rules are remembered per website in this browser.
     MANUAL RULES  Settings can hold your own rules per website (localStorage 'mf_adapter_rules', see RULES FORMAT at the bottom), for a site that none of the layers understands.

   WHY JAVASCRIPT ONLY?  A web page can only run JavaScript; Python, Java etc. cannot run inside the page. So this "package" is JavaScript. It is a rule engine plus a generator of rules, which is how
   "code that creates code" can be done safely. The generator can later be made smarter (more patterns) without touching the rest of the site.

   HOW IT IS CONNECTED (app.js)
     - renderFrame()  calls  MangaFlowAdapter.learn(doc, base)  before the scripts are removed.
     - hookDoc()      calls  MangaFlowAdapter.hook(frameDocument, { host, fetchRaw })  once per page shown.
   Switch off: Settings > Site view > "Make buttons of the other site work" (or localStorage mf_adapter = "off").

   IMPROVE: more patterns (Vue / React "v-on"/"onClick" in bundled code is NOT readable this way), remember which rule worked, let the person "teach" a button by tapping it twice, share rules between profiles.
   ===================================================================================================================================================================================== */
(function () {
  'use strict';
  if (window.MangaFlowAdapter) return;

  /* ---- 1. tiny helpers ---------------------------------------------------------------------------------------------------------------------------------------------------- */
  // WHY: localStorage can be blocked (private mode); every use is wrapped. HOW: JSON in and out.
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } }
  };
  const enabled = () => { try { return localStorage.getItem('mf_adapter') !== '"off"' && localStorage.getItem('mf_adapter') !== 'off'; } catch { return true; } };
  const MAX_RULES = 400;                                          // safety: never keep more rules than this per website
  const MAX_SCRIPT = 400 * 1024;                                  // safety: a script file longer than this is not read
  let page = { host: '', rules: [], extUrls: [], extDone: false, base: '' };   // what we know about the page on screen right now
  const learnedKey = h => 'mf_adapter_learned:' + h;             // rules learned for a website (kept between visits)

  // WHY: a selector written by a site might be invalid for us. HOW: try it, answer an empty list on a problem.
  function all(root, sel) { try { return Array.from(root.querySelectorAll(sel)).slice(0, 200); } catch { return []; } }
  // WHY: cut a balanced { ... } block out of a script text. HOW: count the braces, ignoring the ones inside quotes. Returns the text between the outer braces, or ''.
  function block(text, openIdx) {
    let depth = 0, q = '', esc = false;
    for (let i = openIdx; i < text.length && i < openIdx + 20000; i++) {
      const c = text[i];
      if (q) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === q) q = ''; continue; }
      if (c === '"' || c === "'" || c === '`') { q = c; continue; }
      if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) return text.slice(openIdx + 1, i); }
    }
    return '';
  }
  // WHY: after "function (e)" or "(e) =>" there comes the body. HOW: from a position, skip the argument list and the arrow, then read the { block } (or a one-line arrow body up to ; or ) ).
  function handlerBody(text, from) {
    const rest = text.slice(from, from + 400);
    const m = /^\s*(?:function\s*[\w$]*\s*\([^)]*\)|\([^)]*\)\s*=>|[\w$]+\s*=>)\s*/.exec(rest);
    if (!m) return '';
    const at = from + m[0].length;
    if (text[at] === '{') return block(text, at);
    const end = text.slice(at, at + 400).search(/[;)\n]/);                          // a one-line arrow function
    return end < 0 ? '' : text.slice(at, at + end);
  }

  /* ---- 2. LAYER 2: reading scripts and writing rules --------------------------------------------------------------------------------------------------------------------- */
  // A selector inside a script is written as 'text', "text" ... ; "this" means the clicked thing.
  const SEL = '(this|\'[^\'\\n]{1,160}\'|"[^"\\n]{1,160}")';
  const unq = s => (s === 'this' ? 'this' : s.slice(1, -1));
  // jQuery step chain after a selector, e.g. .parent().next().find('.x')
  const CHAIN = '((?:\\s*\\.\\s*(?:parent|next|prev|siblings|children|closest|find|first|last|parents)\\([^)]*\\))*)';
  const reJqAct = new RegExp('(?:\\$|jQuery)\\(\\s*' + SEL + '\\s*\\)' + CHAIN + '\\s*\\.\\s*(toggleClass|addClass|removeClass|toggle|show|hide|slideToggle|slideDown|slideUp|fadeToggle|fadeIn|fadeOut|attr|css)\\(\\s*([^)]*)\\)', 'g');
  // vanilla:  document.querySelector('x') / document.getElementById('x') / document.body / document.documentElement / this / e.target   then .classList.add('c') ...
  const VAN = '(document\\.querySelector\\(\\s*(\'[^\'\\n]+\'|"[^"\\n]+")\\s*\\)|document\\.getElementById\\(\\s*(\'[^\'\\n]+\'|"[^"\\n]+")\\s*\\)|document\\.body|document\\.documentElement|this|(?:e|ev|event|evt)\\.(?:currentTarget|target))';
  const reVanClass = new RegExp(VAN + '\\s*\\.\\s*classList\\s*\\.\\s*(add|remove|toggle)\\(\\s*([^)]*)\\)', 'g');
  const reVanDisplay = new RegExp(VAN + '\\s*\\.\\s*style\\s*\\.\\s*(display|visibility)\\s*=\\s*([\'"][^\'"]*[\'"])', 'g');
  const reVanAttr = new RegExp(VAN + '\\s*\\.\\s*setAttribute\\(\\s*(\'[^\']+\'|"[^"]+")\\s*,\\s*(\'[^\']*\'|"[^"]*")\\s*\\)', 'g');

  // "a b" or "'a','b'" (arguments) -> ['a','b']
  const classes = arg => (String(arg).match(/['"]([^'"]*)['"]/g) || []).join(' ').replace(/['"]/g, ' ').split(/\s+/).filter(Boolean);
  function jqTarget(selTok, chain) {                                // jQuery target -> { sel, steps }
    const steps = [];
    String(chain || '').replace(/\.\s*(parent|next|prev|siblings|children|closest|find|first|last|parents)\(([^)]*)\)/g, (_m, name, a) => { steps.push({ name, arg: (a.match(/['"]([^'"]*)['"]/) || [, ''])[1] }); return ''; });
    return { sel: unq(selTok), steps: steps.slice(0, 4) };
  }
  function vanTarget(whole, qsel, idsel) {                          // vanilla target -> { sel, steps }
    if (qsel) return { sel: qsel.slice(1, -1), steps: [] };
    if (idsel) return { sel: '#' + idsel.slice(1, -1), steps: [] };
    if (/document\.body/.test(whole)) return { sel: 'body', steps: [] };
    if (/documentElement/.test(whole)) return { sel: 'html', steps: [] };
    return { sel: 'this', steps: [] };                               // this / e.target / e.currentTarget
  }
  // WHY: turn the text of ONE handler into a list of steps. HOW: look for each known pattern; the order in the text is kept.
  function stepsFrom(body) {
    const found = [];
    let m;
    reJqAct.lastIndex = 0;
    while ((m = reJqAct.exec(body))) {
      const t = jqTarget(m[1], m[2]), op = m[3], arg = m[4];
      if (op === 'toggleClass' || op === 'addClass' || op === 'removeClass') { const c = classes(arg); if (c.length) found.push({ at: m.index, op, target: t, arg: c.join(' ') }); }
      else if (op === 'attr') { const a = arg.match(/['"]([^'"]+)['"]\s*,\s*['"]([^'"]*)['"]/); if (a) found.push({ at: m.index, op: 'attr', target: t, name: a[1], value: a[2] }); }
      else if (op === 'css') { const a = arg.match(/['"](display|visibility)['"]\s*,\s*['"]([^'"]*)['"]/); if (a) found.push({ at: m.index, op: 'css', target: t, name: a[1], value: a[2] }); }
      else found.push({ at: m.index, op: /Toggle|^toggle$/.test(op) ? 'toggleShow' : /Down|^show$|In$/.test(op) ? 'show' : 'hide', target: t });
    }
    reVanClass.lastIndex = 0;
    while ((m = reVanClass.exec(body))) { const c = classes(m[5]); if (c.length) found.push({ at: m.index, op: m[4] + 'Class', target: vanTarget(m[1], m[2], m[3]), arg: c.join(' ') }); }
    reVanDisplay.lastIndex = 0;
    while ((m = reVanDisplay.exec(body))) found.push({ at: m.index, op: 'css', target: vanTarget(m[1], m[2], m[3]), name: m[4], value: m[5].slice(1, -1) });
    reVanAttr.lastIndex = 0;
    while ((m = reVanAttr.exec(body))) found.push({ at: m.index, op: 'attr', target: vanTarget(m[1], m[2], m[3]), name: m[4].slice(1, -1), value: m[5].slice(1, -1) });
    return found.sort((a, b) => a.at - b.at).map(s => { delete s.at; return s; }).slice(0, 12);
  }
  // WHY: find every "when THIS is clicked, do THAT" in a script text. HOW: the click-binding patterns below, each followed by handlerBody(). Named handlers (onclick="name()") are looked up as function name(...){...}.
  function readScript(text, out) {
    if (!text || text.length > MAX_SCRIPT) return;
    const add = (trigger, steps, delegated) => { if (trigger && steps.length && out.length < MAX_RULES) out.push({ trigger, steps, delegated: !!delegated }); };
    let m;
    // jQuery  $('sel').click(fn) / .on('click', fn)
    const reJq1 = new RegExp('(?:\\$|jQuery)\\(\\s*' + SEL + '\\s*\\)\\s*\\.\\s*(?:click\\(|on\\(\\s*[\'"]click(?:\\.[\\w-]+)?[\'"]\\s*,\\s*)', 'g');
    while ((m = reJq1.exec(text))) add(unq(m[1]) === 'this' ? '' : unq(m[1]), stepsFrom(handlerBody(text, reJq1.lastIndex)));
    // jQuery delegated  $(document).on('click', 'sel', fn)  /  $('body').on('click', 'sel', fn)
    const reJq2 = /(?:\$|jQuery)\(\s*(?:document|['"]body['"]|['"]html['"])\s*\)\s*\.\s*on\(\s*['"]click(?:\.[\w-]+)?['"]\s*,\s*(['"][^'"\n]{1,160}['"])\s*,\s*/g;
    while ((m = reJq2.exec(text))) add(m[1].slice(1, -1), stepsFrom(handlerBody(text, reJq2.lastIndex)), true);
    // vanilla  document.querySelector('sel').addEventListener('click', fn)   /  getElementById('id')
    const reV1 = /document\.(?:querySelector\(\s*(['"][^'"\n]+['"])\s*\)|getElementById\(\s*(['"][^'"\n]+['"])\s*\))\s*\.\s*addEventListener\(\s*['"](?:click|pointerdown|touchstart)['"]\s*,\s*/g;
    while ((m = reV1.exec(text))) add(m[1] ? m[1].slice(1, -1) : '#' + m[2].slice(1, -1), stepsFrom(handlerBody(text, reV1.lastIndex)));
    // vanilla  document.getElementById('id').onclick = fn
    const reV2 = /document\.(?:querySelector\(\s*(['"][^'"\n]+['"])\s*\)|getElementById\(\s*(['"][^'"\n]+['"])\s*\))\s*\.\s*onclick\s*=\s*/g;
    while ((m = reV2.exec(text))) add(m[1] ? m[1].slice(1, -1) : '#' + m[2].slice(1, -1), stepsFrom(handlerBody(text, reV2.lastIndex)));
    // vanilla  querySelectorAll('sel').forEach(b => b.addEventListener('click', ... ))  (all matching buttons get the same job; "this"/e.currentTarget inside means the clicked one)
    const reV3 = /document\.querySelectorAll\(\s*(['"][^'"\n]+['"])\s*\)\s*\.\s*forEach\(\s*(?:function\s*\(\s*([\w$]+)\s*\)|\(?\s*([\w$]+)\s*\)?\s*=>)\s*\{?\s*[\w$]+\s*\.\s*addEventListener\(\s*['"]click['"]\s*,\s*/g;
    while ((m = reV3.exec(text))) add(m[1].slice(1, -1), stepsFrom(handlerBody(text, reV3.lastIndex)));
  }
  // The functions that onclick="name()" attributes call: name -> its steps.
  function namedFunctions(texts) {
    const map = {};
    texts.forEach(t => {
      let m; const re = /function\s+([\w$]+)\s*\([^)]*\)\s*\{|(?:const|let|var)\s+([\w$]+)\s*=\s*(?:function\s*\([^)]*\)\s*\{|\([^)]*\)\s*=>\s*\{)|window\.([\w$]+)\s*=\s*function\s*\([^)]*\)\s*\{/g;
      while ((m = re.exec(t))) {
        const name = m[1] || m[2] || m[3], open = t.indexOf('{', m.index + m[0].length - 1);
        if (!name || open < 0 || map[name]) continue;
        const st = stepsFrom(block(t, open)); if (st.length) map[name] = st;
      }
    });
    return map;
  }
  // WHY: the real entry. Called by app.js BEFORE the scripts are removed from the page. doc = the original page, base = its address.
  // HOW: (1) read inline scripts, (2) look at onclick="..." attributes in the HTML and mark those elements (data-mf-oc="n") so the frame can find them again, (3) remember the script file
  //   addresses for the lazy deep read, (4) add the rules learned earlier for this website. Never throws.
  function learn(doc, base) {
    try {
      let host = ''; try { host = new URL(base).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
      const rules = [], texts = Array.from(doc.querySelectorAll('script:not([src])')).map(s => s.textContent || '').filter(Boolean);
      texts.forEach(t => readScript(t, rules));
      // onclick="toggleTheme()" or onclick="document.body.classList.toggle('dark')"
      const named = namedFunctions(texts); let n = 0;
      Array.from(doc.querySelectorAll('[onclick]')).slice(0, 300).forEach(el => {
        const code = el.getAttribute('onclick') || '';
        let steps = stepsFrom(code.replace(/\bthis\b/g, 'this'));
        const call = /^\s*(?:return\s+)?([\w$]+)\s*\(/.exec(code);
        if (!steps.length && call && named[call[1]]) steps = named[call[1]];
        if (steps.length && rules.length < MAX_RULES) { n++; el.setAttribute('data-mf-oc', String(n)); rules.push({ trigger: '[data-mf-oc="' + n + '"]', steps, delegated: false }); }
      });
      const extUrls = Array.from(doc.querySelectorAll('script[src]')).map(s => { try { return new URL(s.getAttribute('src'), base).href; } catch { return ''; } })
        .filter(u => { try { const h = new URL(u).hostname.replace(/^www\./, ''); return h === host || h.endsWith('.' + host); } catch { return false; } })
        .filter(u => !/jquery|bootstrap|analytics|gtag|adsbygoogle|recaptcha|cloudflare|\.min\.js\?.*ver=[\d.]+$/i.test(u) || /theme|main|app|custom|script/i.test(u)).slice(0, 3);
      const old = LS.get(learnedKey(host), []);
      page = { host, rules: dedupe(rules.concat(Array.isArray(old) ? old : [], manualRules(host))), extUrls, extDone: false, base };
      return page.rules.length;
    } catch { return 0; }
  }
  function dedupe(list) { const seen = new Set(), out = []; list.forEach(r => { if (!r || !r.trigger) return; const k = r.trigger + '|' + JSON.stringify(r.steps); if (!seen.has(k) && out.length < MAX_RULES) { seen.add(k); out.push(r); } }); return out; }
  // RULES FORMAT (manual, per website) in localStorage 'mf_adapter_rules':
  //   { "example.com": [ { "trigger": ".dark-btn", "steps": [ { "op": "toggleClass", "target": { "sel": "body", "steps": [] }, "arg": "dark" } ] } ] }
  //   ops: toggleClass addClass removeClass toggleShow show hide attr (name,value) css (name,value)    target.steps: parent next prev siblings children closest find first last parents
  function manualRules(host) { const all2 = LS.get('mf_adapter_rules', {}); const r = all2 && all2[host]; return Array.isArray(r) ? r.slice(0, 100) : []; }

  /* ---- 3. the small, SAFE interpreter: only these operations exist ------------------------------------------------------------------------------------------------------- */
  // WHY: turn a rule target ("sel" + steps) into real elements of the frame page. HOW: start from the clicked element ('this') or from a selector, then apply the traversal steps.
  function resolve(d, target, clicked) {
    let els = target.sel === 'this' ? [clicked] : all(d, target.sel);
    (target.steps || []).forEach(s => {
      const next = [];
      els.forEach(el => {
        try {
          if (s.name === 'parent') next.push(el.parentElement);
          else if (s.name === 'parents') { let p = el.parentElement; while (p) { next.push(p); p = p.parentElement; } }
          else if (s.name === 'next') next.push(el.nextElementSibling);
          else if (s.name === 'prev') next.push(el.previousElementSibling);
          else if (s.name === 'siblings') Array.from(el.parentElement ? el.parentElement.children : []).forEach(c => { if (c !== el) next.push(c); });
          else if (s.name === 'children') Array.from(el.children).forEach(c => next.push(c));
          else if (s.name === 'closest') next.push(s.arg ? el.closest(s.arg) : el.parentElement);
          else if (s.name === 'find') all(el, s.arg || '*').forEach(c => next.push(c));
          else if (s.name === 'first') next.push(el);
          else if (s.name === 'last') next.push(el);
        } catch { /* a bad selector: skip */ }
      });
      els = next.filter(Boolean).slice(0, 200);
      if (s.name === 'first') els = els.slice(0, 1); if (s.name === 'last') els = els.slice(-1);
    });
    return els.filter(Boolean);
  }
  // WHY: show or hide. HOW: an element is "shown" when its inline style says so or it is visible; we only set inline styles (never run anything).
  function isHidden(el) { try { const v = el.ownerDocument.defaultView; return v.getComputedStyle(el).display === 'none' || el.hasAttribute('hidden'); } catch { return false; } }
  function run(d, rule, clicked) {
    let did = 0;
    rule.steps.forEach(st => {
      resolve(d, st.target || { sel: 'this', steps: [] }, clicked).forEach(el => {
        try {
          const cl = String(st.arg || '').split(/\s+/).filter(Boolean);
          if (st.op === 'toggleClass') cl.forEach(c => el.classList.toggle(c));
          else if (st.op === 'addClass') cl.forEach(c => el.classList.add(c));
          else if (st.op === 'removeClass') cl.forEach(c => el.classList.remove(c));
          else if (st.op === 'toggleShow') { if (isHidden(el)) { el.removeAttribute('hidden'); el.style.setProperty('display', 'block', 'important'); } else el.style.setProperty('display', 'none', 'important'); }
          else if (st.op === 'show') { el.removeAttribute('hidden'); el.style.setProperty('display', 'block', 'important'); }
          else if (st.op === 'hide') el.style.setProperty('display', 'none', 'important');
          else if (st.op === 'attr') el.setAttribute(String(st.name), String(st.value));
          else if (st.op === 'css' && /^(display|visibility)$/.test(st.name)) el.style.setProperty(st.name, String(st.value), 'important');
          else return;
          did++;
        } catch { /* ignore one element */ }
      });
    });
    return did;
  }
  // The rule's trigger matches the clicked element or one of its parents (delegated rules: any parent).
  function matchRule(rule, clicked) { try { return rule.trigger ? clicked.closest(rule.trigger) : null; } catch { return null; } }

  /* ---- 4. LAYER 1: the widget library ---------------------------------------------------------------------------------------------------------------------------------- */
  const THEME_WORDS = /(^|[^a-z])(dark|light|night|theme|darkmode|dark-mode|light-mode|switch-mode|color-scheme|mode-switch)([^a-z]|$)/i;
  const SKIP_NAV = /(^|[^a-z])(next|prev|previous|chapter|chapters|episode)([^a-z]|$)/i;     // the button bridge of app.js owns these
  const nameOf = el => [el.id, el.className && el.className.baseVal != null ? el.className.baseVal : el.className, el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('data-toggle'), el.getAttribute('data-bs-toggle'), el.getAttribute('name')].filter(Boolean).join(' ');
  function targetOf(el, d) {                                                                 // data-target="#id" / data-bs-target / href="#id" / aria-controls="id"
    const t = el.getAttribute('data-bs-target') || el.getAttribute('data-target') || el.getAttribute('href') || '';
    if (/^#[\w-]+$/.test(t)) return d.getElementById(t.slice(1));
    if (t && t !== '#') { const r = all(d, t); if (r.length) return r[0]; }
    const c = el.getAttribute('aria-controls'); if (c) { const r = d.getElementById(c.split(/\s+/)[0]); if (r) return r; }
    return null;
  }
  function setOpen(el, on) {                                                                 // open or close one box in every way sites use
    if (!el) return;
    el.classList.toggle('show', on); el.classList.toggle('open', on); el.classList.toggle('active', on); el.classList.toggle('in', on);
    if (on) { el.removeAttribute('hidden'); el.setAttribute('aria-hidden', 'false'); } else el.setAttribute('aria-hidden', 'true');
    if (el.classList.contains('modal') || el.classList.contains('offcanvas') || el.classList.contains('popup')) el.style.setProperty('display', on ? 'block' : 'none', 'important');
    if (el.classList.contains('collapse')) { el.style.setProperty('display', on ? 'block' : 'none', 'important'); }
    if (el.matches && el.matches('.dropdown-menu,.sub-menu,.dropdown-content,.theme-dropdown')) el.style.setProperty('display', on ? 'block' : 'none', 'important');
  }
  function openState(el) { return el.classList.contains('show') || el.classList.contains('open') || el.classList.contains('active') || (el.style && el.style.display === 'block'); }
  // WHY: remember a dark/light switch for the next page of the same website. HOW: the classes and data-theme that differ on <html>/<body> after a theme click are stored per host.
  function rememberTheme(d) {
    try {
      const snap = { h: d.documentElement.className, b: d.body ? d.body.className : '', a: {} };
      ['data-theme', 'data-bs-theme', 'data-mode', 'data-color-mode'].forEach(n => { const v = d.documentElement.getAttribute(n) || (d.body && d.body.getAttribute(n)); if (v) snap.a[n] = v; });
      LS.set('mf_adapter_theme:' + page.host, snap);
    } catch { /* ignore */ }
  }
  function restoreTheme(d) {
    try {
      const snap = LS.get('mf_adapter_theme:' + page.host, null); if (!snap) return;
      const apply = (el, cls) => { String(cls || '').split(/\s+/).filter(c => /dark|light|night|theme|mode/i.test(c)).forEach(c => el.classList.add(c)); };
      const wantDark = /dark|night/i.test(snap.h + ' ' + snap.b);
      // remove the opposite word first so we do not end up with both dark and light
      [d.documentElement, d.body].forEach(el => { if (el) { el.className = String(el.className).split(/\s+/).filter(c => !(wantDark ? /(^|-)light(-|$)/i.test(c) : /(^|-)dark(-|$)|night/i.test(c))).join(' '); } });
      apply(d.documentElement, snap.h); apply(d.body, snap.b);
      Object.keys(snap.a || {}).forEach(n => { d.documentElement.setAttribute(n, snap.a[n]); });
    } catch { /* ignore */ }
  }
  // returns true when the click was understood and handled
  function widget(d, el, ev) {
    const tog = (el.getAttribute('data-bs-toggle') || el.getAttribute('data-toggle') || '').toLowerCase();
    const name = nameOf(el);
    // close buttons
    if (el.matches('[data-dismiss],[data-bs-dismiss],.close,.btn-close,.modal-close,.popup-close,[aria-label="Close" i],[aria-label="close" i]')) {
      const box = el.closest('.modal,.popup,.offcanvas,.alert,.dropdown-menu,.notice,.banner,[role="dialog"]');
      if (box) { setOpen(box, false); box.style.setProperty('display', 'none', 'important'); ev.preventDefault(); return true; }
    }
    // Bootstrap style toggles
    if (tog) {
      const t = targetOf(el, d);
      if (tog === 'collapse' || tog === 'modal' || tog === 'offcanvas' || tog === 'popover') { if (t) { setOpen(t, !openState(t)); el.setAttribute('aria-expanded', String(openState(t))); ev.preventDefault(); return true; } }
      if (tog === 'dropdown') {
        const menu = el.nextElementSibling && el.nextElementSibling.matches('.dropdown-menu,ul,div') ? el.nextElementSibling : (el.parentElement && el.parentElement.querySelector('.dropdown-menu'));
        if (menu) { const on = !openState(menu); all(d, '.dropdown-menu.show,.dropdown-menu.open').forEach(m => { if (m !== menu) setOpen(m, false); }); setOpen(menu, on); el.setAttribute('aria-expanded', String(on)); ev.preventDefault(); return true; }
      }
      if (tog === 'tab' || tog === 'pill') {
        const t = targetOf(el, d);
        if (t) { const pane = t.parentElement; if (pane) Array.from(pane.children).forEach(c => { if (c.classList.contains('tab-pane')) { c.classList.remove('show', 'active'); } }); t.classList.add('show', 'active');
          const bar = el.closest('ul,nav,.nav'); if (bar) all(bar, '.active').forEach(a => a.classList.remove('active')); el.classList.add('active'); if (el.parentElement && el.parentElement.tagName === 'LI') el.parentElement.classList.add('active'); ev.preventDefault(); return true; }
      }
    }
    // WAI-ARIA tabs
    if (el.getAttribute('role') === 'tab' && el.getAttribute('aria-controls')) {
      const t = d.getElementById(el.getAttribute('aria-controls'));
      if (t) { const bar = el.closest('[role="tablist"]'); if (bar) all(bar, '[role="tab"]').forEach(x => { x.setAttribute('aria-selected', 'false'); const p = d.getElementById(x.getAttribute('aria-controls') || ''); if (p) { p.hidden = true; p.style.setProperty('display', 'none', 'important'); } });
        el.setAttribute('aria-selected', 'true'); t.hidden = false; t.style.setProperty('display', 'block', 'important'); ev.preventDefault(); return true; }
    }
    // a button that says it opens something (aria-expanded + aria-controls)
    if (el.hasAttribute('aria-expanded')) {
      const t = targetOf(el, d);
      if (t && !SKIP_NAV.test(name)) { const on = el.getAttribute('aria-expanded') !== 'true'; setOpen(t, on); el.setAttribute('aria-expanded', String(on)); ev.preventDefault(); return true; }
    }
    // theme / dark mode switch
    if (THEME_WORDS.test(name + ' ' + (el.textContent || '').slice(0, 30)) && !SKIP_NAV.test(name) && !el.closest('a[href]:not([href^="#"]):not([data-mf-href=""])')) {
      const root = d.documentElement, body = d.body, dark = /dark|night/i.test(root.className + ' ' + (body ? body.className : '') + ' ' + (root.getAttribute('data-theme') || '') + (root.getAttribute('data-bs-theme') || ''));
      const swap = el2 => { if (!el2) return; const cs = String(el2.className).split(/\s+/);
        const has = (re) => cs.some(c => re.test(c));
        if (dark) { cs.forEach(c => { if (/^(dark|dark-mode|night|dark-theme|theme-dark)$/i.test(c)) el2.classList.remove(c); }); if (!has(/^(light|light-mode|light-theme|theme-light)$/i)) el2.classList.add('light-mode'); }
        else { cs.forEach(c => { if (/^(light|light-mode|light-theme|theme-light)$/i.test(c)) el2.classList.remove(c); }); el2.classList.add('dark-mode', 'dark'); } };
      swap(root); swap(body);
      ['data-theme', 'data-bs-theme', 'data-mode', 'data-color-mode'].forEach(n => { if (root.hasAttribute(n)) root.setAttribute(n, dark ? 'light' : 'dark'); });
      if (!root.hasAttribute('data-theme') && !root.hasAttribute('data-bs-theme')) root.setAttribute('data-theme', dark ? 'light' : 'dark');
      rememberTheme(d); ev.preventDefault(); return true;
    }
    // "read more" / "show more" text boxes
    if (/(read|show|view)[-_ ]?more|more[-_ ]?(text|info)|expand|spoiler|toggle[-_ ]?text/i.test(name + ' ' + (el.textContent || '').trim().slice(0, 24))) {
      const box = el.previousElementSibling || (el.parentElement && el.parentElement.querySelector('[class*="summary"],[class*="desc"],[class*="content"],[class*="text"]'));
      if (box) { box.style.setProperty('max-height', 'none', 'important'); box.style.setProperty('height', 'auto', 'important'); box.style.setProperty('overflow', 'visible', 'important'); box.classList.toggle('expanded'); ev.preventDefault(); return true; }
    }
    // a search icon that opens a hidden search box
    if (/search[-_ ]?(toggle|icon|btn|button|trigger)|toggle[-_ ]?search/i.test(name)) {
      const box = (el.closest('header,nav,.header') || d).querySelector('form[role="search"],.search-form,.search-box,[class*="search-wrap"],[class*="search-popup"]');
      if (box) { setOpen(box, !openState(box)); box.style.setProperty('display', openState(box) ? 'block' : 'none', 'important'); ev.preventDefault(); return true; }
    }
    return false;
  }


  /* ---- 5b. ROUND 84 - LAYER 1b: more widgets + SELF-WRITING RULES ----------------------------------------------------------------------------------------------------- */
  // WHY: real sites have many more controls than Bootstrap ones: hover menus (no hover on a phone), accordions, FAQ boxes, "back to top", cookie banners, slider arrows and <select> boxes that jump to a page.
  //   The Browser tab must make them work like in Chrome/Firefox, without ever running the site's own scripts (they stay switched off for safety).
  // HOW: every helper below only changes inline styles / classes of the frame page (same safe actions as the rule interpreter). When a helper succeeds it WRITES A RULE for that control (selFor + steps) and saves it in the
  //   learned rules of the website (localStorage), so the next visit handles that control straight from the rule list, even before the helpers run. That is the "algorithm that writes new algorithms": the rule file of
  //   every website grows by itself from what actually worked. A rule that does nothing is simply skipped. Rules can be seen / copied / shared with MangaFlowAdapter.exportRules() and importRules(text).
  // IMPROVE: let the Troubleshoot tab show the rules of the current site and delete single ones; learn from <details> animations; detect hover-only menus by CSS :hover rules.
  const cssId = (d, s) => { try { return (d.defaultView.CSS || CSS).escape(s); } catch { return String(s).replace(/[^\w-]/g, ''); } };
  // a stable selector for one element: #id, else tag.class1.class2 (only plain class names), else '' (no rule can be written)
  function selFor(d, el) {
    if (el.id && /^[A-Za-z][\w-]{0,60}$/.test(el.id) && d.querySelectorAll('#' + cssId(d, el.id)).length === 1) return '#' + cssId(d, el.id);
    const cs = Array.from(el.classList || []).filter(c => /^[A-Za-z][\w-]{1,40}$/.test(c) && !/^(show|open|active|is-|has-|hover|focus|current|selected|expanded|collapsed)/i.test(c)).slice(0, 2);
    return cs.length ? el.tagName.toLowerCase() + cs.map(c => '.' + cssId(d, c)).join('') : '';
  }
  // WHY: save a rule that just worked. HOW: trigger = selector of the clicked control; the learned list is capped (MAX_RULES) and de-duplicated.
  function learnRule(d, el, steps) {
    try {
      const trigger = selFor(d, el); if (!trigger || !steps || !steps.length) return;
      page.rules = dedupe(page.rules.concat([{ trigger, steps, auto: 1 }]));
      LS.set(learnedKey(page.host), page.rules.slice(0, MAX_RULES));
    } catch { /* never break a click */ }
  }
  const realHref = el => { const h = (el.getAttribute && (el.getAttribute('data-mf-href') != null ? el.getAttribute('data-mf-href') : el.getAttribute('href'))) || ''; return !(h === '' || h === '#' || /^javascript:/i.test(h) || /^#/.test(h)); };
  const NEXT1 = [{ name: 'next' }];
  function extras(d, el, ev) {
    const name = nameOf(el), isLink = el.tagName === 'A' && realHref(el);
    if (isLink || SKIP_NAV.test(name)) return false;
    // (a) menu with a sub-menu (hover menus: tap = open / close). Only when the control itself goes nowhere.
    const holder = el.closest('li,.menu-item,.nav-item,.dropdown,[class*="has-children"],[class*="menu-item"]');
    const sub = holder && Array.from(holder.children).find(c => c !== el && c.matches && c.matches('ul,.sub-menu,.submenu,.dropdown-menu,.mega-menu,[class*="sub-menu"],[class*="submenu"],[class*="dropdown-content"]'));
    if (sub && (el.tagName !== 'A' || !realHref(el))) {
      const on = isHidden(sub) || !openState(sub);
      all(holder.parentElement || d, '.open,.show,.active').forEach(x => { if (x !== holder && x.contains && !x.contains(holder)) { x.classList.remove('open', 'show'); const s2 = Array.from(x.children).find(c => c.matches && c.matches('ul,.sub-menu,.submenu,.dropdown-menu')); if (s2) s2.style.setProperty('display', 'none', 'important'); } });
      holder.classList.toggle('open', on); holder.classList.toggle('show', on); sub.classList.toggle('show', on);
      sub.removeAttribute('hidden'); sub.style.setProperty('display', on ? 'block' : 'none', 'important');
      if (sub === el.nextElementSibling) learnRule(d, el, [{ op: 'toggleShow', target: { sel: 'this', steps: NEXT1 } }]);
      ev.preventDefault(); return true;
    }
    // (b) accordion / FAQ / "click the title to open the text" blocks: control followed by a hidden or panel-like box
    const nx = el.nextElementSibling;
    if (nx && /accordion|faq|collaps|spoiler|expand|question|toggle|panel|dropdown|drop-down|reveal|details/i.test(name + ' ' + String(el.parentElement && el.parentElement.className || '')) &&
        (isHidden(nx) || /panel|content|answer|body|collapse|inner|text|desc/i.test(String(nx.className)))) {
      const on = isHidden(nx) || !openState(nx);
      nx.classList.toggle('show', on); nx.classList.toggle('open', on); el.classList.toggle('active', on); el.setAttribute('aria-expanded', String(on));
      nx.removeAttribute('hidden'); nx.style.setProperty('display', on ? 'block' : 'none', 'important'); nx.style.setProperty('max-height', 'none', 'important');
      learnRule(d, el, [{ op: 'toggleShow', target: { sel: 'this', steps: NEXT1 } }]);
      ev.preventDefault(); return true;
    }
    // (c) "back to top"
    if (/back[-_ ]?to[-_ ]?top|scroll[-_ ]?(to[-_ ]?)?top|go[-_ ]?top|to[-_ ]?top|totop/i.test(name)) { try { d.defaultView.scrollTo({ top: 0, behavior: 'smooth' }); } catch { d.defaultView.scrollTo(0, 0); } ev.preventDefault(); return true; }
    // (d) cookie / consent banners: Accept, Agree, Got it, OK, Close -> hide the banner (nothing is sent anywhere)
    const banner = el.closest('[class*="cookie"],[id*="cookie"],[class*="consent"],[id*="consent"],[class*="gdpr"],[id*="gdpr"],[class*="notice-bar"],[class*="popup-notice"]');
    if (banner && /^(accept|agree|allow|got it|ok|okay|i agree|close|dismiss|no thanks|reject|decline|\u00d7|x)/i.test((el.textContent || el.getAttribute('aria-label') || '').trim().toLowerCase())) { banner.style.setProperty('display', 'none', 'important'); ev.preventDefault(); return true; }
    // (e) slider / carousel arrows: scroll the nearest slider track sideways by one page
    const arrow = /(^|[^a-z])(next|prev|previous|arrow|nav)-?(btn|button|arrow)?([^a-z]|$)/i.test(name) && el.closest('.carousel,.swiper,.slick-slider,.owl-carousel,.splide,.glide,[class*="slider"],[class*="carousel"]');
    if (arrow) {
      const box = arrow, track = [box].concat(all(box, '*')).find(x => x.scrollWidth > x.clientWidth + 20 && /auto|scroll|hidden/.test(d.defaultView.getComputedStyle(x).overflowX));
      if (track) { const back = /prev|left|back/i.test(name); track.scrollBy({ left: (back ? -1 : 1) * Math.max(120, track.clientWidth * 0.9), behavior: 'smooth' }); ev.preventDefault(); return true; }
    }
    return false;
  }
  // <select> that jumps to a page (chapter pick boxes, language boxes, "sort by" boxes). WHY: the site's onchange script never runs. HOW: when the chosen option's value is a web address or a path, the frame page opens it through the same
  //   link path as a normal link click (a hidden <a data-mf-href>), so app.js loads it like any other page. Selects inside a <form> that has no script are left to app.js (it submits forms).
  function selectJump(d, ev) {
    const sel = ev.target; if (!sel || sel.tagName !== 'SELECT') return;
    const code = (sel.getAttribute('onchange') || '') + ' ' + (sel.getAttribute('data-mf-onchange') || '');
    const val = (sel.value || '').trim(); if (!val || val === '#') return;
    const looksUrl = /^(https?:)?\/\//i.test(val) || /^\/[\w%.~-]/.test(val) || /\.(html?|php|aspx?)(\?|$)/i.test(val);
    if (!(looksUrl && (/location|href|window\.open|navigate|goto|jump|redirect/i.test(code) || !sel.form))) return;
    try {
      const url = new URL(val, page.base || d.baseURI).href, a = d.createElement('a');
      a.setAttribute('data-mf-href', url); a.setAttribute('href', '#'); a.style.display = 'none'; d.body.appendChild(a); a.click(); setTimeout(() => { try { a.remove(); } catch { /* ignore */ } }, 500);
    } catch { /* bad value: do nothing */ }
  }
  // share / back up the learned rules of this website (or all of them)
  function exportRules() { const out = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('mf_adapter_learned:') === 0) out[k.slice(19)] = LS.get(k, []); } } catch { /* ignore */ } return JSON.stringify({ learned: out, manual: LS.get('mf_adapter_rules', {}) }); }
  function importRules(text) {
    try { const j = JSON.parse(text); let n = 0;
      Object.keys(j.learned || {}).slice(0, 200).forEach(h => { if (/^[\w.-]{1,100}$/.test(h) && Array.isArray(j.learned[h])) { LS.set(learnedKey(h), j.learned[h].filter(r => r && typeof r.trigger === 'string' && Array.isArray(r.steps)).slice(0, MAX_RULES)); n++; } });
      Object.keys(j.manual || {}).slice(0, 200).forEach(h => { if (/^[\w.-]{1,100}$/.test(h) && Array.isArray(j.manual[h])) { const all2 = LS.get('mf_adapter_rules', {}); all2[h] = j.manual[h].slice(0, 100); LS.set('mf_adapter_rules', all2); n++; } });
      return n; } catch { return 0; }
  }

  /* ---- 5. LAYER 3: the lazy deep read of the site's own script files --------------------------------------------------------------------------------------------------- */
  async function deepRead(ctx) {
    if (page.extDone) return 0; page.extDone = true;
    const out = [];
    for (const u of page.extUrls.slice(0, 3)) { try { const js = await ctx.fetchRaw(u); if (typeof js === 'string') readScript(js, out); } catch { /* skip this file */ } }
    if (out.length) { page.rules = dedupe(page.rules.concat(out)); LS.set(learnedKey(page.host), page.rules.slice(0, MAX_RULES)); }
    return out.length;
  }

  /* ---- 6. the click listener put on the frame page --------------------------------------------------------------------------------------------------------------------- */
  function hook(d, ctx) {
    try {
      if (!d || d.mfAdapter || !enabled()) return; d.mfAdapter = true;
      ctx = ctx || {};
      restoreTheme(d);
      d.addEventListener('click', ev => {
        try {
          if (ev.defaultPrevented) return;                                   // the button bridge / link code of app.js already handled it
          const t = ev.target; if (!t || !t.closest) return;
          const a = t.closest('a[data-mf-href]');                            // real links to other pages belong to app.js
          if (a && !/^#/.test(a.getAttribute('data-mf-href') || '#')) return;
          // 1) learned rules (layer 2)
          let hit = 0;
          page.rules.forEach(r => { const el = matchRule(r, t); if (el && (hit += run(d, r, el)) > 0) { /* ran */ } });
          if (hit) { ev.preventDefault(); rememberTheme(d); return; }
          // 2) widget library (layer 1): the nearest control
          const el = t.closest('button,[role="button"],[role="tab"],summary,label,a,[data-toggle],[data-bs-toggle],[aria-controls],[aria-expanded],[class*="toggle"],[class*="close"],[class*="theme"],[class*="dark"],[class*="mode"],[class*="more"],[class*="search"],[class*="accordion"],[class*="faq"],[class*="spoiler"],[class*="collaps"],[class*="menu-item"],[class*="has-children"],[class*="top"],[class*="arrow"],[class*="swiper-button"],[class*="slick-"],[class*="owl-"],li,[class*="question"],[class*="title"],[class*="head"]');   // round 84: more control types (accordions, menus, sliders)
          if (el && widget(d, el, ev)) return;
          if (el && extras(d, el, ev)) return;                                   // round 84: hover menus, accordions, back-to-top, cookie banners, slider arrows (+ writes a rule)
          // 3) lazy deep read, then try the rules once more for this click (layer 3)
          if (el && ctx.fetchRaw && !page.extDone && page.extUrls.length) {
            deepRead(ctx).then(n => { if (!n) return; let h2 = 0; page.rules.forEach(r => { const e2 = matchRule(r, t); if (e2) h2 += run(d, r, e2); }); if (h2) rememberTheme(d); });
          }
        } catch { /* the adapter must never break a click */ }
      }, false);                                                              // bubbling: the page's own capture handlers (app.js) run first
      d.addEventListener('change', ev => { try { selectJump(d, ev); } catch { /* never break the page */ } }, false);   // round 84: <select> that jumps to a page
    } catch { /* never break the page */ }
  }

  // exposed for app.js and for tests
  window.MangaFlowAdapter = { version: 2, exportRules, importRules, learn, hook, _readScript: readScript, _stepsFrom: stepsFrom, _page: () => page, _run: run };
})();
