# MangaFlow app build helper (ROUND 86).
# WHY: every app (Android / Windows / Mac / Linux) must know EXACTLY which site files it was built with, so the automatic updater (a) never lets an old downloaded copy
#      override a newer installed app, and (b) downloads only the files that really changed (before: every file, 21 MB, at every update).
# HOW: python3 make-build-info.py <www folder> <version> <repo owner/name> <commit sha>
#      writes <www>/build-info.json = { version, build ("1.0.7-abc1234"), commit, repo, builtAt, files: { "app.js": "<git blob sha>", ... } }.
#      The "git blob sha" is the same fingerprint GitHub shows for a file (sha1 of "blob <size>\0" + bytes), so the updater can compare it with GitHub's file list.
# IMPROVE: also store file sizes and show them in Settings.
import sys, os, json, hashlib, time
www, version, repo, commit = sys.argv[1:5]
SKIP = {'worker.js', 'accounts-worker.js', 'server.js', 'check-guide.js', 'sw.js', 'live-update.js', 'build-info.json'}
files = {}
for root, _d, names in os.walk(www):
    for n in names:
        if n in SKIP and root == www: continue
        p = os.path.join(root, n); rel = os.path.relpath(p, www).replace(os.sep, '/')
        data = open(p, 'rb').read()
        files[rel] = hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest()
info = {'version': version, 'build': version + '-' + commit[:7], 'commit': commit, 'repo': repo, 'builtAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'files': files}
json.dump(info, open(os.path.join(www, 'build-info.json'), 'w'), indent=0)
print('build-info.json:', info['build'], len(files), 'files')
