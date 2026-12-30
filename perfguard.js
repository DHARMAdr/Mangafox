/* =====================================================================
   MangaFlow - perfguard.js   (ROUND 87: the SELF-CORRECTING speed watchdog)
   ---------------------------------------------------------------------
   WHY it exists:
     After some updates the app felt slow again on phones. The usual causes are expensive looks (blur behind a button, big shadows, will-change layers) that
     are fine on a desktop but make a phone stutter while a chapter full of pictures scrolls. We cannot see the owner's phone, so the app now watches itself.
   HOW it works (short):
     1. While the page is being SCROLLED, it measures the time between screen frames with requestAnimationFrame (120 frames, or whatever was seen when scrolling stops, is one sample).
     2. A frame slower than 50 ms is "bad". If more than 18% of the frames of a sample are bad (and the sample has at least 40 frames), that sample is "janky".
     3. Two janky samples in a row switch on LITE MODE: body.mf-lite (style.css) turns off blur, shadows, will-change and glass looks. Nothing else changes.
     4. The choice is remembered (localStorage "mf_perf_state") so the next start is already light. Every 7 days it tries the full look again for one sample;
        if that sample is janky it goes back to lite (so a phone that needs lite never suffers for long, and a good phone gets its looks back).
     5. Settings > "Speed mode": Auto (this watchdog), Always lite, or Off (never lite). The state is shown in Settings > Updates > App info.
   WHY it is safe: it only adds/removes ONE class. It never changes data, never reloads the page, and never runs when the tab is hidden.
   HOW to IMPROVE: measure long tasks (PerformanceObserver "longtask") as a second signal; send the numbers to the admin Reports tab.
   API: window.MFPerf = { state(), setMode('auto'|'lite'|'off'), forceLite(bool), sampleNow() }.
   ===================================================================== */
(() => {
  'use strict';
  if (window.MFPerf) return;
  const KEY = 'mf_perf_state', MODE_KEY = 'mf_perf_mode';
  const BAD_FRAME_MS = 50, SAMPLE_FRAMES = 120, MIN_FRAMES = 40, BAD_SHARE = 0.18, RETRY_DAYS = 7;
  let st = { lite: false, since: 0, janky: 0, samples: 0, lastBad: 0, lastShare: 0 };
  try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* first run or blocked storage */ }
  const getMode = () => { try { return localStorage.getItem(MODE_KEY) || 'auto'; } catch (e) { return 'auto'; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* ignore */ } };
  function apply() {
    const m = getMode(), on = m === 'lite' || (m === 'auto' && st.lite);
    document.body.classList.toggle('mf-lite', on);
  }

  // ---- the sampler: runs only while the page really scrolls ----
  let scrolling = false, scrollTimer = null, raf = null, last = 0, frames = 0, bad = 0, strikes = 0, probe = false;
  function tick(ts) {
    raf = null;
    if (!scrolling || document.hidden) { if (frames >= MIN_FRAMES && !document.hidden) judge(); else { frames = bad = 0; last = 0; } return; }   // scrolling stopped: judge what was seen if it is enough
    if (last) { const d = ts - last; frames++; if (d > BAD_FRAME_MS) bad++; }
    last = ts;
    if (frames >= SAMPLE_FRAMES) { judge(); return; }
    raf = requestAnimationFrame(tick);
  }
  function judge() {
    const share = frames ? bad / frames : 0; st.samples++; st.lastShare = Math.round(share * 100);
    const janky = frames >= MIN_FRAMES && share > BAD_SHARE; frames = bad = 0; last = 0;
    if (getMode() !== 'auto') { save(); return; }
    if (janky) {
      strikes++; st.janky++;
      if (probe) { probe = false; st.lite = true; st.since = Date.now(); strikes = 0; }   // the retry with the full look was janky: back to lite
      else if (strikes >= 2 && !st.lite) { st.lite = true; st.since = Date.now(); strikes = 0; }
    } else { strikes = 0; if (probe) { probe = false; st.lite = false; st.since = 0; } }   // the retry was smooth: keep the full look
    apply(); save();
  }
  function startSample() { if (raf === null && !document.hidden) { frames = bad = 0; last = 0; raf = requestAnimationFrame(tick); } }
  function onScroll() {
    scrolling = true; clearTimeout(scrollTimer); scrollTimer = setTimeout(() => { scrolling = false; }, 250);
    startSample();
  }
  window.addEventListener('scroll', onScroll, { passive: true, capture: true });   // capture: also sees scrolls of inner elements

  // ---- every 7 days a lite phone tries the full look once ----
  function maybeProbe() {
    if (getMode() === 'auto' && st.lite && st.since && Date.now() - st.since > RETRY_DAYS * 86400000) { probe = true; st.lite = false; apply(); }
  }

  function boot() { maybeProbe(); apply(); }
  if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);

  window.MFPerf = {
    state: () => ({ mode: getMode(), lite: document.body.classList.contains('mf-lite'), auto: { ...st } }),
    setMode: m => { try { localStorage.setItem(MODE_KEY, ['auto', 'lite', 'off'].includes(m) ? m : 'auto'); } catch (e) { /* ignore */ } if (m === 'auto') { st.lite = false; st.since = 0; strikes = 0; save(); } apply(); },
    forceLite: on => { st.lite = !!on; st.since = on ? Date.now() : 0; save(); apply(); },
    sampleNow: startSample
  };
})();
