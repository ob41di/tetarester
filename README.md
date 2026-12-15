# TETA Rester

Eye, posture and movement breaks for people who sit at a computer all day.

| Folder | What it is | Where it goes |
|---|---|---|
| `web/` | The landing page: features and download buttons | Cloudflare (deploys automatically on every commit) |
| `desktop/` | The app itself (Windows and Mac) | Installers built by GitHub Actions |
| `desktop/ui/index.html` | The app's screens: dashboard, settings and setup | Packaged into the installer |

## Releasing a new version
1. Make your changes.
2. Bump `"version"` in `desktop/package.json` (e.g. `1.0.1` → `1.0.2`) and commit.
3. On GitHub, go to **Releases → Draft a new release** and create the tag `v1.0.2` (it must match). Publish.
4. GitHub Actions builds `TETA-Rester-Setup.exe` and `TETA-Rester-mac.dmg` and attaches them to the release (about 10–15 minutes).
5. Installed copies find the update by themselves. Windows installs it on restart; Mac shows a Download button. The website's download buttons always point to the newest release.

## Build on your own computer (optional)
```
cd desktop
npm install
npm start       # run it
npm run dist    # build an installer into desktop/dist
```

## First launch (installers aren't code-signed yet)
- **Windows:** SmartScreen → **More info → Run anyway**
- **Mac:** right-click the app → **Open**, or **System Settings → Privacy & Security → Open Anyway**
