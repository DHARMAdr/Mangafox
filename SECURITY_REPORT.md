# MangaFlow security report (Round 84, 2026-12-26)
Checklist item → result. "Owner" = something only you can do (Cloudflare / Google / GitHub accounts).

| # | Item | Result |
|---|------|--------|
| 1 | Proper authentication | Accounts: name + 6-digit code, PBKDF2 hashing, lockout after 5 wrong tries, per-address limits. Honest: 6 digits is weak by nature; keep the admin code long and secret. |
| 2 | Hide API keys | No keys in current code. Old Google key found in Git history → removed, **Owner: revoke it** (Google Cloud → APIs & Services → Credentials). Cloudflare secrets (ADMIN_CODE, PEPPER) live only in Cloudflare variables. |
| 3 | Lock down database | D1 is reachable only through the Worker; all queries use bound parameters; tokens stored hashed. |
| 4 | HTTPS | GitHub Pages and workers.dev are HTTPS only; HSTS header added to the accounts API. |
| 5 | Hash passwords | PBKDF2-SHA256 + per-user salt + optional PEPPER (set PEPPER in Cloudflare). Old hashes upgrade automatically. |
| 6 | Server-side validation | Names/codes/text cleaned and length-limited on the server; body limit 300 KB; easy codes refused. |
| 7 | Block XSS | Browser tab sandbox + CSP `script-src 'none'` (other sites' scripts never run); text from users is inserted as text. |
| 8 | Log suspicious activity | New `seclog` table (wrong codes, refused origins, decoy hits, floods, bad tokens, non-admin admin attempts); read via `/admin/seclog`. |
| 9 | Lock admin routes | Admin routes check the signed-in role; non-admin attempts are logged. |
| 10 | Parameterized queries | Yes, everywhere (checked). |
| 11 | Environment variables | Names only in repo: ADMIN_USER, ADMIN_CODE, ALLOWED_ORIGINS, PEPPER (optional PBKDF2_ITER). **Owner:** make sure ADMIN_CODE and PEPPER are set and long. |
| 12 | Rate limiting | Accounts: per name + per address. Proxy: per-instance limiter (Cloudflare dashboard rate-limit rule recommended). |
| 13 | CORS | Accounts: ALLOWED_ORIGINS (set it). Proxy: default allow-list = your site + apps. |
| 14 | Security headers | Added to the API (nosniff, no-referrer, HSTS, CSP, frame-deny). The static site is on GitHub Pages, which does not allow custom headers (use meta tags / Cloudflare in front for more). |
| 15 | Session cookies | Not used (tokens in request bodies) → nothing to secure. |
| 16 | CSRF | Not applicable (no cookie auth; token must be sent explicitly). |
| 17 | Password-reset links | Not applicable (no e-mail; only the admin can reset a code). |
| 18 | Upload restrictions | There are no uploads. |
| 19 | Verify prices | No payments in MangaFlow. |
| 20 | Debug mode | No debug flag in production code. |
| 21 | Vulnerable dependencies | Production: none. Dev tooling updated (Electron 45.8.2, electron-builder 26.18); `npm audit` clean after update is checked by the build. |
| 22 | Unused packages | apps/desktop has only 2 dev dependencies, both used. |
| 23 | Exposed files | Repos are public by design (site code). No .env/keys/pem files in history. |
| 24 | Git history secrets | 1 finding (Google key, above). No GitHub/AWS/Slack tokens found. History not rewritten (public repo, key must be revoked instead). |
| 25 | Revoke leaked keys | **Owner** (I cannot access your Google account). |
| 26 | Decoys / anti-copy-bot | Decoy routes on the accounts API log scanners and block repeat offenders. Honest: a public manga reader cannot hide its own site files from copiers; decoys only catch automated probes. |
| 27 | Installed skills/plugins/MCP review | 39 plugins statically scanned: no obfuscated code, no exfiltration, no secret reading. Hooks only read local files. MCP servers run on their vendors' servers and cannot be inspected from here; review connectors in claude.ai settings and remove ones you do not use (Vercel, Dropbox, Higgsfield, ElevenLabs etc. have write access to your accounts). |
