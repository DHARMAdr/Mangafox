# MANGAFLOW — Project Reference, Code Map & Build History
*GitHub repo: https://github.com/DHARMAdr/Mangat0 · Site: https://dharmadr.github.io/Mangat0/*
*Cloudflare Workers: `worker.js` (page/image proxy) and `accounts-worker.js` (cloud profiles, D1 database)*
*Last updated: Round 79 — 2026-12-06 · Only HTML, CSS and JavaScript are used (no build step, no frameworks).*

> This ONE file replaces every older copy. It has (1) the page naming we use, (2) what every file is for, (3) for every part of every file **why it exists / how it works / how it can be improved**, (4) the complete history up to the latest round, (5) how to continue with Claude.

---

## 0. Page names (used when talking about the site — they change NOTHING in the code)

| Name | What it is | Where in the code |
|------|-----------|-------------------|
| **Page 1** | The home / start page: search-or-paste-link box, Continue reading, Recent pages, Bookmarks. | `#viewport` content in `index.html`; `app.js` §6 (history lists), §7 (address bar) |
| **Page 2** | The "main site" view: any outside site or search result opened INSIDE MangaFlow like a mini browser (e.g. www.google.com, a manga site's home page). | `<iframe id="frame">`; `app.js` §3 (fetch through proxy), §7 (renderFrame, hookDoc), §7b (make sites look complete) |
| **Page 3** | Reading mode: chapters streamed one after another as images. | `#reader`, `#stream`; `app.js` §8–§11 |

Rule of thumb for scrolling: on **Page 2 and Page 3** scrolling DOWN hides the header and floating buttons, scrolling UP brings them back. Page 1 hides only the header.

---

## 1. What is MangaFlow?
A **static website** (GitHub Pages) that opens manga sites through CORS proxies, shows them cleanly (Page 2), detects chapter images and turns them into an endless-scroll reader (Page 3), with optional extras: cloud/local profiles, history, bookmarks, translation overlay (OCR), PDF download, wake-lock ("keep screen awake"), floating helper widgets and a built-in troubleshooter.

## 2. File map (what each file is for)

| File | Size (lines) | Purpose |
|------|--------------|---------|
| `index.html` | ~660 | Page shell, CSP `<meta>`, every button/dialog, loads all scripts with `?v=NN` cache-busting (now **44**). |
| `style.css` | ~1410 | All styling, light/dark themes, mobile rules, auto-hide rules. |
| `app.js` | ~7340 | The main program (sections 0–18 below). |
| `profiles.js` | ~980 | Profile window: sign-in, My history, Bookmarks, sync, Export, admin. |
| `translate.js` | ~880 | OCR (Tesseract) + translation overlay on reader images. |
| `boot.js` | 72 | Runs before first paint: theme + "Reopening…" cover + reload-loop guard. |
| `pdfmaker.js` | 556 | Tiny PDF writer (no library) used by the download feature. |
| `chapter-slider.js`, `reload-wheel.js`, `edge-slider.js` | 132/144/127 | Optional floating widgets (previous/next chapter slider, reload wheel, Top/End slider). |
| `troubleshoot-data.js` | 165 | Plain-text data for Settings → Troubleshoot. |
| `worker.js` | 232 | Cloudflare proxy Worker (deploy separately). |
| `accounts-worker.js` | 286 | Cloudflare accounts Worker with D1 database (deploy separately). |
| `_headers` | small | Security headers — **ignored by GitHub Pages** (only works on Cloudflare Pages/Netlify). The CSP in `index.html` is the one that really applies. |
| `googledb6fd0cf04d837f7.html` | tiny | Google Search Console ownership file. Keep it. |
| `.nojekyll` | empty | Tells GitHub Pages not to process files (needed for the `ocr/` folder names). |
| `ocr/` | 14 files | Tesseract.js, its worker, wasm cores and language data. Self-hosted so the CSP can stay strict. |

Load order: `boot.js` → `style.css` → `pdfmaker.js` → `app.js` → `translate.js` / `profiles.js` / widgets / `troubleshoot-data.js`.

---

## 3. Code map: WHY / HOW / IMPROVE, per file and per section

### 3.1 `app.js`
| § | Lines (≈) | WHY it exists | HOW it works | IMPROVE |
|---|-----------|---------------|--------------|---------|
| 0 Security basics | 41–68 | Stop outside pages or typed text from running code in our page. | `esc()` for HTML, `safeHttp()` allows only http/https links, CSP in `index.html`. | Add a Trusted Types policy. |
| 1 Small helpers | 69–133 | One place for tiny tools used everywhere. | `$`, `$$`, localStorage wrapper `LS` (prefix `mf_`, try/catch), timers, string cleaners. | Move helpers to a shared module. |
| 2 Settings + theme | 134–336 | Remember what the person chose. | One object `settings` saved in `mf_settings`; `applySettings()` writes classes/CSS variables. | Validate with a small schema when loading. |
| 3 Fetching through a CORS proxy | 337–546 | Browsers block reading other sites. | Tries proxies from the list in order, with timeouts/retries; decodes charset safely (`safeDecode`); `fixProxy` repairs pasted proxy URLs. | Rank proxies by recent success; use `Promise.any` for racing. |
| 4 URL helpers | 547–577 | Clean, compare and build URLs. | Resolve relative links, strip tracking, host helpers. | Use `URL` everywhere. |
| 4b Search engines | 578–635 | Typing words (not a link) must search. | Engine list; builds the search URL. | Let the user add engines. |
| 4c Own results page | 636–784 | Show results inside MangaFlow without a server. | Google programmable search / own list page. | Cache results. |
| 5 Errors, toast, busy, loading bar | 785–1083 | Tell the person what went wrong in plain words. | Big error dialog, small toasts, busy spinner (`wakeBusy` fixed in R43), top bar. | Add "copy details" everywhere. |
| 5b Polite requests | 1084–1133 | Don't hammer sites (they ban you). | Queue with spacing/limits. | Per-host adaptive delay. |
| 6 History lists (Page 1) | 1134–1296 | Recent pages, Continue reading, Bookmarks on the start page. | Arrays in localStorage; `listOf()` guards bad data; capped sizes. | Move to IndexedDB for big lists. |
| 7 Mini browser (Page 2) | 1297–1636 | Use MangaFlow as a browser. | `renderFrame()` sanitizes HTML and sets `frame.srcdoc`; `hookDoc(d)` attaches click/submit/error handlers **and (R44) the scroll-hide listener**; address bar, Back/Forward, `navSeq` guard against late answers. | Show a real progress % ; support POST forms. |
| 7b Making outside sites look complete | 1637–2239 | Proxied pages lose styles/images/lazy-load. | Rewrites URLs, loads lazy images, removes scripts, retries images through the proxy. | Per-site rule table in a JSON file. |
| 8 Chapter + image detection | 2240–2865 | Decide whether a page is a chapter and find its images. | Many heuristics (selectors, lazy attributes, JSON blobs, filename patterns); rejects "locked/removed" pages. | Score candidates instead of first match. |
| 8b Full chapter list | 2866–3755 | Chapter dropdown with ALL chapters. | Finds list on the page or the manga page; numeric parsing; fixes glued site-ids. | Cache lists per manga. |
| 9 Reading mode (Page 3) | 3756–4171 | Endless chapters. | `#stream` gets one block per chapter; IntersectionObserver loads next; `_fillTok` token stops stale fills (R43). | Virtualize far-away images. |
| 9b The keeper | 4172–4237 | Keep next chapters ready, heal failed images. | Periodic checks, re-fetch failed ones. | Back-off per host. |
| 10 Chapter navigation | 4238–4320 | Prev/next, home/end, dropdown. | `stepChapter(±1)`, menu open/close. | Remember last chapter per manga. |
| 9b' Reading upwards | 4321–4430 | Load earlier chapters on scroll up. | Prepend blocks while keeping scroll position. | — |
| 10b Free memory | 4431–4527 | Phones run out of RAM. | Clear chapter cache button, unload far images. | Auto-clear by memory pressure. |
| 11 Scroll tracking + auto-hide UI | 4528–4748 | Hide UI on scroll-down in reading mode. | Accumulators (14 px dead zone) → `body.scrolling`; `showUi/hideUi`. | Make dead zone a setting. |
| 12 PDF download | 4749–5133 | Save chapters as PDF. | Fetch images → `MangaPDFLib` → one file; translated text optional. | Web Worker for encoding. |
| 12b Range dialog | 5134–5385 | Choose which chapters to download. | `<dialog id="rangeDlg">`, size estimate. | Remember last range. |
| 12c Download manager + dock | 5386–5823 | Show progress, pause/cancel. | Floating dock list. | Resume after reload. |
| 13 Small-screen search bar | 5824–5839 | Space-saving search on phones. | Floating bar toggled by pill. | — |
| 14 Event wiring | 5840–6099 | Connect buttons/keys to functions. | `keydown` handler (Esc, N, P, T, C, Home, End, arrows, F11), Page 1 header-hide (`navHideInit`). | Replace if-chain by key→function map. |
| 15 Settings dialog + proxies | 6100–6351 | All options in one place. | Tabs, switches, proxy list editor. | Search box inside settings. |
| 16 Start-up + safety nets | 6352–6407 | Never leave a blank screen. | Boot order, reload-loop guard (`MF_RELOAD`), `mf_alive` session marker. | — |
| 17 Reports, watchers, troubleshooter | 6408–6718 | Help find problems fast. | Collects errors/diary; builds copyable report. | Anonymous opt-in telemetry. |
| 18 Google search, full screen, Top/End, remember page | 6719–7340 | Extras around navigation. | `#p=`/`#q=` hash, CSE loader, F11, edge slider hooks. | — |

**Page 2 scroll-hide (new, Round 44)** lives right after `hookDoc()` in §7: `p2ScrollHook(d)`, `p2Set()`, `p2Reset()`. WHY: the outside page is a same-origin `srcdoc` iframe (sandbox has `allow-same-origin`), so OUR script can listen to ITS `scroll` even though the page's own scripts are blocked. HOW: passive listener, 14 px dead zone, adds `.navbar.mf-hide` + `body.p2-hide`; a 450 ms lock after each change prevents a flicker loop (hiding the header makes the iframe taller; at the very bottom the browser clamps the scroll and fakes an "up" move). `updateNav()` removes both classes on every navigation. IMPROVE: make the dead zone a setting; handle pages with their own inner scroll container.

### 3.2 `profiles.js`
| Part | WHY | HOW | IMPROVE |
|------|-----|-----|---------|
| Storage + session (`LS`, `mf_session`, `tok()`) | Local mode works without a server; cloud mode adds a token. | `session = {user, role, cloud, token}`. | Encrypt local codes with WebCrypto. |
| Lists (`readLists`, `writeLists`, `mergeLists`, `CAP`) | Keep reads/books/recent merged between devices without duplicates. | Merge by id/url, cap sizes (recent 500, reads 500, books 2000). | Timestamps per item for true conflict resolution. |
| Cloud (`post`, `pullState`, `pushState`, `flush`, `syncAll`) | Sync with Cloudflare D1. | `post()` sends the token; `flush()` batches activity; `fetchFailed` stops stale cache use. | Retry queue with back-off. |
| CSS block | Look of the floating window. | `#mfProf …` rules; **R44:** `.mfp-kinds` (3 equal columns), `.mfp-chips`, dark date inputs. | Move to style.css. |
| `histBody()` / `applyHist()` / `listHtml()` | History list with search, All/Read/Download filter, From/To dates. | **R44:** the list lives in `#mfpHistList`; typing or changing a date redraws ONLY the list. Inputs are never recreated. | Pagination, undo on delete. |
| `onDate()` | One handler for `input` + `change` on date boxes. | Accepts only full `YYYY-MM-DD` (year ≥ 1990); empty = no limit; stamps `dateTouched`. | Debounce for huge lists. |
| `marksHtml()` | Bookmarks and Continue reading with × and bulk remove. | Checkbox set `view.bmSel`. | Push state right after delete (open item). |
| `render()` / `safeRender()` | One function builds the whole window; the lock stops two renders racing. | Async + `renderPending`. | Virtual DOM-like diff. |
| Click handler (`data-act`) | One place for all buttons: tab, kind, **dpreset (Today/7/30)**, dateall, open, delact, export, clear, sync, admin. | `switch`-like chain. | Map of handlers. |
| Click-outside close | Tap on the dark backdrop closes it. | pointerdown+click pair; **R44:** ignored for 800 ms after a date change and while a date box is focused (a tap that dismisses a phone's date picker is not a backdrop tap). | — |

### 3.3 `translate.js`
Sections (≈ line numbers): language tables and settings (58–200); Tesseract loader and worker (200–420, uses `ocr/`); text-box finding / merging (420–660); translation services — Chrome on-device, Google, MyMemory (660–840); overlay drawing + `MangaFlowTranslate.getPageData` for PDF (840–882).
WHY: read raw-language manga. HOW: OCR each reader image → group lines into bubbles → translate → draw a box over the bubble. R43 fixes: `hasOwnProperty` language check, MyMemory error handling, real-404-only caching of language files. IMPROVE: run OCR in a pool of workers; cache results per image hash; better bubble clean-up (inpainting).

### 3.4 `style.css`
Sections: 1 theme variables · 2 base reset · 3 buttons/inputs · 4 browser view (`.navbar`, `#viewport`, `#frame`, `#fabRead`, `#btnOrigSite`) · 4b search pill · 5 reader bar · 6 auto-hide (`.ui-hide`, `body.scrolling`) · 7 chapter column · 8 floating reader keys · 9 chapter dropdown · 10 toast/busy/settings · 10b PDF panel · 10c settings fits one screen · 11 big error · 12 failed page notices · 13+ later rounds (each marked ROUND n). **R44 (end of file):** `body.p2-hide` fades `#fabRead`, `#btnOrigSite`, `#mfSlider`, `#mfWheel`, `#mfEdge`.
WHY: one stylesheet = one cache entry. IMPROVE: split per feature; replace repeated media queries with container queries.

### 3.5 `index.html`
Head: CSP, `boot.js`, `style.css?v=44`. Body: `#browser` (navbar, start page, `#frame`), `#reader`, dialogs (`#settings`, `#rangeDlg`, error), floating buttons, script tags with `?v=44`. WHY the `?v=NN`: GitHub Pages caches files, so a changed `app.js` was invisible on phones until the number changed (found in R42). **Always bump the number when any file changes.** IMPROVE: generate the number from a build step or file hash.

### 3.6 Small files
- `boot.js` — runs in `<head>` before paint: theme colours, "Reopening where you were…" cover, reload-loop guard. IMPROVE: none needed.
- `pdfmaker.js` — copies original JPEG/PNG bytes into a PDF (no re-compression = fast, lossless). IMPROVE: more PNG modes, streaming output for huge PDFs.
- `chapter-slider.js` — drag a knob down = next chapter, up = previous. Optional: delete the `<script>` line and nothing breaks.
- `reload-wheel.js` — half turn right = reload this chapter; left = reload all open chapters.
- `edge-slider.js` — drag up/release = Top, down/release = End; works on Page 2 and Page 3.
- `troubleshoot-data.js` — symptoms/answers/prompts as plain data; add new entries without touching `app.js`.
- `worker.js` — CORS proxy. **`ALLOWED` is empty = anyone can use it. Fill it (or add a `TOKEN`) after testing.** IMPROVE: rate limit per IP.
- `accounts-worker.js` — sign-in, activity log, delete/clear endpoints (all need the token), bug reports, admin. IMPROVE: password hashing with a per-user salt and rate limiting on sign-in.

---

## 4. Round 44 — Full Change Log (2026-11-08)

1. **Page 2 scroll-hide (app.js §7, style.css).** Scrolling down inside an outside site hides the header and the floating buttons; scrolling up shows them, like reading mode. Reset on every navigation. Earlier comments (rounds 41/42) saying this was "technically impossible" were wrong and are corrected.
2. **My history filter buttons (profiles.js).** Read / Download / All were squeezed by two competing flex rules; the word "Download" overflowed. Now a 3-equal-column grid (`.mfp-kinds`), `nowrap`, centred, `line-height:1`.
3. **From/To date filter on phones (profiles.js).** Three real causes found: (a) the date text was drawn light-on-white on phones, so a picked date was invisible — dark styling + `color-scheme` + 16 px font (stops iOS zoom); (b) every change rebuilt the whole window, destroying the input while the native picker was open — now only the list redraws; (c) a tap that dismissed the picker could land on the dark backdrop and close the whole window — guarded. Added quick chips **Today / 7 days / 30 days / All dates**; boxes are empty when there is no limit; a half-typed year is ignored.
4. Search box in My history no longer loses the keyboard (list-only redraw).
5. Full sweep: every Settings tab, reading-mode keys (T, C, Esc, N, P, Home, End, arrows, PageDown, Space) and header buttons, add-on globals and the profile actions were re-tested in phone emulation — no errors.
6. Cache-busting number 43 → 44; this document rewritten.

Tests used: Playwright with mocked proxies (Pixel 7 and iPhone 13 emulation, Asia/Kolkata time zone).

## 4b. Round 45 — Chapter errors from the 2026-11-09 reports (app.js, index.html `?v=45`)

1. **roliascan.com "LOCKED or REMOVED" (Fist Demon of Mount Hua, ch 57).** The "lock" words were only the site's hidden placeholder ("Loading chapter… not available anymore") and its log-in pop-up. The real chapter is open: the pictures are filled in by the site's own script, but its preview picture is `…/0002.webp`. `probeNumbered()` always started at 0001 and stopped at the first missing number, so it found nothing. NOW it asks for 0, 1 and the sample together and starts at the lowest that exists. `noImagesError()` also stops saying LOCKED when the page has real previous/next links and no log-in/coins/premium words.
2. **arenascan.com "no images found" (Chapter 42).** The site answered the chapter address with ANOTHER series' page (the report shows a different title and 8 chapters), then MangaFlow read that wrong page. NOW `sentOtherPage()` compares the page's canonical address with the one asked for; on a mismatch the chapter is requested once more with a harmless `?mf=<time>` cache-buster, and if it is still wrong the message says plainly "the site answered with a DIFFERENT page", with both addresses in the details.
3. Not verified on the live sites (my workspace cannot open them); verified with mock copies of both pages. If a chapter still fails, send the new report — the details now include the asked and received addresses.

## 4c. Round 46 — Refresh/Home address bug + roliascan picture API (app.js, index.html `?v=46`)

1. **Refresh on the home page jumped back into reading mode; the address after Home was not clean.** ROOT CAUSE: a link such as `/Mangat0/?url=https://site/chapter` is meant to open once, but `rememberView()`, `rememberChapter()` and the failure clean-up all copied `location.search`, so `?url=` stayed in the address for ever. At the next start-up `?url=` was read first, opened as a user action (= reading mode) and even blocked the `#r=`/`#p=` memory. FIX: `cleanSearch()` (section 18a) removes `url` and `q` from every address write; start-up lets a saved `#r=/#p=/#q=` win over `?url=/?q=` and strips `?url=/?q=` at once with `replaceState`; `rememberChapter()` writes only while reading mode is on screen. RESULT (tested): reading → refresh = reading; Home → address is just `/Mangat0/`; refresh = Page 1; Page 2 refresh = Page 2.
2. **roliascan.com: pictures never found (3rd report).** The page is script-built ("Loading chapter…"). Round 45 fixed the numbered-picture start; this round adds `apiPictures()`: it reads the site's own chapter script through the proxy, looks for `/api/…`, `/ajax/…`, `fetch("…")` addresses, adds the ids found in the chapter address (361460) and preview-picture folder (361395), tries them plus common shapes, and takes the first JSON answer holding 2+ picture addresses. Every step is written to `picTrace` and printed in the error report under "Steps tried to find the pictures". HONEST LIMIT: I cannot open roliascan from my workspace, so this was proven with a mock site, not the real one. If it still fails, the new report lists what each address answered, which decides the next fix.

### Regression guard — fixed problems that must never come back
| Problem | Rule that prevents it |
|---|---|
| Home / refresh reopens reading mode | Never copy `?url=`/`?q=` into later addresses (`cleanSearch()`); hash memory beats `?url=`; write `#r=` only while `reader` is visible; `leaveReader()` clears the save timer. |
| Header/buttons cover Page 2 | `p2ScrollHook()` + `body.p2-hide`; keep the 450 ms lock. |
| Date filter dead on phones | Date inputs need explicit colours; update only `#mfpHistList`; ignore backdrop taps within 800 ms of a date change. |
| Phone shows old code | Bump every `?v=NN` in `index.html` on EVERY change (now 46). |
| False "LOCKED" | Lock words are only trusted when there are no real prev/next links or the text has log-in/coins/premium wording. |
| Numbered pictures start at 0002 | Probe 0, 1 and the sample; start at the lowest that exists. |
| Wrong series page from site | Compare canonical address; one cache-busted retry; honest message. |

## 4d. Round 47 — Sign-in problems (profiles.js, app.js, index.html `?v=47`)

Report: "page loaded 5 times in 27 s" + admin sign-in "does not submit". Findings: (1) the sign-in code itself works — tested in a phone-size browser with a mock accounts server (sign-in, reload, session saved, no errors), and with the server answering 500 / 403 / offline (each shows a message). A successful sign-in reloads the page ONCE by design, and the reload guard counted the person's own refreshes/retries as a "loop" (report said "none written" = nothing automatic). (2) So the likely cause is on the Cloudflare side (Worker down, variables, D1 binding, origin list, or the name locked for 15 minutes after 5 wrong codes). Changes: errors now say the usual cause in plain words (`hintFor`); a **Check server** button on the sign-in screen says only "Server connected successfully" (round 48: it no longer shows the address, version or delay, for security); the Sign-in button shows "Signing in…" and ignores a second tap; the loop report explains that own refreshes count.
Cloudflare checklist: Worker deployed; D1 binding named exactly `DB`; variables `ADMIN_USER` (text) and `ADMIN_CODE` (secret, 6 digits); optional `ALLOWED_ORIGINS` = `https://dharmadr.github.io`; open `<worker address>/ping` in a browser tab — it must show version 4; wait 15 minutes if the name was locked.

## 4e. Round 49 — Owner's server address hidden (profiles.js, `?v=49`)
The Server tab used to show the built-in accounts server address to anybody (a browser that once held the admin was remembered by `mf_admin_dev`). NOW the tab is visible to everyone (people may use their own server), but the real address is drawn ONLY while the signed-in person is the admin (`session.role === 'admin'`); others see an empty box and "built-in server in use". Leaving it empty keeps the built-in server working; anyone may save their own address (only in their own browser). HONEST LIMIT: the address still exists in `profiles.js` in the public repo; hiding it stops casual viewing only. Regression rule: never print `cloudUrl()` for a non-admin. Tested: guest with stale admin flag sees no address; signed-in admin does.

## 4f. Round 50 — Chapter pages on Page 2 (the site view) show all pictures (app.js, `?v=50`)
Report (comizy.io chapter): reading mode (Page 3) found the chapter, but the same page opened as a site (Page 2) had blank pictures. CAUSE: Page 2's `fixLazy()` only knew 5 lazy attribute names while reading mode's `imgAddressInfo()` knows many more and also scans every other attribute; and pictures whose address is only built by the site's script (pages 4+ had no address in the HTML) got nothing because Page 2 removes scripts. FIX: (1) `fixLazy()` now asks `imgAddressInfo()` whenever src is empty / a `data:` drawing / a loading placeholder; (2) before showing a page with 2+ empty picture slots, the caller reads the page's scripts as TEXT with `fromScripts()` (or the full `chapterPictures()` finder, max 6 s) and `renderFrame(doc, base, extraPics)` hands those addresses, in order, to the empty slots only. Never runs the site's code. Tested with a mock page: 3 attribute styles + 3 script-only pictures all load. Not tested on the real comizy.io (my workspace cannot open it). Regression rule: Page 2 and Page 3 must use the SAME address finder (`imgAddressInfo`). If a site's pictures still stay blank on Page 2, the picture host probably refuses outside referrers; the page's image-retry-through-proxy step (section 7b) is the next place to look.

## 4g. Round 51 — Site-view pictures blocked by "hotlink" protection (app.js, `?v=51`)
Round 50 did not cure comizy.io. Likely cause found by reading the code: Page 2's picture-retry (a) ran only for errors AFTER its listener existed, but a hotlink-refused picture fails in milliseconds, before the listener is attached, so the retry never happened; (b) used the FIRST proxy of the list with no Referer, while hosts like cmzcdn.org answer only when the request says it comes from the chapter page (reading mode uses YOUR OWN proxy + `&ref=<page address>`). FIX: `retryFrameImg()` (own proxy + `&ref=`), `sweepFrameImgs()` retries pictures that already failed (when the frame is hooked, when it finishes loading, and after 3 s). The diagnostic report has a new line "Site view pictures (round 51): N pictures, X loaded, Y without address, Z retried through the proxy, first failing host: …" — if chapters are still blank, copy the report WHILE the chapter is open on Page 2 and send it: that line says which of the causes remains. Tested with a mock whose picture host refuses everything except the proxy: before the fix all six blank, after all six load. Not verified on the real comizy.io.

## 4h. Round 52 — Chapter boxes that stay empty/stuck + the debug kit (app.js, `?v=52`)
Report: while reading, the first chapters showed but the 4th and 5th were missing until the site was reopened. Differential test (Round 43 files vs now, mock sites with plain / script-list / lazy pictures, 21-chapter list): identical results, so rounds 44-51 did NOT change normal chapter loading; the gap is a box that was never retried. CAUSE: the keeper (section 9b) healed only boxes flagged `data-failed`. A box that became EMPTY (fill replaced and never restarted) or stuck on its spinner had no flag, so nobody retried it. FIX: the keeper now flags a box seen empty for 20 s, or loading longer than 100 s (`_fillStart`), and step B refills it. Tested: two wiped boxes (4th, 5th) refilled by themselves within 40 s. NEW REPORT LINE: "Chapter boxes (round 52): list N chapters, boxes M | Chapter 4: 8 pictures | Chapter 5: EMPTY …" — if it happens again, copy the report while it is visible and send it.
**Debug kit** (outside the site, in `mangaflow-debug-kit.zip`): Playwright scripts with mock sites — `t10` Page 2 scroll-hide, `t11` profile history/date filter/Download buttons, `t14` refresh/Home/address, `t15-17` sign-in + server tab, `t18/t19` Page 2 pictures + hotlink retry, `t20` old-vs-new differential on chapter loading, `t21` self-heal. Run `node tNN.js <port>` with `python3 -m http.server <port>` in the project folder. Rule: before every release run them all.

## 4i. Round 53 — Whole-site audit: every button, shortcut, setting, profile and server option (app.js, `?v=53`)
The owner asked for a full debugger + troubleshooter run with a written report. Method and results are in `TEST_REPORT_ROUND53.md` (also sent as a file). 176 table-driven checks (phone Pixel 7 + desktop 1280x800) plus the older regression scripts ran. Three REAL bugs were found and fixed:
1. **Forward button never worked after Back** (Page 2). WHY: since round 39 history is native (`pushState`), but `updateNav()` still disabled Forward from the old page list (`hi >= hist.length-1`), which is always true after Back. HOW fixed: every pushState stores `{mfi: n}` (`navMax` = newest step); `updateNav()` enables Forward while `history.state.mfi < navMax`; a `popstate` listener refreshes the buttons. IMPROVE: drop the old `hist/hi` list completely.
2. **Esc while in browser full screen also closed reading mode** and left `body.fs` stuck (header hidden). HOW fixed: in the key handler, Esc with `document.fullscreenElement` only calls `leaveFs()` then `syncFs()`; Esc outside full screen still leaves reading.
3. **Header stayed hidden at the very top for up to 2.5 s after a key jump** (n / p / arrows). WHY: `showUi()` sat inside the `Date.now() > holdUi` gate. HOW fixed: `if (y < 40) showUi()` now runs before the gate.
Test-script lessons (not site bugs): settings controls live in tabs (click the tab first); with Slider/Edge ON the Top/End/Prev/Next keys are hidden by design; Esc with nothing open leaves reading mode by design; Page 2 toolbar slides away after scrolling down.

## 4j. Round 54 — nyxscans.com: one-picture chapter + false "font" warning (app.js, `?v=54`)
Report: `nyxscans.com/series/.../chapter-0` gave "No chapters or chapter images found"; Page 2 said "An icon / text font could not be loaded". Page data: only ONE real chapter picture (a long stitched .webp), a Next link, a React reader (`reader-shell`).
1. **Short chapters**: `looksLikeChapter()` needed 3+ pictures. HOW fixed: also a chapter when the address has a chapter number, the page has at least 1 real picture AND a Previous/Next chapter link. Verified with a mock (`work/audit/nyx.js`): old build = error, new build = reader opens with chapters 0 and 1.
2. **Font warning**: `fontBad` fired when ANY font failed. HOW fixed: warn only when an icon-style font failed or more than half of the fonts failed; the report now lists the failed font names ("fonts that failed (n of m): ...").
Not verifiable here (sandbox cannot reach nyxscans.com): whether the real chapter pictures load; check after hard refresh. If the chapter still fails, copy the report: look at the line "pictures with an address".

## 4k. Round 55 — Chapter audit: no more silent jumps from chapter 1 to 22 (app.js, `?v=55`)
Report (nyxscans, Roxana): boxes were Chapter 0, 1, 22..40; chapters 2–21 were missing and no error showed. Cause: the site's own list skipped them and the reader trusted the list.
**New algorithm** (all in app.js before `startReading`): `fillChapterGaps()` reads the number from each chapter address, finds every missing whole number between the first (or 0/1 if the first is small) and the last, and adds a guessed chapter (same address pattern). `verifyChapterList()` then fetches each guessed address in the background (3 at a time): pages with pictures stay, 404 / no pictures are removed from list and menu. `auditReport()` shows ONE pop-up "Chapter check" listing: chapters in the site's list, expected, gaps added, found, NOT on the original site, could not be checked, and (30 s later) chapters in the list but not shown in reading mode. The same text is in both diagnostic reports as "Chapter audit (round 55)".
Mock test `work/audit/gap.js`: list 0,1,22..30 + chapters 2–5 and 10–21 exist, 6–9 give 404 -> menu 0..5,10..30 and pop-up "missing on the site: 6, 7, 8, 9".
Limits: only sites whose chapter addresses contain "chapter/ch/episode + number"; sites with ID-only addresses are skipped (the report says "skipped"). Chapters NEWER than the newest listed are not searched yet. When reading starts from a chapter page whose series page cannot be found, the list is only the prev/next chain, so no gaps can be seen.

## 4l. Round 56 — Icon-only Reading button + BUTTON BRIDGE for script-driven chapter bars (app.js, index.html, style.css, `?v=56`)
1. **Reading mode button** (`#fabRead`) is now ONE small round book icon (44 px, no words; `aria-label`/`title` keep the name). WHY: the wide pill covered the original site.
2. **Button bridge** (app.js, block "ROUND 56 - BUTTON BRIDGE" just above `onFrameClick`). PROBLEM: nyxscans.com (React/Next.js) draws its Next / Previous / Chapters bar with script-driven `<button>`s that have no address; MangaFlow never runs a site's scripts, so they did nothing on Page 2. SOLUTION in 3 parts: (a) `classifyControl()` reads the meaning of the clicked control (aria-label, title, alt, small text, svg title, symbols > <, id/class names; words in English, Spanish, French, Portuguese, Indonesian, Turkish, German, Italian, Arabic, Chinese, Japanese, Korean) -> NEXT / PREVIOUS / LIST; (b) `navTargets()` finds the real addresses (the page's own links via `findNavLinks`, else the detected chapter list, else the same address with the number +1 / -1) and `openNavTarget()` opens them in Page 2; LIST opens our own `<dialog id="mfChapPick">` picker (`openChapterPicker`, loads the series page with `loadSeriesList` when needed, has a find box); controls carrying `data-href/data-url/data-link` are simply opened; (c) `markNavControls()` un-hides recognised controls the site keeps transparent until its script runs, and when a chapter page has NO recognisable buttons, `#p2NavBar` (3 tiny round buttons: previous, list, next) is shown by `updateP2Bar()`. Only active on chapter pages (`onChapterPage()`), never on search lists or ordinary pages, and real `<a>` links are untouched.
3. Test `work/audit/bridge.js` (mock Next-style page): Previous -> chapter 4, Next -> 5 -> 6, data-href button -> 11, list button opens picker with 12 items and picking chapter 2 opens chapter 2; page without any bar -> tiny bar Next/Previous/List all work. Full regression (176 checks + older scripts) still passes.
4. New file `MANGAFLOW_FULL_SITE.md`: the whole site (every source file, full CSS) plus guide, history and rebuild steps.

## 4m. Round 57 — arenascan: "Page 2 keeps loading", "reading shows chapter 1 then 20" (app.js, `?v=57`)
Report: arenascan.com `the-real-tycoon-all-by-myself-chapter-19`: Page 2 showed no chapters and "kept loading"; reading mode showed chapter 1 and then jumped to 20. The report itself had no error. NOT reproduced with a mock (a flat-address site with list "1, 20..30" opened chapters 1..30 correctly, with or without script-written pictures), so these are DEFENSIVE fixes plus better diagnostics:
1. `tryAutoRead` waited for the background chapter-list reader with no limit; the banner "Looking for chapters…" could stay for minutes on long split lists. Now it waits at most 20 s (race) and `setBusy` hides any banner after 120 s.
2. Chapter-audit verification (round 55) removed a guessed chapter when its page answered but showed no pictures in the HTML. Now only a real "not found" removes a chapter: HTTP 404/410, or a page titled 404/not found that does not mention the chapter number. A page that answers is kept and tried when reached.
3. Diagnostic reports now have "Site view chapter list (round 57)": chapters known, number range, whether the background reader has finished, and the banner text.
NEXT STEP if it happens again: send the report copied (a) from the error pop-up "Chapter check" if shown, and (b) while reading, so the lines "Chapter audit (round 55)" and "Site view chapter list (round 57)" show the real numbers.

## 4n. Round 58 — arenascan "dead" Prev/Next links (`#/prev/`, `#/next/`) (app.js, `?v=58`)
Facts read from the real site (WebFetch): chapter pages hold their pictures in plain `<img>` tags (chapter 19: 20 `.webp` on cdn.arenascan.com; chapter 2: 16 numbered `.jpg`), but **Prev / Next are `<a href="#/prev/">` / `<a href="#/next/">`** (wired by the site's script) and the series page `/manga/<slug>/` has a static list 1..32 with a dead "First Chapter" link `#/`.
Reproduced with a faithful mock (`work/audit/arena2.js`): clicking the site's own Next on Page 2 showed an error pop-up and the frame went cross-origin (the `#/…` address resolved against the real site). FIX: `isDeadAnchor()` (href empty, `#...`, `javascript:`) - such links are handled by the button bridge: words from the href text ("#/next/" -> "next"), the label and class names decide next / previous / list, then `openNavTarget()` opens the real chapter. `markNavControls()` also scans these anchors, so the tiny fallback bar is not shown when the site has its own. After the fix: site Next on chapter 19 opens chapter 20; reading mode lists 32 chapters.
NOT reproduced: "reading shows chapter 1 then 20" and empty chapter boxes (mock opens 1..32 fine). If it returns, send the report copied while reading (lines "Chapter boxes", "Chapter audit", "Site view chapter list", "Picture routes").

### Open items (not changed)
- Bookmark deleted in profile can reappear from the cloud until the next state push (push right after delete).
- `worker.js` `ALLOWED` is empty (open proxy) — fill it.
- Revoke the old Google API key that starts `AIzaSyC-cqQ0…` (it is public in the repo).
- A real phone's native date picker cannot be driven by Playwright; the fix was verified by logic and emulation. If it still misbehaves on one specific phone, tell Claude the model + browser.

---


## 4o. Round 59 — Page 2 spinner pictures + the Site-View Doctor in Troubleshoot (app.js, troubleshoot-data.js, index.html, `?v=59`)

**Report (arenascan, 2026-11-10/11):** Page 2 (site view) of a chapter "keeps loading" and shows no chapters, while reading mode (Page 3) works perfectly. The report said "9 pictures, 9 loaded, 0 retried" — i.e. the pictures "loaded" but were not the chapter.

**Root cause (found, reproduced with a mock, fixed):** the site (MangaStream/"mangareader" theme) puts a spinner drawing `readerarea.svg` in every picture slot and lets its own script (`ts_reader.run({... images:[...]})`) swap in the real pages. MangaFlow never runs a site's scripts. The "empty slot" rule only looked for slots with NO address, and a slot with `readerarea.svg` HAS an address, so nothing was filled and the spinner stayed for ever. Old code on the mock: 3 spinner pictures. New code: all 20 pages.

**Fixes**
1. `PLACEHOLDER_SRC` (new) recognises placeholder names (readerarea, blank, spacer, transparent, lazy, placeholder, loader, loading, spinner, 1x1...). They now count as EMPTY in `navigate()` (empty-slot rule), `fixLazy()` and the new `placePictures()`.
2. `placePictures(d, base, pics)` (new, taken out of `renderFrame`): fills empty/placeholder slots in page order, then ADDS the pictures the reader finder knows but the page has no slot for (after the last real picture, same box). Also runs when the page shows 3 or more FEWER pictures than its own scripts list.
3. **Site-View Doctor** (new, before `selfCheck`): `siteViewScan()` counts picture kinds (ok / placeholder / noaddr / failed / pending), asks the reader finder (`fromScripts`, `scanPictures`, `chapterPictures`) what the page SHOULD show and lists named problems: `P2-PLACEHOLDER`, `P2-MISSING`, `P2-FAILED`, `P2-STUCK-LOADING`, `P2-NOLIST`, `P2-NODOC`. `siteViewRepair()` repairs them (fill/add pictures, retry failed through proxies, switch off a never-ending loading bar/banner, load the chapter list from the series page). `siteViewFull()` builds the long detail report.
4. **Settings > Troubleshoot:** "Run checks" now shows those problems; "Fix automatically" runs the doctor; if something cannot be repaired it builds the COMPLETE report (diagnostic + site-view detail: every picture with state/attribute/address/size, class names, script counts, CSP blocks, hash, screen), shows it in a new box (`#fixReport`) and copies it. "Copy full report" and "Send report to server" include the site-view detail. New repair button "Repair this site page" and a new symptom in the guide. Report headers now say "build round 59".

**Tests (mock arenascan, Playwright):** old code = 3 spinners (reproduced); new = 20 pictures; healthy page shows "Site view looks right", no false alarm; broken page (spinners, 3 slots, loading bar stuck) is repaired by Fix automatically; page with spinners and no data anywhere produces the complete report.

**IMPROVE:** add more placeholder names when a new site reports a spinner; add a screenshot hint to the report.


## 4p. Round 60 — Page 2 picture order, full-screen "working" overlay, quiet background detection (app.js, style.css, `?v=60`)

**Report (arenascan chapter 14, build 59, 2026-11-11):** pictures now load (104 loaded) but (a) the chapter was split by "popular manga" thumbnails, (b) the note "Looking for the manga page…" stayed, and (c) after coming back from reading mode the automatic detection "overlapped" the site and blocked it.

**Root causes**
1. `placePictures()` added missing pages after the LAST real-looking picture of the page, which was a sidebar thumbnail. Now it walks the finder's list in order: a page already present is a marker, a missing one is inserted right after the previous marker (leading missing ones go before the first marker). Test: p0..p19 are consecutive, thumbnails stay after them.
2. `#busy` (the working note) was a FULL-SCREEN fixed overlay (`inset: 0`, z-index 55) that swallowed every tap. It is now a small pill at the bottom with `pointer-events: none`, so the site stays usable while detection runs.
3. `loadSeriesList()` never cleared its note ("Looking for the manga page…") when it finished; it now clears it at the end.
4. Background detection (`tryAutoRead`) now backs off when the person has touched/clicked the page (`cur.touched`, set by pointerdown in the frame and in `onFrameClick`), so it cannot pull them into reading mode while they use the site.

**IMPROVE:** a visible "Stop detecting" button on the pill; a setting to turn the quiet detection off for one site.


## 4q. Round 61 — Automatic picture watchdog for Page 2 + the Options Guide files (app.js, `?v=61`)

**Report (arenascan chapter 15):** pictures stayed "loading" (11 of 28 pending) until Settings > Troubleshoot > Fix automatically was pressed; then they loaded. The owner does not want to press it on every chapter.

**Root cause:** the old retry ran only for pictures that had already FAILED (error event) and only once. A picture that just HANGS (slow or silent host, big 690x8000 images, many at once) never fires an error, so nothing ever restarted it. The troubleshooter's "Fix automatically" restarted them by hand.

**Fix:** `kickImg(img)` restarts one picture through the next route (level 1 own proxy + `&ref=` page address, level 2 other proxies, level 3 same address + changing word). `frameWatch(page)` (started in `navigate()` after the page appears) looks at 4, 9, 16, 28, 45, 70 s: failed pictures are kicked at once, hanging ones from 9 s (max 6 per look), and from the 2nd look it runs the quiet Site-View Doctor when the scan finds placeholder/missing/stuck problems. New scan code `P2-STALLED` (pictures still pending after 12 s) is repaired with the same kicks. The watchdog stops when everything loaded or the person leaves the page, never runs on search lists or in reading mode, and its counters appear in the full report ("Picture watchdog").
**Test:** mock chapter where 8 pictures never answer directly: the old code never finished loading; the new code restarts them through the proxy and all 20 load.

**New core files:** `MANGAFLOW_GUIDE.md` and `MANGAFLOW_GUIDE.txt` list every button, shortcut, setting, server option, troubleshoot option and algorithm, with "FIX NOTE (Round N)" lines. Rule: update them with every change; never put private server names, profile names, passwords or keys in them. `MANGAFLOW_FULL_SITE.md` now contains the guide too, so the whole site (all code + guide + history) can be rebuilt from that one file with `node split.js`.

**IMPROVE:** make the look times a setting; show a small "retrying pictures" hint.


## 4r. Round 62 — "Related Series" links taken as chapters + Copy button for profile Reports (app.js, profiles.js, `?v=62`)

**Report (arenascan "A Corporate Underling Who Excels at Work 2", build 60/61):** reading mode showed "chapter 1 of 8", chapter boxes 2-8 stayed empty, the pop-up said "chapters 39, 50, 54, 70, 73, 135, 142 could not be shown", and a later pop-up said "Could not load Chapter 10: no images found" (page title "Master Wants Me Dead").

**Root cause (confirmed with the real site):** the opened page is a chapter whose address has NO word "chapter" (`/a-corporate-underling-who-excels-at-work-2/`). Its only "chapter-looking" links were the **Related Series** cards ("Half Blood Chapter 60" -> `/manga/half-blood/`, a different manga's SERIES page). The number came from the card text, so seven other manga were taken as chapters 39..142 of this one (8 "chapters"), and because there were 8 the code never fetched the real list (the series page `/manga/a-corporate-underling-who-excels-at-work/` has 89 chapters; chapters 1-10 are `/<name>-N/`, later ones `/<name>-chapter-N/`).
**Fixes (app.js)**
1. `detectChapters()`: a link whose address is just `<folder>/<name>/` (`SERIES_PAGE_PATH`: manga, series, comic(s), manhwa, manhua, webtoon, title, read...) with NO number in the address itself is a series page, not a chapter.
2. `guessSeriesUrls()`: also tries the name WITHOUT the trailing number (`-2`, `-chapter-14`) in every typical folder (`/manga/<name>/` is found), up to 8 guesses.
3. `pickSeries()`: when a site changes its address style half way, the other style's links `<name>-<number>` are added back (chapters 1-10 were lost before).
4. Troubleshoot "Run checks" in reading mode: new rows `RD-LIST-SERIES-LINKS` (list contains series-page links) and `RD-MANY-EMPTY` (half or more boxes empty).
**Mock test (`arena10.js`):** before: 8 boxes, 7 empty, menu 8. After: 89 chapters in the menu, chapter boxes fill.
**Profile > Reports:** every report now has a **Copy** button (profiles.js: `bugText` map, `copyplain()` with a hidden-text-box fallback for phones that block the clipboard, action `copybug`). Delete is unchanged. Test `copybug.js`: copy, fallback copy, delete.


## 4s. Round 63 — Script-built sites (drakecomic.net / Next.js): hidden readers, covers, titles, stylesheets, speed (app.js, `?v=63`)

**Report (drakecomic.net chapter, build 60):** reading mode worked but Page 2 did not look like arenascan's; the reader was titled "JavaScript Required"; Troubleshoot could not fix and made a report ("1 style sheet could not be loaded"); pictures took long to appear on every chapter.

**Root causes / fixes**
1. **Hidden reader (Page 2):** such sites keep the reader hidden (opacity 0 / visibility hidden / height 0) and show a full-screen "JavaScript Required" cover until THEIR script runs. MangaFlow never runs site scripts, and its checks only asked "did the picture load?". NEW `frameLook()` asks the browser how every chapter picture is really drawn (getComputedStyle up the parent chain) and finds covers; `unhideFrame()` switches those exact properties to visible with `!important` and removes covers (each change marked `data-mf-unhid`); `galleryFallback()` draws a plain strip of the chapter's pictures (own HTML+CSS) when the site still hides its reader. Runs automatically: quick looks at 0.8 / 2 / 3.5 s (no network), the watchdog looks from 4 s, and "Fix automatically". New problem codes `P2-HIDDEN`, `P2-COVER`; the full report lists how each picture was hidden, the covers, the parts made visible and whether the strip was used.
2. **Title:** an `<h1>` "JavaScript Required" was taken as the manga name. `detectTitle()` now ignores warning words and understands "Chapter 1: Chapter 1 - Name | Site" (`fromChapterFirst`).
3. **Style sheets:** `repairStyles()` repaired only 8 of 17 sheets, one at a time, no second chance ("All promises were rejected"). Now up to 24 sheets, 4 at a time, each failed sheet asked once more after a pause.
4. **Speed (reading mode):** first 3 pictures of the current and next chapter start eager when the box is filled; keeper preload window 4/6 pictures at once (was 3/4; +2 on 4g, 2 on 2g); keeper tick 0.8 s (was 1.5 s); the keeper runs at once when the chapter changes.
**Test (`drake1.js`, mock of a Next.js reader):** before = pictures hidden and cover shown; after = all visible within ~2.5 s, title "They Offered Their Loyalty", reading mode OK.
**IMPROVE:** a visible "Hide strip" button; measure real load times per host and choose routes from them.


## 4t. Round 64 — Style-sheet warning that was not a real problem; readable reasons (app.js, `?v=64`)

**Report (drakecomic, build 63):** "This page may look incomplete: 1 style sheet(s) could not be loaded" with the useless line "All promises were rejected (asked twice)" for `/_next/static/css/ef46...css`; 16 of 17 sheets were repaired.

**Why it was misleading:** the page's own `<link>` for that file is still in the page and the browser may load it by itself fine - MangaFlow only re-fetches sheets through the proxies so it can read them and fix font files. A refusal by the proxies (a 403/timeout, or the site answering 404 for an old file name) was reported as "page may look plain".
**Fix:** `fetchRaw()` now collects every proxy's own reason ("proxy 1: HTTP 403 | proxy 2: timeout | ..."). In `repairStyles()` a failing sheet is (1) ignored when every proxy says 404/410 (the site itself lacks it) and (2) ignored when the browser can fetch it directly (`fetch(..., {mode:'no-cors'})`); both are only noted in the report. Only a sheet that fails BOTH ways triggers the warning, now with the reasons.
**Test (`drake2.js native|404|dead`):** old code warned in the native case; new code: no warning for native and 404, a warning with reasons for a really dead sheet.
**Still open:** the owner has not yet said what looks wrong on Page 2 for drakecomic besides this warning (the chapter pages found are 3 tall strips; the site text says "30 pages"). If pictures are missing, a report showing the real site's picture count is needed.

## 4u. Round 65 — Better word detection and more meaningful translation (translate.js, `?v=65`)

**Problem reported:** after pressing the Translate button the result "is still not perfect and not meaningful".
**Root causes found:** (A) the text reader (OCR) was given the raw picture, so low-contrast, coloured, small or white-on-black letters were read wrongly (for example the word "I" came back as `|`), and a wrong word makes a nonsense translation; (B) whatever came back was drawn on the page without any check, even an empty, an error or an untranslated answer; (C) bubbles were glued with ` ||| ` which services often change, and they were sent in picture order, not story order.

**The new algorithm (all inside `translate.js`, in this order for every page):**
1. `prepTile()` — grey picture, contrast stretched between the darkest and lightest 2 %, a mostly dark slice is turned round (light letters on dark ground), pages narrower than 900 px are enlarged up to 2x.
2. `readPage()` — reads the prepared slice; if no word was found, reads it again as a pure black/white picture (Otsu threshold) in "sparse text" mode.
3. `keepWords()` — removes single words the reader is not sure about (spaced scripts only: English, Hindi, Korean); a lone `|`, `l`, `I`, `A` is kept.
4. `fixOcr()` — repairs typical reading mistakes. English: `|`→`I`, `G00D`→`GOOD`, `exam- ple`→`example`, SHOUTING capitals → normal sentences, `...`→`…`. Japanese/Chinese: half-width → full-width (NFKC), stray `|_~^` between letters removed, a long-vowel mark read as `l`/`I` repaired.
5. `isGarbage()` — English noise such as `Ee i' rl` or `xzq tbr` is not translated (the picture is left alone there).
6. `readingOrder()` — rows from the top, inside a row right-to-left for Japanese/Chinese, left-to-right otherwise.
7. `translateAll()` / `translateGroup()` — one request per page (max 12 bubbles / 3000 encoded characters per request), one bubble per line. If the answer has a different line count the group is cut in two (still in context), down to single bubbles.
8. `badAnswer()` — refuses an empty answer, an error text, an answer that is still in the old language, or one not in the wanted writing system (for example Hindi expected, Latin letters came back). The next service is asked; Google is asked once more with "detect the language" when it returned the old language. If nobody gives a good answer the best refused one is used.
9. `polish()` — HTML codes (`&#39;`), spaces before commas, `...`, leading dash, capital first letter, `i`→`I` (English).
Also: a service that never answers (the built-in browser translator can hang while preparing) is given up after 20 s (built-in) / 40 s (others); the old Google "dictionary j[5]" shortcut was removed because it never returned data and the dictionary's first meaning is often wrong in a story; MyMemory is skipped (not counted as failed) for batches longer than its 480-character limit; the diary (Troubleshoot report) now lists what the reader saw per line.

**Tests (mock):** unit tests of every helper; a real Tesseract run on a generated page with three bubbles (one white-on-black) → 3 boxes, one batched request in story order, sentence case; a batch whose answer lost a line was cut in two and still gave all 4 bubbles.
**Honest limit:** hand-lettered fonts and sound effects can still be misread; tap a box to see the original, use "Translate again" to read once more.

## 4v. Round 66 — Dead old uploads, a harmless "previous chapter" 404, two false alarms (`?v=66`)

**Reports (build 65):** (1) mgeko: pressing the site's own "Previous" of chapter 1 opened `…chapter-0…` → red "Could not load the page … 404". (2) kingofshojo: chapters 3-9 showed 41 red "Page N could not be loaded" boxes and the pop-up "Several pictures … are not loading"; the diagnostic said 939 pictures retried, 283 waiting. (3) the diagnostic said "P2-HIDDEN: 82 of 82 pictures NOT visible" while reading, and "P2-PLACEHOLDER … not repaired" although 84 of 85 pictures were shown.
**Root causes:** (1) a followed link that the site answers with 404 was treated as a MangaFlow failure. (2) the site's own list holds only the NEW uploads (`chapter-3-2` … pictures on a new server); the reader guessed the missing whole numbers (round 55 "gaps", pages 3-9 still answer) and those OLD uploads have deleted pictures (HTTP 404) → the keeper retried every dead picture for ever (this also eats a free proxy's daily limit). (3) the visibility check ran while Page 2 was hidden behind the reader (everything measures 0x0); a spare placeholder slot was counted as a problem although every known picture was shown.
**Fixes (always on, no button needed):**
- `deadUploadDoctor()` (inside the keeper tick, every 3 s while reading): a chapter with ≥4 failed pictures (≥70 %) AFTER two automatic retries, while other chapters load fine, is a dead upload. A guessed chapter — or a listed one whose twin (same whole number) loads — is removed quietly (page, menu, bar) with one small toast; the chapter being read scrolls to the twin first. A real chapter without a twin stays with one note and retries only every 2 minutes. "Fix automatically" runs the doctor at once (after one retry). The "Several pictures … not loading" pop-up is no longer shown for guessed chapters. The diagnostic's Keeper line shows `dead uploads skipped N [numbers]`.
- `navigate()`: a followed link answered with 404/410/"not found" gives a one-line toast ("there is no earlier chapter" when it looks like chapter 0/1) and the address bar returns to the page you are on.
- `siteViewScan()`: the "can a person see the pictures" check only runs when Page 2 is really on screen (not in reading mode); a leftover placeholder slot is ignored when all known pictures are shown.
- Troubleshoot: new symptom `deadupload`.
**Tests (mock, `kings1.js`, `mgeko1.js`):** kingofshojo-like site (list 1.2…9.2 with cdn pictures, 10…22; gaps 1…9 with 404 wp-content pictures): before the fix every second chapter showed 8 red boxes; after, only the 5 loaded chapters remain, no pop-up. mgeko-like site: Previous of chapter 1 → toast, address back on chapter 1, no pop-up.

## 4w. Round 67 — "chapter-3-2" is chapter 3; the AutoPilot (`?v=67`)

**Report (build 66):** after "Fix automatically" only the chapter on the screen was repaired; the chapters after it still showed the red "Page N could not be loaded" boxes; the list showed extra "3.2 / 4.2" chapters next to the main "3 / 4"; the owner asked (again) for an algorithm that repairs everything by itself in the background.
**Root cause:** kingofshojo calls the re-uploaded copy of a chapter `chapter-3-2`. The address reader turned "3-2" into the decimal 3.2, so the list showed "Chapter 3.2" and the gap finder (round 55) believed chapter 3 was missing and GUESSED `chapter-3` — the OLD upload whose pictures were deleted. Round 66's doctor removed such dead copies only slowly (it waited for two retries of each picture, and only chapters that were loaded), and the manual fix only touched the visible chapter.
**Fixes:**
- `fixReuploadNumbers()` (called first inside `fillChapterGaps`): an address number ending in `-2` / `_2` whose whole number is NOT in the list is a re-upload → its number is the whole number (3, not 3.2), the "Chapter 3.2" title text is dropped, no gap is guessed, no dead copy is created. If both `chapter-3` and `chapter-3-2` are listed they stay (true twins); real decimals (3.5, 3.1) are never touched. Menu/boxes now read "Chapter 3".
- Dead-upload doctor is faster: a GUESSED chapter is judged as soon as its pictures failed once (all routes tried); a listed chapter whose twin loads fine after one retry; "Fix automatically" starts the pictures of the next chapters first (so dead ones show up), waits 7 s and judges at once.
- The "Several pictures … not loading" pop-up waits 30 s and appears only if the pictures are still failing (and the chapter was not skipped).
- **AutoPilot** (`pilotTick`, every 10 s, never throws, one check at a time). Reading mode: dead-upload doctor; boxes with a message anywhere in the stream are flagged for a refill; long waits of failed pictures are shortened (except in a chapter marked "pictures gone"); if over 30 % of the next 3 chapters' pictures failed the proxies are tested (max every 90 s) and the keeper is poked; a chapter loader "loading" for over 60 s is released. Site view (Page 2, no 70 s limit): failed pictures restarted, and when a scan finds a named problem the repair runs (max every 45 s). Counters appear in the diagnostic as `AutoPilot (round 67): checks N, repairs done M, last: …`, and "Run checks" has a row for ALL loaded chapters.
**Tests (mock `kings1.js`, three modes):** `reup` (list has only `-2` copies 1..9 + 10..22): no gap guessed, 10 boxes without a failed picture, menu 22; `twin` (both `chapter-N` and `chapter-N-2` listed, old pictures 404): old copies skipped; `gap` (chapters 3, 5, 7 not listed but their pages exist with dead pictures): the three are removed, others load; `mgeko1.js` unchanged.

## 4x. Round 68 — "The site seems slower now": the AutoPilot made gentle (`?v=68`)

**Report (build 67):** "overall is okay but the site seems slower now".
**How it was investigated (measured, not guessed):** a profiler mock (`perf2.js`, `perf3.js` in the test kit) runs the same kingofshojo-like site on the old build (round 64, kept in a second folder) and the new one, on a slowed-down connection with 850 KB pictures. *Reading mode with healthy pictures:* identical (first 3 pictures after ~0.6 s, 36 pictures in 40 s, script time 0.15 s vs 0.19 s). *Site view (Page 2) of a chapter whose pictures are dead:* the new build asked the network 4x more (22 → 90 requests in 75 s, 3x the CPU). Switching the AutoPilot off brought it back to 22, so the AutoPilot was the cause.
**Root cause:** the Round 67 AutoPilot's site-view part ran in parallel with the page's own watchdog (frameWatch, first 70 s): both restarted the same dead pictures, and the scan + full repair (which retries every picture through the proxies) could run again and again. Dead pictures cannot be repaired, so all of it was wasted traffic that competes with the pictures you actually want.
**Fixes:** the site-view autopilot now (1) starts only after frameWatch is finished (75 s after the page was shown), (2) restarts a picture at most 2 times and at most 4 per tick, (3) runs the scan only when the picture situation CHANGED (signature of failed/pending/empty counts), (4) repairs at most 3 times per page (now, +2 min, +5 min). Reading mode: failed pictures get their waiting time shortened only while ≤12 pictures are failing and only for their first 3 retries (a retry storm helps nobody). Result on the same dead-picture test: 22 → 34 requests in 90 s (one gentle repair) instead of 90.
**Rule for future rounds:** every background helper must be measured with `perf3.js` (requests and script time) before it ships; background work must be bounded (count, interval, "only when something changed").

## 4y. Round 69 — chapters preloaded slowly + translation slow / wrong meaning (`?v=69`)

**Part A — preloading (speed only).** *Symptom:* the next chapters were "preloaded" but still opened slowly, with gaps. *Root cause (measured with `perf4.js`, which makes some pictures hang forever):* (1) the keeper counted hanging pictures as "in flight", so a few stuck pictures used up all download slots and nothing new started; (2) the keeper only looked again every 800 ms, so a finished picture left a slot empty for up to 0.8 s; (3) `loadNext` waited for the SLOWEST chapter of a batch of 10 before asking for the next batch. *Fix:* new "preload engine" in `app.js` (`preloadFill`, `preloadSlots`, `preloadGood/Bad`, `requestFill`, `stallMs`): a picture that makes no progress for ~12 s (3x the median load time, 8–20 s) is marked *stalled*, no longer counts, and is restarted by the next fallback route (direct -> own proxy -> image proxy); slots grow slowly when pictures load fine (+1 per 6 successes, max 12 small / 16 large) and shrink by 25 % when they fail (AIMD, like TCP); a finished picture immediately asks for a refill (coalesced, 60 ms); the nearest chapters get `fetchPriority = high`; `loadNext` gives each batch at most 10 s. *Measured:* with hanging pictures 29 -> 98 pictures in 50 s; healthy pages are also faster. Nothing else was changed (no buttons, menus or reading features touched).

**Part B — translation.** *Root cause of "wrong meaning":* Google / MyMemory translate each line alone and the OCR text has typos, so slang, pronouns and names go wrong. *Fix (new, optional):* **Smart AI translator** (`translate.js`, section "ROUND 69"). In the Translate panel choose Off / Google Gemini (free key) / Anthropic Claude / OpenAI-compatible, paste your own key (kept only in this browser, `localStorage` key `mf_ai`, sent only to the chosen provider) and press *Test key*. The whole page (up to 40 bubbles, in reading order, with the last lines of the previous page) goes in ONE request; the model repairs OCR typos and answers a JSON list with exactly one text per bubble. A bad answer (wrong count, empty, not JSON) is retried once and then the normal services take over, so nothing is lost; HTTP 400/401/403/429 pauses the AI for 2 minutes, 3 other failures pause it for 1 minute. It is used only when the service setting is *Automatic*. One request per page is also faster than many small ones. Tested with fake Gemini/Claude/OpenAI endpoints (`r69ai.js`): good answer, ```json fences, wrong count -> Google fallback, HTTP 429 -> fallback + rest, panel UI, Test key.
*How to improve:* overlap OCR of the next page with the translation of this one; DeepL needs a small route in `worker.js` (its key must never be in the browser).

## 4z. Round 69b — kingofshojo "Could not load Chapter 6 / 37 / 48 / 66 / 74 / 97 / 121: no images found" (the series fence)

**Reports:** the chapter list held 8 entries; the "chapters" 6, 37, 48 ... were really the MAIN PAGES of other manga ("Read Magical Girl 78 Years Old…", "I Became the Villainess's Favorite…"), so every one of them said "no images found".
**Root cause (reproduced exactly with the mock `soft404.js`):** the chapter page has a sidebar box (popular / latest manga) whose links go to `/manga/<other-title>/` with the text "Chapter 6" etc. Those links have no chapter pattern, so `seriesKey()` gave them all the empty key. `pickSeries()` then saw ONE group and its old "is this another manga?" test skipped the empty key, so the foreign group became the chapter list. Nothing later checked it again.
**Fix (three layers):** (1) `fenceSeries()` / `ownSlug()` / `isForeignLink()` in `app.js`: every list that leaves `pickSeries` passes the fence, which removes entries that are main-page addresses (`<folder>/<name>/`, no chapter number, word-like name) whose name does not contain this manga's name. Number-only / id addresses are never touched. (2) `startReading` fences the list once more (history / background lists) and keeps the chapter being read. (3) `fillChapter` drops a foreign entry quietly (like a guessed chapter) if one ever gets through, with no red box and no pop-up. Also: a chapter address that the site answers with an unrelated page now says "that chapter probably does not exist on the site" instead of the misleading "built with JavaScript" text.
**Test:** `soft404.js` (before: 8 boxes with 7 red "Could not load" boxes; after: only the real chapter, no pop-up).
**Improve:** compare link titles with the page title; per-site rules.

## 4za. Round 69c — "the browser blocked something: frame-src → https://kingofshojo.com" after using a shortcut on a site's page (the frame rescue)

**Report:** pressing a shortcut-type button on a manga site's page (First / New chapter, home, etc.) gave a red pop-up and the page went blank.
**Root cause:** something on the page (a link or tap our click listener did not catch, e.g. an image-map `<area>` link) made the page FRAME go to the real site. MangaFlow's security rule `frame-src` refuses to show another site inside the frame (this is right and stays), but then nothing was shown and the pop-up appeared. Reproduced in `shortcut1.js` (`location.href` inside the frame). Chrome only reports the ORIGIN ("https://kingofshojo.com"), never the path.
**Fix:** (1) **Frame rescue** in `onSecurityViolation`: a blocked `frame-src` / `child-src` address is treated like a click: if the person tapped a link in the last 4 s, that link is opened inside MangaFlow; otherwise the page they were on is shown again (never a blank frame, no pop-up). Max 2 rescues per 10 s, Google's own hosts excluded. (2) `<area href>` links are now neutralised and caught like `<a>` links. (3) The "New Chapter" button of such sites is now recognised as "go to the latest chapter" (`fixShortcuts`). The `frame-src` rule itself was NOT loosened.
**Test:** `shortcut1.js` — First / New chapter buttons open the right chapter; a native frame navigation (home or a chapter address) shows the page again with 474 characters of content and no pop-up.
**Improve:** keep a per-site list of buttons that need special handling.

## 4zb. Round 69d — roliascan.com: "listed 79, expected 80, gaps 80, not on the site 1..80: HTTP 404" and chapters 57-60 "taking very long" (chapter ids in addresses)

**Report (diagnostic, build 68):** the site-view chapter list showed numbers like `1.17315 … 80.372633`, the audit reported 80 chapters "not on the site (HTTP 404)", the reader list had 159 entries (79 real + 80 guessed) and chapters 57–60 stayed at "loading 83 s / FAILED".
**Root cause (reproduced with `rolia1.js`: 90 failed requests):** roliascan addresses are `/read/<name>/ch<N>-<id>/`. `CH_RE` read "dash + any digits" as a decimal, so `ch1-17315` became chapter 1.17315. With no whole numbers the gap finder (round 55) guessed chapters 1…80 using the old id with a new number (never exists): 80 slow 404 requests through three proxies crowded out the real chapters, and the audit wrongly blamed the site.
**Fix:** (1) `CH_RE` accepts a decimal part only when it has 1–3 digits and no digit follows, so `3-5`, `10.5` stay decimals and `-17315` / `-162003` are ids. (2) `ID_SUFFIX_RE`: when most addresses end in `<number>-<long id>`, `fillChapterGaps` guesses nothing (the id of a missing chapter is unknown) and notes "chapter addresses contain a site id". Chapter numbers are whole numbers again, so the audit, the menu and "Chapter N" labels are right.
**Test:** `rolia1.js 8766` (after) vs a copy of the previous build (before): 404 requests 90 → 20 (only series-page lookups), boxes loaded in 25 s 5 → 10, no false audit.
**Improve:** when a site's chapter list is clearly complete, skip the background audit entirely.

## 4zc. Round 69e — "the site got slower; preloading of the next chapters is still slow" (self-limiting preloading)

**Report (after round 69):** the site felt slower than before, especially the preloaded chapters.
**Honest analysis.** My own throttled mocks (`perf4.js`, `perf5.js`: a shared 1.2 MB/s line, one chapter every 6 s) do NOT show round 69 slower than round 68 (pictures of the next 3 chapters ready: 18.6 / 18.6 of 30), so the slowdown could not be reproduced exactly. What the round-69 code does that a real phone and real sites punish (and a mock cannot): (1) up to 12-16 pictures in parallel on ONE phone line, so the page you are reading shares the line with far chapters; (2) a picture that took longer than 8-12 s was restarted at once, which downloads it TWICE on a slow line; (3) up to 10 chapter pages were requested at the same moment (and a second batch could start before the first ended), which sites / the proxy answer with "429 too many requests" or very slow answers ("Loading Chapter 57 is taking very long").
**Fix (everything about speed only):**
 1. `chapterPool()` — at most 4 chapter pages are fetched at any moment, nearest first; a fetch older than 20 s gives its place away (it keeps running).
 2. Picture slots never exceed the old fixed number + 2 (`preloadSlots`), growth only after 6 fast pictures in a row.
 3. NEAR FIRST: chapters 2 or more ahead only start pictures when at most 2 pictures of the current and next chapter are still downloading.
 4. FIRST PICTURES FIRST: until 3 pictures are loaded, only 2 extra pictures download.
 5. A stalled picture (now 12-25 s, 3x the typical time) only frees its slot; it is restarted after twice that time, so nothing is downloaded twice on a slow line.
**Measured:** pictures ready ahead 19.7 / 30 (min 19, round 68: 18.6, min 16; round 69 first build: min 12); with hanging pictures 69 vs 36 pictures in 45 s (round 68) — kept most of the round-69 gain without flooding.
**Known limit:** until a picture has loaded, its grey box is 260 px tall, so on a tall phone screen the browser's own lazy loading starts 5-9 pictures at once (first 3 pictures: 7.4 s on the mock line). Making the box taller would change scrolling, so it was NOT changed. **If it is still slow**, press Settings > Troubleshoot > Copy diagnostic right after it happens (the "Keeper" line now shows slots / stall time) and the real cause can be read from it.
**Improve:** measure real bandwidth with the Resource Timing API; start native lazy loading only for the nearest pictures.

## 4zd. Round 70 — "deleted Continue-reading rows come back (needs 3 reloads)" + "next chapters show up too late / images keep loading" (deletion notes, looser pool)

**Report:** (a) removing a row from *Continue reading* on the home page made it come back after a refresh; it only stayed away after about 3 reloads. (b) The next chapters of reading mode appeared late and pictures kept loading; sometimes "some chapters missing / not loading".
**(a) Root cause (reproduced with `acct1.js`, a mock cloud server: old build 3 of 3 rows after every reload):** the cloud merge (`mergeLists` in `profiles.js`) is a UNION without any memory of deletions. A removed row is still in the cloud copy; the upload of the new list waits 3 s, so a refresh in that time (or an offline moment) let the next pull put the row back. Another device that still had the row did the same.
**Fix (`profiles.js`, section 3a "deletion notes / tombstones"):** every removal now leaves a note `{ list: { key: time } }` (localStorage `mf_tomb_<user>`, also uploaded inside the cloud copy as field `_tomb`, no server change needed). `mergeLists(a, b, tomb)` drops a row when its note is NEWER than the row's `at`; a manga read again later (newer `at`) is kept. Removals are noticed by a snapshot of each list's keys (`snapKeys`, `noteRemoved`) on every `mf-store` event and in the window's own delete buttons, so `app.js` needed no change. Notes older than 90 days are dropped, max 500 per list. The upload on page close now uses `keepalive`. Test: after delete + immediate refresh 2 rows stay 2, a second delete 1, an old copy from "another device" does not bring them back, a re-read manga returns.
**(b) Analysis:** timing the same reading start in Rounds 61, 64, 67, 68, 69, 69e (`perf6.js`, `bis` runs) showed no slower round on the mock (all 10 boxes in 2 s, 100 pictures in 4-5 s; round 68: 11 s). The one change that a real, slow site can punish is the round-69e "4 chapter pages at a time" limit (with 8 s answers the later chapters wait for waves). **Changes:** chapter pool 8 at a time, a fetch older than 6 s gives its place away; picture slots may exceed the old number by 4 (was 2); "first pictures first" only until 2 pictures are loaded (3 extra downloads); far chapters wait only while more than 4 near pictures are pending. **Diagnostic:** the "Keeper" line now shows `chapter pool: N fetched, waited X ms, took Y ms, slow K, picture load Z ms` — the real numbers from the phone. If it is still slow, copy the diagnostic after reading for 2 minutes and the slow part can be read from these numbers.
**Improve:** make the pool size follow `chPool.dur`; keep deletion notes on the server too so a brand-new device learns them.

## How to Deploy / Set Up

### 1. GitHub Pages
- Fork or push to `DHARMAdr/Mangat0`
- Enable GitHub Pages from `main` branch root
- Site is live at `https://dharmadr.github.io/Mangat0/`

### 2. Cloudflare Proxy Worker (`worker.js`)
- Cloudflare Dashboard → Workers → Create → paste `worker.js` → Deploy
- Copy the Worker URL
- In MangaFlow Settings paste it as "Proxy URL"

### 3. Cloudflare Accounts Worker (`accounts-worker.js`)
- Cloudflare Dashboard → D1 → Create database → name it `mangaflow`
- Workers → Create → paste `accounts-worker.js` → Deploy
- Settings → Bindings → Add D1 binding named exactly `DB` → pick the database above
- Settings → Variables:
  - `ADMIN_USER` = your chosen admin name (3-20 letters/digits)
  - `ADMIN_CODE` = your 6-digit admin code (keep it secret)
  - `ALLOWED_ORIGINS` = `https://dharmadr.github.io` (comma-separated if multiple)
  - `PEPPER` = any long random text (extra security)
- In MangaFlow → Profile icon → Server → paste the Worker URL → Save → Test

---

---

## 5. Round-by-Round Change History (key rounds)
| 44 | Page 2 scroll-hide; profile filter buttons; mobile date filter (invisible text, rebuild, backdrop close); chips; new doc | profiles.js, app.js, style.css, MANGAFLOW.md |
(Rounds before 44 follow.)


| Round | What changed |
|-------|-------------|
| 1–10 | Initial site: chapter loading, reader, basic settings |
| 11–13 | KV-based cloud storage |
| 14 | Switched cloud to D1 database |
| 15–18 | Bookmarks, continue-reading, PDF export |
| 19 | Bug reports, guest report endpoint |
| 20 | Admin gets a real user row |
| 21 | Translate overlay v1 |
| 22 | Ping endpoint returns version; OCR improvements |
| 23–27 | Translation quality improvements, language selector |
| 28 | Profiles tab redesign |
| 29–31 | PDF + translate integration planning |
| 32 | Cloud sync robustness; safeRender lock v1 |
| 33–35 | History fixes; more manga sources |
| 36 | WakeLock v1; settings persistence |
| 37 | Chapter pagination improvements; date filter planning |
| 38 | Chapter pagination fix, history fixes, PDF translation, wake lock, cloud delete |
| 39 | My History alignment/date filter, outside-click-close, refresh bug, real back/forward, "Open on site" button, site-compat fixes |
| 40 | Export/download button fix, mobile date-filter CSS, "Open on site" button redesign |
| 41 | Bookmark removal, wake-lock/header fixes, date-filter 2nd pass, roliascan.com check |
| 42 | Cache-busting `?v=` on every script/style tag; header hides on the start page |
| **43** | **Full audit + bug-fix round — see "Round 43" below** |

---

## Round 43 — Full Audit & Bug-Fix Log

Method: syntax + lint pass, ID cross-check (HTML ↔ JS ↔ CSS), real-browser run (phone + desktop size, mocked manga site through a mocked proxy), then a line-by-line review of all of `app.js`. Every item below was confirmed by reading the code before it was changed. Cache-bust number is now `?v=43` in `index.html`.

### Fixed (app.js)
1. **Chapter detection crashed on a stray `%`** (`/promo/100%`, `/sale-50%-off`): `decodeURIComponent` threw and aborted the whole scan. New `safeDecode()` helper used in `detectChapters` and the "current page missing from list" path.
2. **Locked-chapter message never shown**: `mainText()` tested `n.isConnected` on a detached clone (always false), so every wrapper was removed and the 60 % protection never worked. Removed that test.
3. **Loading bar stuck on** after a Google-URL / invalid-address early return in `navigate()`; now `setLoading(false)`.
4. **Home during a slow load**: the old page appeared over the start screen later. `goHome()` now cancels the in-flight navigation (`navSeq++`).
5. **Chapter pictures doubled**: reload pressed while a chapter was still loading (or keeper + reload) made two fills add every page twice. `fillChapter` now has a per-box token; only the newest call may touch the box.
6. **Proxy deleted by mistake**: `isExample` was case-insensitive and unanchored, so a real worker named like `username.workers.dev` / `mangaflow-name.workers.dev` was removed at every load. Now only the literal `//NAME.workers` placeholder matches.
7. **Pasted proxy with a query string** (`…/proxy?key=abc`) was turned into `…?key=abc/?url={url}`. Now `&url={url}` is appended.
8. **Keep-screen-awake race**: switch + click + timer requested several locks, the first was lost, so switching OFF left the screen on. Requests are now serialised (`wakeBusy`) and re-checked after the await.
9. **Back/Forward dead after `?url=` / `?q=` links** (share links, search-result tabs): `resumeFromHash()` was blocked by start-up-only variables. `popstate` now passes `fromPop`.
10. **"Erase when I close the tab" wiped bookmarks on every reload** (Fix automatically, Reset, Sync, F5). It now erases once per NEW tab session (sessionStorage marker `mf_alive`) and never on reload. Trade-off: the erase happens at the next open, not at the moment of closing.
11. **Old baked-in Google API key** was cleared in storage but stayed in memory and was written back by the next `applySettings()`. Now also cleared in memory; the storage read is inside the `try` (blocked storage no longer aborts start-up).
12. **Clipboard list remembered secrets**: copy/paste listeners saved anything pasted in the Google key box, proxy box, password boxes or dialogs. Those are now skipped.
13. **Damaged saved lists** (`recent`/`books`/`reads` = `{}` or containing `null`) crashed the start page. They are now validated to arrays of objects.
14. IntersectionObserver now looks at all entries (`some`), not only the first; PDF diary printed `Chapter ?` (used `it.num`, items carry `label`/`no`).

### Fixed (profiles.js) — found in the second half of round 43, once the full file set was audited
15. **History date filter moved the date back one day** (the "still broken on my phone" report of rounds 39-42): the boxes were read as LOCAL midnight but written back with `toISOString()` (UTC). In India (UTC+5:30) picking 1 Nov showed 31 Oct after the redraw, and "today" could not be picked after midnight. Now both directions use local time. Verified in a headless browser set to Asia/Kolkata: the old file gave 2026-10-31, the new one 2026-11-01.
16. **Deleting history never reached the cloud**: `/activity/delete` (and `/activity/clear`) were sent WITHOUT the sign-in token, so the Worker answered 401 and the empty `catch` hid it. Deleted rows came back after every reload. The token is now sent and a real failure is shown. The extra `/activity/clear` call was dropped (`Cloud.clear()` already calls `/clear-me`).
17. **"Clear history" and "Sync now" left the old list on screen** (the cache was reused). Both now reset `view.cache`.
18. A failed history fetch was cached as an empty history (Export then wrote `[]`). Not cached any more.
19. "Select all" bookmarks selected rows that are not shown (only 100 are listed). Now only the visible ones. Bookmark merge cap raised (it silently cut at 300).

### Fixed (translate.js)
20. A saved `trFrom` of `constructor`/`toString` passed validation and broke every page (now `hasOwnProperty`). MyMemory error texts and non-200 answers were shown as translations (now rejected). A single offline moment marked an OCR language file as missing for the whole session (now only a real 404 is remembered).

### Fixed (style.css)
- Start page on phones: orphan "3" card now spans the full row; long placeholder no longer cut (smaller placeholder font only, typed text stays 16 px).

### Known / not changed (open items)
- **profiles.js**: removed bookmarks / "Continue reading" rows can come back after a sync (the merge is a union with no deletion marker; needs a `deleted` list in the synced JSON). Guest history read before signing in is not adopted in LOCAL mode, and a failed cloud flush at sign-in loses it. Bookmark/state changes in the last 3 s before closing the tab are not pushed (no `keepalive`). An expired token (30 days) is never handled: sign out and in again. The admin filter calls `render()` without the `safeRender` lock.
- **translate.js**: a page that times out keeps running in the background and can clash with Retry (needs a per-run token); changing the language mid-run can give mixed-language results; one failed page stops the whole queue; the vertical-to-horizontal box swap mixes the two axes; the OCR worker and bitmaps are never released; with auto-detect the first page is stamped with the wrong key and is redone when you scroll back. These need the `ocr/` folder to test, so they were documented, not changed.
- **worker.js**: `ALLOWED` is empty, so ANYONE can use your proxy (the Worker prints a warning header). Setting it blocks picture loads that send no Origin, so test before you fill it, or use Cloudflare rate-limit rules. `isPrivateHost` does not catch decimal/hex IP forms or redirects to private hosts.
- **accounts-worker.js**: a lock-out per username lets a stranger lock the admin out for 15 minutes by typing wrong codes (a design trade-off).
- troubleshoot-data.js prompts mention `test/mock-sites.js`, which is not in the project any more.
- **Google API key literal** `AIzaSyC-cqQ0…` is no longer in the code (Round 84 keeps only a hash fingerprint) but is still in the old Git history of the public GitHub repo. **Revoke it in Google Cloud Console** and then delete the literal.
- `weloma`/lazy `width="100%"` images are ignored by `generalPictures`/`isHolder` (`parseInt('100%')` = 100 < 150 px). Medium confidence, not changed.
- `challenge-platform` marker can show a false "verify you are human" box on Cloudflare pages with no `<img>` tag (medium confidence).
- PDF download: translated-page path ignores `maxW`/2000 px slicing and white background; dead (non-existent) guessed chapters are not skipped in the range; canvases are not shrunk after use (iOS memory); a failed later part aborts the job after earlier parts saved; `Retry-After` is not capped.
- Blob URLs of pictures are not revoked when the stream is wiped (`startReading`/`jumpTo`/`removeSection`).
- Typing `Dr.Stone` is treated as a host name; `runCse` concurrent calls; `goHist` sets the index before the load succeeds.
- Files NOT in the round-42 zip and therefore not audited: `boot.js`, `pdfmaker.js`, `translate.js`, `profiles.js`, `accounts-worker.js`, `worker.js`, `chapter-slider.js`, `reload-wheel.js`, `edge-slider.js`, `troubleshoot-data.js`, `_headers`.

---

## Round 38 — Full Change Log

### 1. Chapter List — All Chapters Now Load (app.js)
**Problem:** ArenaScan (and other paginated sources) only loaded the first ~25–190 chapters.
**Root cause:** `morePages()` had `Math.min(links[last].n, 40)` — hard cap at 40 pages. Timeout was 40 seconds.
**Fix:** Raised cap to 200 pages. Timeout raised to 90 seconds.
```js
// BEFORE:
const maxN = Math.min(links[links.length-1].n, 40)
if (Date.now() - t0 > 40000) { ... break; }
// AFTER:
const maxN = Math.min(links[links.length-1].n, 200)
if (Date.now() - t0 > 90000) { ... break; }
```

### 2. History Delete — Multiple Entries Now Work (profiles.js)
**Problem:** First × worked. Second × did not — deleted item came back.
**Root cause:** Race condition. `render()` was called without `await`. Two rapid taps both ran `render()` concurrently. The second re-fetched from the cloud API and overwrote the first deletion.
**Fix (four layers):**
- `view.cache` updated immediately in the click handler (before render)
- `render()` now uses `view.cache` when non-null (skips API re-fetch)
- `safeRender()` lock prevents two renders running at the same time
- Cache nulled on tab switch and dialog open (so fresh data loads when needed)

### 3. History — All Entries Shown + Date Range Filter (app.js + profiles.js)
**Problem:** Only 20 entries shown in app.js, 30 in profiles. Cloud showed 200 max.
**Fix:**
- `addRecent()` cap: 20 → 500
- `saveRead()` cap: 30 → 500
- `profiles.js CAP`: `{ recent: 500, reads: 500 }`
- Removed `rows.slice(0, 200)` in `listHtml()`
- Added date range filter: From / To date pickers (default: last 7 days)
- "All dates" button to clear the filter

### 4. Export Button Text — No Longer Clipped (profiles.js)
**Problem:** "Export (JSON)" was too wide for the button on mobile screens.
**Fix:** Shortened to "Export". Also "Clear my history" → "Clear history".

### 5. Cloud Sync for History (profiles.js + accounts-worker.js)
**Problem:** Removing a history entry only removed it from the browser — still visible after cloud sync.
**Fix:**
- `delact` handler now calls `POST /activity/delete { user, t, url }` on the Worker
- `clear` handler now calls `POST /activity/clear { user }` on the Worker
- Two new endpoints added to `accounts-worker.js`

### 6. Keep Screen Awake — Fixed + Auto-OFF on Reload (app.js)
**Problem:** WakeLock stopped re-acquiring after the screen turned off and came back. Toggle persisted across reloads (security risk).
**Fix:**
- Added `window.addEventListener('pageshow', syncWake)` and `window.addEventListener('focus', syncWake)` — these re-request the WakeLock when the page becomes visible again
- `settings.keepAwake = false` unconditionally after settings load — so it always starts OFF on a fresh page load

### 7. Translation Text Box — Vertical → Horizontal Resize (translate.js)
**Problem:** Japanese vertical text columns produce tall-narrow OCR boxes. Translated English text crammed into those shapes was unreadable (1-2 characters per line).
**Fix:** When the source box is vertical (height > width × 1.5) AND the target language is LTR (English, Hindi, etc.), swap the box dimensions: new width = old height, new height = old width. The box is re-centered at the original center point.

### 8. PDF Download — Shows Translated Text (app.js + translate.js)
**Problem:** Downloaded PDF showed original manga images with no translation.
**Fix:**
- New `addPageImageWithTranslation(pdf, bytes, mode, imgEl)` function in app.js
  - Decodes image to canvas
  - Looks up OCR + translated text via `translate.js → getPageData(imgEl)`
  - Draws translated text boxes on the canvas (white/black background + text)
  - For vertical source boxes: swaps dimensions (same logic as translate.js overlay)
  - Re-encodes as JPEG and adds to PDF
  - Falls back to `addPageImage()` if no translation data found
- New `getPageData(img)` function in translate.js — returns `{ bubbles, texts }` for a translated page
- `window.MangaFlowTranslate` updated to expose `getPageData`
- PDF download loop now calls `addPageImageWithTranslation(strip, r.b, mode, pageImgEl)` instead of `addPageImage`

---

## Round 39 — Full Change Log

### 1. My History — button alignment + date filter (profiles.js)
**Problem:** buttons in "My History" looked misaligned; the From/To date filter showed a default date but could not be changed.
**Root causes & fixes:**
- `.mfp-row>*{flex:1}` was also stretching the small "From:"/"To:" text labels to the same width as the date boxes next to them, leaving odd gaps. Labels now get `flex:0 0 auto`; row items get a 140px floor instead of starting from zero width.
- Buttons now use `display:inline-flex;align-items:center;justify-content:center;white-space:nowrap` so text always stays centred even if a sibling button wraps to two lines.
- **Date filter root cause:** the date inputs were wired to the `'input'` event, which a native `<input type=date>` fires on *every partial keystroke* (typing just the day before the year is filled in counts as one). Each partial edit reset the filter back to the default before the date could be finished. Fixed by switching to the `'change'` event (fires once, when the date is actually complete) with a regex validating a full `YYYY-MM-DD` value.

### 2. Auto-reopening the last chapter on a plain homepage refresh (app.js)
**Problem:** refreshing the home page sometimes reopened the last-read chapter instead of staying on the home page.
**Root cause:** `updateCurrent()` (runs on every scroll frame while reading) debounces a `rememberChapter()` call 600ms after scrolling stops — and used to do this on **every** pause, even when the chapter hadn't changed. If the person left reading mode within that 600ms window, the pending timer still fired afterward and silently rewrote `#r=<chapter>` into the address bar, even though the screen already showed the home page. A refresh at that moment then reopened the stale chapter.
**Fix:** `leaveReader()` now cancels that pending timer (`clearTimeout(saveTimer)`) the instant reading mode is left.

### 3. Site slowdown "since the updates" (app.js)
**Root cause:** the same debounced save in `updateCurrent()` ran on *every* scroll-pause, not just on a real chapter change — writing the **entire** history array to localStorage (`JSON.stringify` + `setItem`) each time. Round 38 raised the kept history size from 20/30 entries to 500 so "My History" could show everything — which made this already-frequent save go from cheap (small array) to a real, repeated cost on a very hot path (every pause while just reading).
**Fix:** the save now only actually runs when the chapter number really changed, or at most once every 20 seconds while staying on the same chapter (so "Continue reading"'s timestamp still stays roughly fresh).

### 4. Floating tabs now close by tapping outside them (profiles.js, translate.js)
**Problem:** Settings already closed on an outside tap; the Profile window and the Translate settings panel did not.
**Root cause:** app.js's existing "click outside = close" wiring (round 11) only loops over `<dialog>` elements that exist in `index.html` at page-load time. The Profile dialog is created dynamically by `profiles.js`, and the Translate settings panel is a plain `<div>` (not a `<dialog>`) created by `translate.js` — both run *after* that loop, so neither was ever included.
**Fix:** the exact same press-starts-and-ends-outside pattern was added directly in each file for its own window/panel.

### 5. "No images found" on sites using generic lazy-load placeholders (app.js — weloma.net)
**Root cause:** `scanPictures()` returned immediately whenever the reader box found 2+ empty "holder" slots, even when it found **zero** real picture addresses — so the script-scanning fallback (`fromScripts()`, which reads the real addresses straight out of a `<script>` tag, confirmed present by the diagnostic tool: "111 picture addresses found inside scripts") was never even attempted.
**Fix:** when the reader box's own address count is under 3, `fromScripts()` is now also tried, and whichever source finds more pictures wins.

### 6. "Site sent the main page instead of the chapter" false positive (app.js — rawkuma.net)
**Root cause:** `wrongPage()`'s "is this really the series/main page?" check only looked at the canonical/`og:url` tag — which some sites point at the series page even on a genuine chapter page. rawkuma.net's chapter page was rejected despite having 22 real pictures, a "Chapter 1" title, and a working "next chapter" link.
**Fix:** before trusting the canonical-tag guess, `wrongPage()` now checks for a genuine "next"/"previous chapter" link (`findNavLinks`) pointing to a *different* chapter number. A manga's main page never links to "chapter 2" as its own next chapter — only a real chapter page does — so finding one now overrides the canonical-tag guess (and the "locked/login wall" guess too).

### 7. manhuaus.com "several pictures not loading" (no change needed)
This round-14 report pre-dates the Keeper (round 29d), which already retries failed/stalled pictures automatically with growing backoff, plus a weserv.nl fallback proxy. Current code already covers this; no further change made.

### 8. Real browser Back/Forward support (app.js)
**Problem:** pressing the browser's own Back button (or the phone's back gesture) closed reading mode completely with no way back via Forward; the header's own Back/Forward buttons did not include chapters at all.
**Root cause:** every navigation (opening a page, switching chapters, pressing Home) only ever called `history.replaceState` — which edits the *current* history entry instead of adding a new one. A whole reading session was still just one browser-history entry, so Back had nothing of ours to step through and jumped straight to whatever was open before MangaFlow.
**Fix:**
- `rememberView()` and `rememberChapter()` now take a `push` argument; when true (a real navigation, not a passive resume) and the address is actually changing, `history.pushState` is used instead of `replaceState`.
- Pushes happen when: a manga page/search is opened, Home is pressed, reading mode starts, and a chapter actually changes (never on the periodic same-chapter keep-alive save).
- A new `popstate` listener restores whichever page/chapter the browser just stepped to, using a `suppressPush` guard so the restore itself never adds another entry (which would otherwise fight with Back/Forward).
- The header's `#btnBack`/`#btnFwd` buttons now call `history.back()`/`history.forward()` directly, so they behave identically to the browser's own buttons and both include chapters.

### 9. "Open on `<site>`" button (app.js, index.html, style.css)
New pinned button below the top-right of the header, shown only while an actual external manga page is open (never on the home page or a search-results list). Opens that exact page on the real site in a new tab — useful when a button or script on the original page cannot work through MangaFlow's proxy.

### 10. More buttons/shortcuts visible while browsing other sites (app.js)
Extended `MF_NOJS_CSS` (the stylesheet injected into every proxied page to undo "a script would have shown/opened this") with: Alpine.js/Vue "wait for JS" markers (`[x-cloak]`, `.js-hidden`), pagination/"load more" wrappers, and a faint dashed outline on icon-only buttons/links whose icon font produced no visible glyph — so the clickable area is still visible even when the icon itself is invisible. Deliberately does **not** enable any third-party JavaScript inside the mini-browser — that remains blocked by its own `Content-Security-Policy: script-src 'none'` on purpose (a core safety rule of the whole proxy design, mentioned throughout the code since round 8). A real browser's full compatibility is therefore not achievable without removing that safety rule.

### 11. Chapter numbers with a site ID glued on (app.js — rawkuma.net and similar)
**Root cause:** some site themes build chapter addresses like `chapter-1.199375` — the real chapter number (1) followed by a dot and the site's own internal database ID (199375), which has nothing to do with the chapter number. The old number-parsing pattern read "1.199375" as one fractional chapter number.
**Fix:** a genuine fractional/half chapter ("12.5", "7.1") almost always has a short (1-2 digit) fractional part; a database ID glued on the same way is typically 3+ digits. The parser now keeps the fractional part only when it's 1-2 digits, otherwise uses just the whole-number part. This also strengthens fix #6 above (comparing chapter numbers across the main chapter-nav-link check).

---

## Round 40 — Full Change Log

Follow-up round based on a phone screenshot of "My History" and the mini-browser toolbar, after round 39's fixes still left three things not quite right.

### 1. Export/download button in "My History" did nothing on many phones (profiles.js)
**Problem:** tapping "Export" (saves your history as a JSON file) worked on a computer but appeared to do nothing on mobile.
**Root cause:** the `download()` helper built a `<a href="blob:..." download="...">` link and called `.click()` on it **without ever adding that link to the page**. Desktop browsers are often forgiving about clicking a detached element, but a lot of mobile browsers (Android Chrome in some modes, in-app/WebView browsers) only honour a programmatic click + the `download` attribute when the element is genuinely part of the page's DOM — clicking one that was never attached is silently ignored, with no error shown anywhere.
**Fix:** the link is now appended to `document.body` (hidden with `display:none` so it's never visible), clicked, then removed again (along with revoking the blob URL) a moment later. This is the same pattern `app.js`'s own PDF-chapter `saveFile()` already used correctly — only this JSON-export copy in `profiles.js` had the bug.

### 2. Date-range filter in "My History" still not usable on a phone (profiles.js)
**Problem:** round 39 fixed the date filter's *event* (switched from `'input'` to `'change'`), which fixed it on a computer, but on a phone the From/To boxes still didn't work properly.
**Root cause:** the From/To row packed five separate flex items into one line — two text labels, two `<input type="date">` boxes, and the "All dates" button — with the date inputs set to `min-width:0` so they were the ones allowed to shrink when space ran out. A computer's wide window never ran out of space, so this never showed up there; a phone screen (roughly 360-400px) does not have room for all five, and the date boxes got squeezed down to something like 40-60px wide — too narrow for the phone's own native date picker to display or for a tap to land on the right day/month/year digit.
**Fix:** each label is now grouped together with its own date input as a single unit (`.mfp-dateitem`), and that whole unit is what wraps onto its own line on a narrow screen — so on a phone you get a full-width "From: [date]" row, then a full-width "To: [date]" row, then the "All dates" button, each with enough room for the native picker to work properly; a computer still shows all three in one line since there's room.

### 3. "Open original site" button looked out of place (index.html, style.css)
**Problem:** the button added in round 39 was a wide pill with the text "Open original site" on it, floating over the middle of the external site's own page content; on a phone it was additionally moved down near the bottom of the screen (to avoid the header, which wraps onto 2 rows there) — which put it right next to, and visually colliding with, the orange "Reading mode" button.
**Fix:** redesigned as a small, icon-only, square button — the exact same size and shape as the other header buttons next to it (Back, Forward, Reload, Star, Theme, Settings), showing just the ↗ "opens outside this page" arrow, no text. It now always stays pinned at the **top-right, just under the header**, on every screen size; only the exact pixel offset changes between desktop and phone (to clear the header, which is one row tall on a computer and two rows tall on a phone), so it never needs to jump down to the bottom of the screen any more.

---

## Round 41 — Full Change Log

A long follow-up round covering a new site-compatibility report, a repeated slowness complaint, a repeated mobile date-filter complaint, a button-centering complaint, and four new feature/bug requests (bookmark removal, header auto-hide, keep-awake, and another pass over "My History").

### 1. roliascan.com Chapter 1 reported as LOCKED/REMOVED — confirmed correct, no code change
**Report:** MangaFlow said "Chapter 1 may be LOCKED or REMOVED... MangaFlow cannot log in for you" for a chapter on roliascan.com.
**Investigation:** fetched the chapter page directly to check whether this was a false alarm (like round 39's weloma.net/rawkuma.net reports turned out to be). It is not — the page itself shows a **"Login Required"** modal ("Create a free account to continue reading and unlock all chapters") together with an **"Access Restricted — This content is not available anymore"** notice. roliascan.com itself is blocking this specific chapter behind a login wall (or has pulled it), independently of MangaFlow. The diagnostic tool's message was accurate; there is nothing in MangaFlow's own code to fix here. If the manga is otherwise readable on that site when logged in, that is expected — MangaFlow (correctly, for safety) never logs in anywhere on your behalf.

### 2. General site slowness — re-audited, nothing further found
Re-checked the whole app for anything that could be adding to page/chapter load time since round 39's scroll-save fix (which was a confirmed, real slowdown, now fixed). Reviewed the Keeper's background preload interval, the proxy page-cleaning pass, and everything added in rounds 39-40 (wake-lock timer, bookmark checkboxes, date-filter listeners) — none of it runs on a hot path or adds meaningful cost; the new wake-lock safety timer (round 41, #6 below) only fires once every 15 seconds and does nothing when the lock is already held. **This needs more specific information to debug further**: please say exactly where it feels slow next time (the home page loading, opening a chapter, switching chapters, searching another site, something else) and roughly how slow — "slow" by itself does not point at any one piece of code, and changing the page-cleaning security pass by guesswork risks weakening it for no proven benefit.

### 3. My History: Export button not quite centred (profiles.js)
**Root cause:** the dialog is attached to `<body>`, which sets a comfortable **line-height of 1.45** for reading paragraphs. A button's label is one short line, not a paragraph, so that line-height was adding invisible space above and below the text/icon ("half-leading") — the button was already centred by `justify-content`/`align-items`, but centring the *line box* is not quite the same as centring the *ink* when the line box is taller than it needs to be, especially with a symbol character like the "Sync now" ⟲ arrow, whose glyph shape sits differently inside its line than plain letters.
**Fix:** `line-height:1` added to `.mfp-btn`, so the line box now hugs the text/icon exactly and the existing centring lands in the true middle of the button.

### 4. Bookmarks could be added but never removed (profiles.js)
**Problem:** the star button only ever added a bookmark; there was no way to take one back off from inside the Profile window, and no way to remove several at once.
**Fix:** every bookmark row now has its own **×** button (the same single-item-removal pattern "Continue reading" rows already had since round 35) for a quick one-at-a-time removal, PLUS a checkbox on each row and a **"Select all" / "Remove selected (N)"** bar above the list for removing several at once. Removing a bookmark (one or many) immediately tells the home page to redraw its bookmark section and star icons, the same way deleting a history entry already did.

### 5. My History date filter — still broken on some phones, second pass (profiles.js)
Round 40 fixed the *layout* (the date boxes were being squeezed too narrow to use). This round targets the *event handling*, which round 40 did not touch:
- Some phones were found not to reliably fire the `'change'` event at all after picking a date from their native calendar widget — only `'input'`. The filter now also listens on `'input'`, but **only acts when the value is already a complete, valid date** (an incomplete value is simply ignored, never resets the filter) — so this cannot reintroduce round 39's original bug.
- The dialog's own re-render (which rebuilds the date `<input>` element from scratch) now happens a moment later (`setTimeout(…, 0)`) instead of instantly inside the event handler, giving a phone's native picker-closing animation/focus-return sequence time to fully finish first, instead of potentially having its own `<input>` element torn out from under it mid-sequence.

### 6. "Keep screen awake" stopped working partway through a session (app.js)
**Root cause (two found):**
- The switch correctly asked for a Screen Wake Lock, but some phones' own aggressive battery-saving software (several Android makers are known for this) can silently take the lock away without the browser ever firing an event MangaFlow was listening for, and nothing then asked for it again until the phone happened to trigger one of those events — which, left untouched on a desk, might be never.
- Separately found: saving settings was writing `keepAwake:true` straight into permanent storage, even though round 38 explicitly said this switch must *never* persist across a reload (for battery/privacy reasons) — a real inconsistency, now fixed, though not the direct cause of the screen going dark mid-session.
**Fix:** a 15-second safety-net timer re-asks for the lock whenever it isn't currently held (harmless no-op if it already is), plus re-asking on the next tap or touch (a few browsers only allow a fresh request from inside a user action). The switch's own live state is untouched by storage now, so it keeps working normally for the rest of the visit either way. **If a specific phone still dims/locks the screen after this**, that phone's own battery/app-optimisation setting for the browser being used likely needs to be turned off by hand in the phone's own Settings app — that part is outside what any website's code can override.

### 7. Header auto-hiding too eagerly while reading (app.js)
**Problem:** scrolling up to reach the header/buttons while reading could show them for barely a second before they hid again.
**Root cause:** showing AND hiding the header both required a recent (within 1.5s) tap-to-scroll action — drag-scrolling or simply pausing for a moment closed that window, after which scrolling up could no longer bring the header back at all until a tap happened to line up with it again, which felt random.
**Fix:** showing the header on scroll-up no longer needs that "recent tap" gate at all (showing is always safe); hiding still requires it, so an automatic/background scroll can never sneak in a hide. A short 900ms hold after showing also blocks any hide right afterward, so a little scroll jitter the moment the header reappears cannot immediately hide it again. A touch starting now also counts as "recent input" (not just an explicit tap-to-scroll), so hiding still works properly for people who read by dragging rather than tapping.
**Not possible without a bigger change:** the request to also auto-hide the top bar while *browsing other manga sites* (not reading) cannot be done the same way — the mini-browser's `Content-Security-Policy: script-src 'none'` (blocking all third-party JavaScript, a core safety rule of the whole proxy design since round 8) means a site being browsed cannot report anything about its own scroll position back to MangaFlow at all, by design. Doing this would require either running the other site's JavaScript (removing that safety rule) or rebuilding the mini-browser as a true scroll-synced native frame, which is a much larger change — happy to scope that separately if it's wanted badly enough to accept the trade-off.

### 8. A full pass over "every button, shortcut and option" (scope note)
Went through the items explicitly named this round (all above) plus a re-check of the buttons/shortcuts touched directly by those fixes (header buttons, Settings' keep-awake switch, the Profile window's every tab). A genuine, exhaustive click-through of *every* option on a real phone is not something that can be done from here without an actual device in hand — please flag anything specific that still looks or acts wrong after this round, the same way the screenshot and roliascan.com report were used this time, so it can be checked with real evidence instead of guesswork.

---

## Round 42 — Full Change Log

The owner reported that round 41's fixes (Export button, date filter, header-hide) looked completely unchanged on their phone, despite the GitHub push having genuinely succeeded. That mismatch pointed at something bigger than any one button.

### 1. Found the real reason earlier rounds could look like they "never arrived": no cache-busting (index.html)
**Root cause:** every single round, every file kept the exact same name and address — `app.js`, `profiles.js`, `style.css`, and so on, every time. A browser's cache (and, on mobile data, sometimes the phone carrier's own network-level cache too) decides whether it already has a file **purely by that address** — it has no way to know the *contents* at that address changed on the server unless the address itself changes or it happens to re-check. With the same address reused round after round, a phone could easily keep running JavaScript from several rounds ago while genuinely believing it was looking at "the site" — making brand-new, correctly-deployed fixes look like they had never been applied at all, which matches exactly what was reported.
**Fix:** every local `<script src="...">` and `<link rel="stylesheet" href="...">` tag in `index.html` now ends in `?v=42` (see the long comment right above them). Changing that number forces every browser to treat the file as a completely new address it has never cached before — a clean, forced re-download, every round, no exceptions. **Going forward this number will be bumped automatically whenever these files change**, so this class of problem should not come back. **One-time action needed on your end:** since this fix only takes effect once the new `index.html` itself is loaded fresh, please do ONE hard refresh / "clear site data" for the MangaFlow address on your phone after this update goes live — after that one time, this mechanism keeps everything current automatically.

### 2. Header now also hides while scrolling MangaFlow's own search/start page (app.js, style.css)
Re-read the round 41 note that said hiding the header while browsing *another* site's content is technically impossible (that still stands — see below). But browsing **MangaFlow's own search results and start page** is a different story: that content lives in `#viewport`, which is MangaFlow's own element and fires normal scroll events MangaFlow can read. **Added:** the header now hides on scroll-down and reappears on scroll-up while looking at MangaFlow's own start page / search results, the same behaviour reading mode's header already had. It is reset to visible automatically the moment you navigate anywhere else, so it can never get stuck hidden on a different screen.
**Still not possible:** hiding the header while an *external* site is open inside the mini-browser iframe. That site's scrolling happens inside its own separate document, which MangaFlow cannot read (a different website) and whose JavaScript is completely blocked by design (`script-src 'none'`, a core security rule since round 8) — so there is no signal, from either side, that could ever reach MangaFlow. This is a hard technical wall of the current proxy design, not an oversight.

### 3. Re-confirmed: Export button + date filter code from round 41 is correct and already deployed
Re-checked both pieces of code line by line again: the Export button's `line-height:1` fix and the date filter's dual `input`/`change` handling are both syntactically valid and present in the pushed commit. Given finding #1 above, the most likely explanation for these "still" not working is that the phone was running cached code from before round 40/41 ever reached it. Please re-test after the one-time cache clear mentioned in #1 — if either one is still visibly wrong after that, a fresh screenshot showing the current (round 42) state would help pin down anything genuinely still open, the same way it did for the original Export-button report.

---

## How to Improve Further

### Translation quality
- Run a real translation API (DeepL, Google Translate) instead of on-device — better for long sentences
- Cache translations so re-opening a chapter is instant
- Let the user edit individual bubble translations

### PDF export
- Pre-translate all pages before the download starts (currently only translated pages get overlays)
- Support multi-column text reflowing
- Let the user choose font size

### Chapter loading
- Cache the chapter list in localStorage so it loads instantly on revisit
- Show a progress bar during `morePages()` pagination

### History / Cloud
- Add per-chapter progress (page number saved, not just "read")
- Add a "currently reading" shelf separate from history
- Show reading streaks / stats

### Accounts Worker
- PBKDF2 instead of SHA-256 for code hashing (needs paid Workers plan for more CPU)
- E-mail recovery option
- Cron Trigger to auto-delete old history rows daily
- Per-day reading chart for the admin

---

## Security Notes

- **keepAwake**: Always resets to `false` on page load. Never persists across reloads.
- **Tokens**: 30-day expiry. Stored in D1. Cleaned up on each login.
- **Code hashing**: SHA-256(PEPPER + salt + user + code). Never the raw code.
- **Fail lock**: 5 wrong tries → 15-minute lockout per username.
- **CORS**: Set `ALLOWED_ORIGINS` in the Worker to your GitHub Pages URL.
- **CSP (index.html)**: `script-src 'self' 'wasm-unsafe-eval'` — no inline scripts, no CDN.

---

## Continuing Development with Claude

Paste this file at the start of a new session to give Claude full context. Then describe what you want to fix or add. Claude will read this history and continue from Round 43.

**Files to always include in context when asking Claude:**
- `app.js` — main logic
- `translate.js` — translation overlay
- `profiles.js` — profile + history UI
- `accounts-worker.js` — cloud backend
- This `MANGAFLOW.md`

**Useful starting prompt:**
> "Here is MANGAFLOW.md (Round 43). I want to [describe your request]. The files are attached."

## 4ze. Round 71 — "The site is missing 1 chapter: 26 (HTTP 404)" -> CHAPTER RESCUE + automatic retries (mgeko "Should I Make You a Nuclear Weapon?")
**Report:** chapters in list 55, expected 56, gap 26 guessed as `...-chapter-26-eng-li`, the site answered 404 -> "the site is missing chapter 26".
**Cause:** the gap finder (round 55) only COPIES the address pattern of the neighbours. If the site wrote that one chapter differently (another ending such as `-eng`, `-eng-li-2`) the guess is a 404 and a chapter the site HAS was called missing.
**Fix (app.js, `rescueChapter`):** a chapter is called missing only after: (1) NEIGHBOUR LINKS: the nearest 4 listed chapters' pages are opened (each fetched once, `navMemo`) and every link is read (rel=prev/next, Prev/Next buttons, any link whose address has the wanted number); the first that really answers wins; (2) OTHER ADDRESS FORMS: endings used by other chapters of this manga, shortened endings, `-2`/`-3`, with and without the final slash (max 10, 3 at a time); (3) CONFIRMATION: if the neighbours' own Next/Previous links jump over the number, the site itself skips it -> only a toast, no red pop-up ("confirmed" in the report). Budget 30 rescues per reading session. It runs from both the background audit (`checkGap`) and `fillChapter` when a guessed chapter 404s (then the chapter reloads from the new address).
**Slow connection:** a chapter that "could not be checked" (timeout/5xx) is asked again by itself after 12 s, 40 s and 100 s (`verifyChapterList`).
**Pitfalls found while testing:** (a) the new helper must NOT be called `looksLikeChapter` (an older function of that name exists; JavaScript silently replaced it) -> named `chapterAnswers`; (b) `chapterPool` hands errors back as values, so `poolFetchDoc` was added where a real rejection is needed.
**Tests:** `r71.js` (MODE=real / skip / form / slow): real -> chapter 26 appears in the menu; skip -> calm toast, no pop-up; form -> found by other endings; slow -> chapter retried after an HTTP 503. Whole regression (176 checks + reg2 + kings/mgeko/soft404/acct) rerun.
**Repos:** the experimental Python proxy folder was removed again from Mangafox; all three repos hold the plain HTML/CSS/JS site.

## 4zf. Round 72 — manhuatop "The site is blocking MangaFlow (admin0)" / "Could not load Chapter 67: no proxy could load it ... NetworkError" (list of only 4 chapters)
**Report (build 68):** reading unOrdinary on manhuatop.org (414 chapters on the site) from chapter 65; the chapter list had only 4 entries and chapter 67 failed with a plain network error from all three proxies; the pop-up was titled "The site is blocking MangaFlow".
**Causes found:** (1) `explain()` matched the word "Cloudflare" inside the proxy error's own tip ("free on Cloudflare") and so called a pure NETWORK failure "the site is blocking MangaFlow" -> the "Tip:" tail is cut off before classifying. (2) A chapter that failed only because of the network opened the big red pop-up on the FIRST failure, before the keeper's automatic retry ran -> the first 2 such failures only change the box line ("Trying again by itself…", retry after 3 s, then 6 s); the pop-up with the report appears on the 3rd failure. (3) The chapter-list lookup failed once (network) and nothing asked again -> one retry after 1.5 s when the lookup threw. (4) Madara sites show only the newest ~50 chapters plus chapter 1 on the series page, so opening chapter 65 gave 1, 65, 365..414 and Next would jump to 365 -> if the nearest listed chapter on either side is more than 30 numbers away, the site's full list (`ajax/chapters`) is requested and used when longer.
**Not provable from here:** why all three proxies failed at that moment (a short outage of the proxies or the connection is the most likely reason; the Cloudflare server of the site cannot be reached from the build machine).
**Tests:** `r72.js` (MODE=hole: list 414 with 66 right after 65; MODE=net: eight network failures for chapter 67, no pop-up, the chapter loads by itself within ~40 s) + the full regression.

## 4zg. Round 73 — mgeko list page: "An icon / text font could not be loaded" (Font Awesome 5 Free) + "P2-PLACEHOLDER-NOSRC" (`?v=75`)
**Report (build 72, mgeko.cc/jumbo/manga/):** 11 style sheets repaired through the proxy, but 1 of 141 fonts ("Font Awesome 5 Free") still failed -> notice "icons may look like empty boxes"; the page check also listed `P2-PLACEHOLDER-NOSRC` (1 spinner picture) although 111 cover pictures were loaded.
**Fixes (app.js):** (1) FONT AS DATA: when a font is still in the 'error' state after the proxy re-send, its first .woff2/.woff is downloaded through the proxies as plain data (each proxy in turn, <= 600 KB, <= 6 files), written into the repaired sheet as a `data:` address - no further request and no CORS needed. (2) The icon-font notice only counts a failed icon font when an element on the page really uses that family AND weight (the report now lists the weight: "Font Awesome 5 Free 400"). (3) `P2-PLACEHOLDER-NOSRC` is not raised when the page already shows 3+ real pictures. (`script-src-attr` blocks in the report are harmless inline-handler blocks and were already ignored by the pop-up logic.)
**Test:** `r73.js` - a sheet whose font files fail as fonts but work as data: before = both faces `error` + notice; now both `loaded`, no notice.
**Still unknown:** why the regular-weight file failed natively on the user's phone; the report line will now say which weight.

## 4zh. Round 74 — Auto-scroll play button (new add-on file `autoscroll.js`) + the reader address box follows the chapter (`?v=76`)
**Request:** a play button (left side, below the header, under the reload wheel) that scrolls the chapters by itself like one tap, waits a few seconds (default 3) and repeats until the end of the chapters; a Settings switch to show/hide it and a box for the seconds; a SEPARATE file so the old code is not touched. Also: the address box in reading mode must show the link of the chapter being read (it kept chapter 1's link when chapter 2 was on screen).
**New file `autoscroll.js`** (fully commented): one round button `#mfAuto` (play triangle / pause bars) fixed under `#mfWheel` (top = `--col-top + --mfw + 12px`, left edge). Click = start/pause, Esc = stop. A chained `setTimeout` calls `step()` every N seconds: `scrollBy(85 % of the screen height)` (the same amount as one tap in app.js), skipped when the tab is hidden or you touched/scrolled/pressed a key in the last 1.5 s. At the page bottom it waits for the next chapters (app.js says `MangaFlowReaderInfo().atEnd/busy`) and stops with "End of the chapters" only when no more chapters exist (2 rounds), or after 4 rounds at the bottom when the helper is missing. While running it holds a Screen Wake Lock (Settings: "Keep the screen on while auto-scrolling"). Leaving reading mode or switching the button off stops it.
**app.js changes (small):** settings `showAuto` (true), `autoSecs` (3, clamped 1-60), `autoAwake` (true); `applyAddons()` toggles `body.no-auto`, writes `window.MangaFlowAutoCfg` and fires `mf-auto-config`; `window.MangaFlowReaderInfo`; Settings card line "Auto-scroll button  every [3] s" + "Keep the screen on while auto-scrolling" (index.html, next to Chapter slider / Reload wheel); diagnostic line "Add-ons: ... autoscroll true".
**Address box:** `#rdAddr` is updated the moment the chapter on screen changes (scroll handler) and again in `rememberChapter`; a box you are typing in is never overwritten. The browser address (#r=) already followed the chapter after a 600 ms pause.
**Remove the feature:** delete the `<script src="autoscroll.js">` line (and the file); the Settings switches then do nothing and nothing else changes.
**Test:** `r74.js` (4-chapter mock): button sits under the wheel (190 > 180 px), click scrolls, pause holds still, resume runs to the end and stops with "End of the chapters" at the bottom, the address box shows chapters 1,2,3,4 in turn, switching the setting off hides the button.

## 4zi. Round 75 — every address box follows the chapter + auto-scroll v2 (`?v=77`)
**Request:** (1) when reading moves from chapter 1 to chapter 2 the link in the SEARCH box must become chapter 2's link (usually only the last number changes) so each chapter can be fetched by its own link; the working site must not be affected. (2) Make the auto-scroll button behave like the owner's reference file (hide on scroll down / show on scroll up, scroll-up pause), placed under the reload wheel, seconds editable in Settings only (no gear next to the button), show/hide switch in Settings.
**Address (app.js):** new helper `followChapterAddress(url)` (next to `setAddress`) writes the chapter link into `#addrHero`, `#addr`, `#addr2`, `#rdAddr` and the phone pill text, skips a box you are typing in, refreshes the clear (x) buttons by hand. It is called from `startReading` (chapter that opened), the scroll handler's chapter-change branch (instant, also during auto-scroll) and `rememberChapter`. It never navigates and never touches history/`#r=`, so nothing else changes.
**Auto-scroll v2 (autoscroll.js):** hides with the site's own `body.scrolling` class (CSS only) and returns on scroll up; user touch/wheel/key/scroll-up sets `lastUser` and the next scroll waits until N seconds after it (then continues by itself; only the button, Esc or the last chapter stops it; wake lock stays); countdown ring (SVG circle) fills during each wait; `stop()` removes `body.scrolling` so the button is back. Seconds = `autoSecsClamp` in app.js (0.5-60, step 0.5, wrong value = 3), same rule inside the add-on. Settings input: min 0.5, step 0.5.
**Behaviour to know:** while it runs and the button is hidden, scroll up a little (the button returns) and press it to pause.
**Not used from the reference:** its gear/panel (seconds live in Settings), its own black-and-white colours (the button keeps the site's look), its header guessing (the button is placed by the site's own variables). The demo artifact link could not be opened; the three attached files were used.
**Tests:** `r75.js` (clamp 0.3 -> 0.5, 2.26 -> 2.5; hidden while scrolling down; ring runs; button back on scroll up; waits ~N s then continues; still playing) and `r75b.js` (all address boxes show chapters 1,2,3,4 in turn; stops at the end; Settings switch hides it) + the full regression.

## 4zj. Round 76 — auto-scroll: the phone still locked after a few minutes -> two-layer keep-awake (`?v=78`)
**Report:** the button works, but while it scrolls by itself the phone locks like normal after a few minutes.
**Cause (most likely):** round 74 used ONLY the Screen Wake Lock API. Some phones/browsers do not have it, refuse it (battery saver, in-app browsers) or release it by themselves, and the old code never asked again. Not provable from here (no real phone).
**Fix (autoscroll.js only):** layer 1 = Wake Lock, asked again at once when the system releases it; layer 2 = a tiny silent black looping video (2 s, 64x64, mp4 + webm, base64 inside the file, turned into `blob:` URLs because the CSP allows `blob:` but not `data:` media) played invisibly while running (phones do not lock during video playback). Layer 2 starts when layer 1 is missing/refused; a 15-second check repairs whatever got lost; everything is released on pause/stop/end. The tip says "screen stays awake" or "(video mode)" or "could not keep the screen awake" so you can see what happened. Settings > "Keep the screen on while auto-scrolling" still switches both layers off.
**Test:** `r76.js` MODE=lock (lock held, no video), refuse and none (video plays), drop (lock released by system -> asked again), pause releases everything, no CSP errors. Full regression not repeated (only the add-on file changed); r75/r75b re-run.
**Limit:** a phone's "battery saver" or a very strict browser can still override both; then the tip says it could not keep the screen awake.

## 4zk. Round 77 — "the link in the search bar still does not update" + "the site feels slower" (`?v=79`)
**Report:** after round 75/76 the chapter link in the box still seemed to stay on chapter 1; the site also felt slower. Asked: mock run, debugging, check everything incl. shortcuts.
**Link (root cause found by measuring):** the link DID change in the mock, but on a phone-width screen a long link is wider than the box and an input shows only its START (measured: 540 px of the link hidden, `scrollLeft` 0). The chapter number is at the END, so the change was invisible. Fix (app.js): `showTail(box)` scrolls the box to the end of the link whenever `followChapterAddress` writes it and again when a box loses focus while reading; the phone pill shows the start of the site + the END of the link. Second fix: the follow-code now runs whenever the chapter on screen differs from the last one written (`addrIdx`), not only when `R.cur` changes (a jump may set `R.cur` itself); `addrIdx` is reset in `startReading` and `jumpTo`.
**Speed:** compared builds of rounds 73, 74, 75, 76 on a heavy mock (12 chapters x 14 pictures, normal and 4-6x slowed CPU, with and without auto-scroll): no real difference in load time, long tasks or frame gaps. The profiler did show the auto-scroll add-on's scroll listener among the busiest scripts although it did nothing while off: it now returns at once when auto-scroll is not running (autoscroll.js). A real-phone slowdown cannot be reproduced here; if it is still slow, send the diagnostic (Settings > Troubleshoot) right after a slow moment.
**Shortcuts checked (r77.js, 16 checks):** N, P, C (open/pick/close the chapter menu), T (theme), Home, End, Esc (closes menu first, then leaves reading), arrow keys (setting), chapter jump from the menu, typing box not overwritten, start-page box keeps the last chapter link, no page errors.
**Tests:** `r77.js`, `r77b.js` (long link on a phone width: tail visible), `perf.js` (speed compare, PROF=1 CPU profile) + the full regression.

## 4zl. Round 78 — slow opening, chapters stopping at 2-3, auto-scroll vs. lock, install as app + share sheet, standalone apps (`?v=80`)
- **Reading mode opened late (7-8 s).** Cause: `analyze()` waited for `loadSeriesList` (up to ~40 guessed series addresses, one after another) and the round-72 hole check before returning. Fix: that work is now `improve()`; it gets a 1.2 s head start (fast sites still open with the full list), otherwise the reader opens at once with the quick list and `startReading()` swaps the better list in when `improve()` ends (boxes are re-numbered by their address, `R.cur/first/next` recalculated, a newer session `R.gen` is ignored). Mock: reader opens in ~1.9 s (was ~7.5 s).
- **Reading stopped after chapter 2/3** on sites whose addresses are `/<name>-N/` (no word "chapter", no list page). Fix: `tailNum()` + `findStep` fallback follow the page's own Next/Prev link when it has the same address stem and the number goes up/down. Mock (`r78a.js`): 6/6 chapters.
- **Small speed-ups:** `img.onload` no longer measures height when scroll anchoring works; `requestFill` waits 200 ms (was 60); pending-picture count only counts near chapters.
- **Auto-scroll now STOPS** when the page is hidden (screen lock, app switch): `visibilitychange`, `pagehide`, `freeze`, and a late-step check (timer more than 3.5 s late = the page was asleep, for browsers that never say "hidden"). Press the button again to continue. In the Android app the phone's own keep-screen-on flag is used (`window.MFNative.keepAwake`). Test: `r78b.js`.
- **Install as app + Share sheet:** `manifest.webmanifest` (with `share_target`), `sw.js` (network first), `pwa.js` (registers it), icons. A shared link arrives as `?url=` or inside `?text=`; `sharedLink()` in app.js finds the first http(s) link and opens it. Test: `r78c.js`.
- **Standalone apps (Mangat1 only):** `.github/workflows/build-apps.yml`, `apps/desktop` (Electron: Windows/Mac/Linux), `apps/android` (Capacitor + `MainActivity.java` with Share entry and keep-awake bridge). "Check for updates" button in Settings (pwa.js) and in the desktop menu reads the newest GitHub release of the app repo. NOT yet built or tested on a real phone/PC (the workspace has no Android/Windows tooling). iOS needs an Apple developer account and a Mac build: not included.
- Open items: roliascan "not shown in reading mode" false alarm; hiperdex hotlinked images; a mirror fallback for sites that block fetching; translation quality (needs a sample + language pair).
- Regression after the change: a1 48, a2 50, a3 82 PASS, kings reup/gap OK, mgeko OK.

## 4zm. Round 79 — Android app fit + server errors inside the apps
- **Cause 1 (servers failing in the app):** the Android app shows the site at `https://localhost`, and `proxyList()` treats "localhost" as "running the local launcher" and put `https://localhost/proxy?url={url}` FIRST in the server list. That address does not exist in the app, so every page/picture request failed there first. Fix: skipped when `window.Capacitor.isNativePlatform()` (or `MF_APP`) is present. Mock `r79a.js`: 19 wasted calls -> 0.
- **Cause 2 (your Cloudflare servers):** a server that lists allowed sites answers "forbidden origin" to the apps, whose origin is `https://localhost` (Android) or `null` (Windows/Mac). `worker.js` and `accounts-worker.js` now always accept these (constant `APP_ORIGINS`); accounts `/ping` reports version 5. The deployed workers must be REPLACED with the new files (Cloudflare -> Edit code -> paste -> Deploy).
- **Cause 3 (page under the status bar, header hidden):** the Android build used the newest Capacitor, which forces edge-to-edge. Now pinned to Capacitor 6, and `MainActivity.java` also pads the page by the system bars / notch / keyboard.
- Workflow: Java 17; release job needs the version job (tag no longer empty).

## 4zn. Round 80 (apps only) — automatic core-file updates inside the apps
- `apps/shared/live-update.js` + `apps/shared/sw.js` (Android): asks GitHub for the newest Mangat1 commit, downloads every core file into the cache `mf-live` (all or nothing), the service worker serves from it first, the built-in copy is the fallback. Quiet check at most every 6 h, plus Settings buttons "Update site files" / "Use built-in files". The repo's `index.html` gets the updater `<script>` added when cached.
- `apps/desktop/main.js` (Windows/Mac/Linux): same idea with a folder `<user data>/live`; menu "Update site files now"; preload exposes `MFLiveUpdate/MFLiveReset` to the Settings buttons (`pwa.js`).
- Skipped on purpose: `worker.js`, `accounts-worker.js`, `sw.js`, notes, packages, `apps/`, `.github/`.
- Mock test `r79b.js`: failed download changes nothing, success serves the new `app.js`, right `text/css` label, updater kept, reset restores the built-in files. Desktop part and real-phone behaviour are not tested here.
- Cloudflare note: the accounts server variable `ALLOWED_ORIGINS` must also list `https://localhost,http://localhost,capacitor://localhost,null` for the apps (done by the owner).

## 4zo. Round 81 — default bookmarks, site adapter (Page 2 buttons), PC app fixes (`?v=81`)
- **Default bookmarks (admin only).** Admin's bookmarks list has a "Default" tick box per bookmark. Ticked ones are stored by the accounts server (`/defaults/get` public, `/defaults/put` admin only, saved in D1 table `state` under key `:defaults`) and shown on EVERY profile's start page as "📌 Default". Other profiles still make their own bookmarks. Code: `profiles.js` section 5b, `app.js renderStart`, `accounts-worker.js` (re-paste it into Cloudflare; data is not deleted).
- **Site adapter (`adapter.js`, optional file).** Page 2 never runs the other site's scripts. The adapter READS them as text and turns simple click handlers (jQuery/vanilla, onclick="...") into safe rules (class toggle, show/hide, attribute), plus ready-made widgets: Bootstrap dropdown/collapse/modal/tab, aria-expanded, theme dark/light switch (remembered per site), read more, close buttons, search icon. Layer 3 reads same-site script files on first unknown click. Manual rules: localStorage `mf_adapter_rules`. Off switch: localStorage `mf_adapter` = `off`. Delete the script tag in index.html to remove it. Limit: React/Vue bundles and logic needing real code cannot be read this way. Mock test: `ad1.js` (9 checks pass).
- **PC app (Mangat1 only).** File/Edit/View menu removed (Update check lives in Settings); file:// pages send no Origin so the server refused them: the Electron main process now adds the Origin and fixes the answer header for `*.workers.dev`; preload no longer `require`s files (version passed by start argument).

## 4zp. Round 82 — hiperdex pictures, mirror fallback, roliascan false alarm (`?v=81`)
- **roliascan "Chapter check: not shown in reading mode" = false alarm (cause found in code).** The 30-second re-check (`auditReport(late)`) counted every chapter box that held a message, including a box still saying "Loading chapter N…" (spinner). A slow chapter was reported as "not shown". Fix: boxes with a spinner are skipped; only failed boxes or boxes with a real error message count.
- **hiperdex (picture host that checks the Referer).** `worker.js` (re-paste into Cloudflare `mangaflow-proxy`): for pictures it now also sends `Origin` and `Sec-Fetch-*` headers and tries the site's other spelling (with/without `www.`) as Referer. `app.js`: two more last-resort picture routes after weserv: `wsrv.nl` and `i0.wp.com`. Cannot be proven from the workspace (no access to the site): if "Page 1 could not be loaded" still appears, press Details and send the report.
- **Mirror fallback for blocked sites.** After every normal route fails (403, timeouts, plain bot block), a normal GET page is asked from `r.jina.ai` (opens the page like a browser) and then `web.archive.org` (older saved copy). Never used for "does not exist" answers, search engines, POST, or a "prove you are human" check (the round 16 rule stays). One small note tells the person a mirror was used. Off switch: settings value `mirrorFallback = false`. Limits: free services, can be slow; pictures do not go through mirrors. Mock test `r82.js` (blocked: mirror used; 404: not used; switched off: not used).

## 4zq. Round 83 — mgeko "The site is missing 12 chapters" (list of only 50, guessed addresses) (`?v=81`)
**Report (diagnostic of 2026-12-20):** Office Worker Who Sees Fate on mgeko.cc: "listed 51, expected 189, gaps 138, verified 126, not on site 64, 65, 101-110 (HTTP 404)" and a red pop-up "The site is missing 12 chapter(s)".
**Cause (checked on the real site):** the series page shows only the newest 50 chapters and links to `/manga/<name>/all-chapters/`. MangaFlow ignored that link, GUESSED the other 138 chapter addresses, asked the site for each (126 requests) and reported the guesses that answered 404. The site really has only 177 of the 189 numbers, so the report was true, but it was reached the slow way and shown like an error.
**Fix (general, not mgeko-only):**
- `fullListLink()` + `morePages()`: when a page links to its full list ("All chapters", "View all chapters", "Full chapter list", or an address ending in all-chapters / chapter-list / full-list / chapters, same website, same series) that page is read FIRST (one hop) and joined to the list; its own "1 2 3" pager is read too. Chapters from such a list are marked `full`.
- `fillChapterGaps()`: a list that is 80% or more `full` is the site's own complete list, so nothing is guessed (no 404 flood). One quiet note names the numbers the site itself skips.
- `auditReport()`: when the only problem is "404 / not found" chapters (nothing unchecked, nothing unshown) a quiet note replaces the red pop-up. Chapters that could not be checked or could not be shown still open the pop-up as before.
**Test:** `r83.js` (mock of this layout): all-chapters page read, 0 requests for the skipped numbers, no pop-up, 176 chapters in the menu. Apps get this automatically through the core-file update (apps load `app.js` from Mangat1).

## 4zr. Round 84 — screen names, Back button/Backspace, Browser-tab adapter v2, full security hardening (`?v=84`)
**Screen names (fixed everywhere):** **Home** (start page/dashboard), **Browser tab** (the mini browser, was "Page 2"), **Reading mode** (chapter reader, was "Page 3"). `screens.js` writes the current name to `document.body.dataset.screen` and the tab title; nothing else changed.
**Back navigation (`window.MFBack()` in app.js):** one function for Android Back, Backspace (not while typing), Alt+Left/Right, mouse side buttons and the Windows app-command. Order: open dialog → chapter list → search pop-up → clip list → previous page (history) → at Home in the apps: "Press Back again to close" then exit. `MainActivity.java` asks `MFBack()` on every Back press (`OnBackPressedCallback`): `ok` handled, `exit` close, otherwise Capacitor default. `main.js` forwards `app-command browser-backward`.
**Browser tab adapter v2 (`adapter.js`, version 2):** new helpers for hover menus (tap to open/close), accordions/FAQ, back-to-top, cookie banners (hide), slider arrows, `<select>` that jumps to a page. Each success WRITES A RULE (`selFor` + steps, `auto:1`) saved per website in `mf_adapter_learned:<host>`, so the next visit uses the rule first. `MangaFlowAdapter.exportRules()/importRules(text)` share rules. Site scripts still never run. Test `ad2.js` (menu, FAQ, top, cookie, select jump, rules written).
**Not done (honest):** a real second browser engine inside the apps (Electron `webview`/BrowserView, Android in-app browser) is a separate, bigger step; sites' own scripts still cannot run in a web page.
### Security (report in SECURITY_REPORT.md)
- `accounts-worker.js` (version 7, re-paste in Cloudflare `mangaflow-accounts`): PBKDF2-SHA256 code hashing (old SHA-256 upgraded at next sign-in), sign-in tokens stored only as SHA-256 hashes (everyone signs in again once), per-address limits (login 30/15 min, register 6/h, bad 40/15 min), refusal of easy codes, security log table `seclog` + admin route `/admin/seclog`, decoy routes (`/.env`, `/admin`, `/wp-*`, `/backup*` …), response headers, 300 KB body limit.
- `worker.js` (re-paste in `mangaflow-proxy`): locked to `https://dharmadr.github.io` + app origins (edit `ALLOWED` for other addresses), redirects followed by hand with re-checks (SSRF), IPv6/IPv4-mapped/localhost blocks (and fix: hosts like fdroid.org were wrongly blocked), only ports 80/443/8080/8443, size limits.
- Electron (`apps/desktop`): sandbox on, `will-navigate` blocked, only http/https opened externally, `<webview>` refused, permissions denied except copy/fullscreen/wake-lock, live-update files checked against GitHub's git SHA-1 + path-traversal guard; Electron 33 → 45.8.2, electron-builder 25 → 26.18 (0 production vulnerabilities).
- Secrets: an old Google API key was found in Git history of all 3 repos. Removed from files (only a hash fingerprint remains for clean-up). **Must be revoked in Google Cloud by the owner.**


## 4zs. Round 85 — Draggable scroll button "Smart Reading Navigator" (`smartfab.js`, `?v=85`)
**Request:** a movable scroll button like the floating icons in Chrome/Opera, mainly for Reading mode but on every screen, with an on/off switch in Settings, hiding while scrolling like the other buttons.
**What was built:** new add-on `smartfab.js` (no libraries, fully commented, one instance guard, `destroy()` cleans everything). Pointer Events (mouse/touch/pen), position kept inside the screen and saved as fractions in `localStorage` (`mf_smartfab_pos_v1`), re-clamped on resize/rotation, snaps to the nearest side edge. Adaptive speed curve + acceleration + smooth glide (see MANGAFLOW_GUIDE.md section 6). Hides on normal scrolling and returns after 750 ms; hidden when a dialog is open or the page is not scrollable. Keyboard: arrows, PageUp/Down, Home/End when the button has focus. Light/dark theme, reduced motion, ARIA label.
**Settings:** `settings.showSmartFab` (default true) in app.js; checkbox `#setSmartFab` "Draggable scroll button"; `applySettings()` calls `MangaFlowSmartFab.setEnabled()` and toggles `body.no-smartfab`.
**Bug found and fixed in testing:** in the Browser tab the frame keeps the SAME window object when a new page loads but loses its scroll listener, so the button did not hide after the first page change. Fix: the listener is tied to the frame's DOCUMENT and re-attached on every load. Test `fab3.js`.
**Tests (Playwright mocks, 0 page errors):** single instance; slow drag precise (120 px finger = ~255 px page), fast drag ~808 px; glide stops; edge snap; position survives reload; hides ~750 ms after scroll; Settings toggle; hidden under dialogs; Pixel 7 touch in Browser tab; landscape rotation stays on screen; stops at top. **Not tested:** real phone / real WebView / real chapters on live manga sites.


## 4zt. Round 86 — apps rebuilt as complete apps, updater fixed, slowness / partial chapters fixed (v1.0.7, `?v=86`)
**What the owner saw:** (1) only Mangat1 had apps; (2) after installing a newer app the new draggable scroll button never appeared ("only small updates"); (3) the new app was slow and chapters loaded only partly (old app was fine).
**Root causes found:**
1. *Stale downloaded copy beats the new app.* Android: the updater kept downloaded files in ONE cache called `mf-live`, which survives an app upgrade; the service worker served it before the built-in files, so an upgraded app kept running OLD index.html/app.js. Windows/Mac/Linux: the same with the `<user data>/live` folder, which `main.js` always preferred. Proven with an upgrade simulation (old app + stale cache -> new files: button missing; after the fix: button present).
2. *Heavy updater.* Every update downloaded ALL 34 site files (about 21 MB incl. OCR data), one after another, 4 s after start, while the person was opening a chapter -> slow app, memory pressure, half-loaded pictures.
3. *Round 82 fallbacks multiplied the work when the connection is weak:* every failed picture went through 4 routes instead of 2, and every failed chapter page (even a plain timeout) was sent to two slow mirrors (up to 2 x 20 s).
4. (Not a cause) app.js logic itself: six versions (Dec 6 -> today) timed on the same mock with a healthy server load a chapter equally fast; worker.js old vs new gives identical bytes/status.
**Fixes:** `build-info.json` is written at build time (build id `1.0.7-<commit>`, the GitHub fingerprint of every built-in file). Android `sw.js` names the downloaded cache `mf-live-<BUILD>`, deletes every other `mf-live*` cache at start and reloads once; `live-update.js` v2 downloads only new/changed files (size checked), 3 at a time, after 20 s, only when the page is visible. Desktop `main.js`: the live copy is used only if its `.build` equals the app's build id (otherwise deleted); updates copy the built-in folder, overlay the changed files (git fingerprint checked), switch only when all arrived. Mirrors only for a real block (HTTP 401/403/429/451/503, forbidden, captcha, challenge) and max 4 tries per site per session, 10 s each; the two extra picture routes (wsrv, i0.wp.com) start from the second round of tries (hand-pressed Retry uses them at once). New Settings > Updates > **App info** button shows build id, commit, files that came from an update, and whether the scroll button file is loaded.
**All three repositories** (Mangat0, Mangafox, Mangat1) now contain `apps/` and `.github/workflows/build-apps.yml`; each builds its own apps (release tag `v1.0.7`) and each still works as a website (GitHub Pages unchanged). Workflow strips `server.js`, `check-guide.js`, `*.test.js` from the apps.
**Tests:** upgrade simulation (stale cache reproduces the bug; fix verified), updater test against a fake GitHub (only 2 changed files downloaded, second check says "same", reset works), Electron 45 smoke (stale live folder ignored and deleted), failure-path counts, scroll button in real Reading mode (visible, on top, scrolls), fab1-3 regression. **Not tested:** on a real phone / real PC with your live manga sites.

## 4zu. Round 87 — scroll button v2, one hide rule for all floating buttons, self-healing speed watchdog, admin window always opens (v1.0.8, `?v=87`)

**Asked:** app slow again after v1.0.7 (and a self-correcting algorithm); scroll button: simple icon (two lines + down arrow), hide on scroll-down / show on scroll-up like every other button (and a rule so any NEW button does the same, full-screen button excepted), dragging only scrolled about one screen; Admin/profile button not opening in the installed app.

**Findings (honest):**
- Slowness: headless bisect over 7 versions showed NO regression (software rendering cannot show GPU cost). Likely cause (not proven on a phone): the Round 85 scroll button used `backdrop-filter: blur(12px)` + `will-change` over a scrolling picture page, plus v1.0.7 being the first install where Round 84/85 code actually ran (older installs were stuck on a stale cache). Fix = remove the expensive look AND add a watchdog (below).
- Hide bug: the button had its own hide logic, was never added to the id list in style.css and ignored `body.scrolling` / `body.p2-hide`.
- One-screen bug: speed came from finger SPEED with a 90 ms idle stop, so the page only moved while the finger moved; it also stopped for good at the bottom (broke endless/lazy chapters).
- Admin in app: could NOT be reproduced in a simulated Android-origin app (chip, sign-in, admin tab all worked). The only silent-failure path found: the window opened only AFTER `render()` finished, so any failure in `render()` = nothing happens. Fixed defensively (see below). If it still fails in the real app, Settings > Updates > App info + a screenshot of the new error text will pinpoint it.

**Changes:**
1. `smartfab.js` v2: solid 52 px circle, icon = two short lines + down arrow, no blur / will-change. Joystick scrolling: speed from the finger distance from where it first touched (dead zone 10 px, 40..3200 px/s, curve ^1.6, x1.5 after 1.2 s); keeps scrolling while held; glide on release; never gives up at the bottom. Test: a 3 s hold scrolled ~12 screens in a 4-chapter mock.
2. Shared hide rule: CSS class `mf-autohide` (style.css) = hidden while `body.scrolling` (Reading) or `body.p2-hide` (Browser tab), shown on scroll-up / at top. The button uses it (stays visible while dragged). `window.MFUi.hold(ms)` (app.js) keeps buttons still during button-driven scrolls.
3. `uiguard.js`: tags any small `position:fixed` button that has no hide rule with `mf-autohide` (skips dialogs, toasts, full-screen buttons, `data-mf-keep`). `MFUiGuard.report()` is shown in App info.
4. `perfguard.js`: measures frame times while scrolling; 2 janky samples (>18% of frames over 50 ms) switch on `body.mf-lite` (no blur / shadows / will-change); remembered; retried every 7 days; Settings > Speed mode: Auto / Always lite / Off. `MFPerf.state()` in App info. Test: forced jank switched lite on.
5. `profiles.js`: `openSafe()` opens the window first, then draws; on error shows the message with Retry / Sign out / Close; admin rows sanitised. Tested with junk server answers.
6. `index.html ?v=87`, `sw.js` cache `mangaflow-shell-87`, new Settings select `#setPerf`, App info extras.

**Tests run:** fab6 (drag range, hide/show, no blur), rd1, fab2/fab3, adm (Android-origin admin, normal + junk data), perfguard jank simulation, `node --check` on all JS.
**Not tested:** real phone GPU speed, the real accounts server (sandbox cannot reach it), real manga sites.
**IMPROVE:** send MFPerf numbers to the admin Reports tab; measure long tasks too.
