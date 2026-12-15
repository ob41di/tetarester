# TETA Rester

Eye, posture and movement breaks for people who sit at a computer all day.

Two parts, one codebase:

| Folder | What it is | Where it goes |
|---|---|---|
| `web/` | The website and shareable web app | Cloudflare Pages |
| `desktop/` | The desktop app (Windows and Mac). It runs in the background, dims every screen and starts at login | Installers built by GitHub Actions |

The desktop app loads the same `web/index.html`, so any change you make there shows up in both.

---

## 1. Put the website on Cloudflare Pages

1. Go to dash.cloudflare.com, then **Workers & Pages → Create → Pages → Upload assets**.
2. Name it `teta-rester` and drop in the **`web` folder** (not the whole project).
3. Deploy. It goes live at `https://teta-rester.pages.dev`.

Or from a terminal: `npx wrangler pages deploy web --project-name teta-rester`

If you'd rather connect GitHub to Cloudflare Pages: set the build command to *none* and the output directory to `web`.

## 2. Build the desktop installers (no coding needed)

1. Create a free GitHub repo called `teta-rester` and upload this whole project into it (folders included, `.github` too).
2. In the repo, go to **Releases → Draft a new release**, create the tag `v1.0.0` and publish it.
3. Wait about 10 minutes. GitHub builds `TETA-Rester-Setup-1.0.0.exe` (Windows) and `TETA-Rester-1.0.0-mac.dmg` (Mac) and attaches them to that release.
4. Open `web/index.html`, find `const DESKTOP_URL = '';` near the top of the script, paste in `https://github.com/YOUR-NAME/teta-rester/releases/latest`, and redeploy the website. A "Get the desktop app" card now appears for visitors.

**Building on your own computer instead:** install Node.js 20 or later, then:
```
cd desktop
npm install
npm start        # run it
npm run dist     # build an installer into desktop/dist
```

### First launch (the installers aren't code-signed yet)
- **Windows:** if SmartScreen appears, click **More info → Run anyway**.
- **Mac:** right-click the app and choose **Open**. On recent macOS versions, go to **System Settings → Privacy & Security → Open Anyway** instead.
- Signing certificates remove these warnings. They cost money (about USD $99/year from Apple, and a Windows code-signing certificate).

## What the desktop app adds
- Runs in the system tray (Windows) or menu bar (Mac). Closing the window keeps it running. Quit from the tray menu.
- Eye breaks dim **every monitor** to 10% or full black. The countdown and buttons appear on the screen your mouse is on.
- Starts quietly when you log in (you can turn this off in Settings).
- Pauses itself when you lock the screen or have been idle for 3 minutes. Being away 5+ minutes counts as a break.
- Typing-aware: if you're mid-keystroke when a break is due, it waits up to 30 seconds for a pause.
- Global shortcuts: **Ctrl/⌘ + Alt + B** starts a break now, **Ctrl/⌘ + Alt + P** pauses or resumes, **Esc** snoozes a break.
- The tray menu shows the countdown, plus pause options (30 min, 1 h meeting, until tomorrow), focus mode, and quick on/off switches for **Notifications** and **Start with Windows**. You can hide the tray icon in Settings.
- Every timer is adjustable in Settings and overrides what your profile suggests: posture, eye break frequency and length, movement frequency and length, water goal, and the water bottle nudge (every 15 min by default; tap the bottle to log a glass).

## Releasing an update (everyone gets it automatically)
1. Make your changes in `web/index.html`.
2. Bump the version in **two** places, to the same number (e.g. `1.0.1`):
   - `const APP_VERSION = '1.0.0'` near the top of the script in `web/index.html`
   - `"version": "1.0.0"` in `desktop/package.json`
3. Redeploy the `web` folder to Cloudflare. Website users see the update next time they open it, or straight away from **Settings → Update to latest version**.
4. On GitHub, publish a new release tagged `v1.0.1`. Within about 10 minutes:
   - **Windows:** Rester downloads the update quietly and shows "Update ready: Restart now / Later". Choosing Later installs it the next time Rester restarts.
   - **Mac:** Rester shows "Update available: Download". Drag the new app into Applications to replace the old one. (Fully automatic Mac updates need an Apple code-signing certificate.)
   - Anyone can also check by hand in **Settings → Update to latest version**.
5. Profiles, settings and stats are always kept.

Auto-update only works in installers built by the GitHub workflow. It knows where to look because the workflow supplies your repo name.
