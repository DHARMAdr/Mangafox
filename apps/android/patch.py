# MangaFlow Android - build helper. WHY: Capacitor creates the Android project; we must add the share entry and our Java file.
# HOW: run after "npx cap add android": python3 patch.py <android-project-dir> <version>.  IMPROVE: add a launcher icon from icon-512.png.
import sys, re, shutil, os
proj, ver = sys.argv[1], sys.argv[2]
man = os.path.join(proj, 'app/src/main/AndroidManifest.xml')
s = open(man).read()
share = '''
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/plain" />
            </intent-filter>'''
if 'ACTION_SEND' not in s and 'intent.action.SEND' not in s:
    s = s.replace('</activity>', share + '\n        </activity>', 1)
s = s.replace('android:launchMode="singleTask"', 'android:launchMode="singleTask"') if 'launchMode' in s else s.replace('<activity', '<activity android:launchMode="singleTask"', 1)
open(man, 'w').write(s)
dest = os.path.join(proj, 'app/src/main/java/io/github/dharmadr/mangaflow/MainActivity.java')
os.makedirs(os.path.dirname(dest), exist_ok=True)
open(dest, 'w').write(open(os.path.join(os.path.dirname(__file__), 'MainActivity.java')).read().replace('__VERSION__', ver))   # the version is written into the Java file (BuildConfig is switched off in new Android builds)
g = os.path.join(proj, 'app/build.gradle'); t = open(g).read()
t = re.sub(r'versionName\s+"[^"]*"', 'versionName "%s"' % ver, t)
open(g, 'w').write(t)
# the Kotlin library comes in two different versions (a known Capacitor/Android clash): pin them all to one version
if 'kotlin-bom' not in t:
    t = t.replace('dependencies {', "dependencies {\n    implementation platform('org.jetbrains.kotlin:kotlin-bom:1.8.22')", 1)
    open(g, 'w').write(t)
