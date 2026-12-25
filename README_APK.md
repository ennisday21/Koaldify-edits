# Building Koaldify Edits v1.1 as an Android APK

This repository includes an optional **Capacitor Android APK** scaffold (`capacitor.config.json`, `package.json`, and `.github/workflows/build-android-apk.yml`) that stays completely out of the way of Cloudflare Worker / GitHub Pages static hosting.

## Permissions & Privacy

- Uses Android's **standard file/photo picker** only.
- Explicitly strips broad storage (`MANAGE_EXTERNAL_STORAGE`, `READ/WRITE_EXTERNAL_STORAGE`), microphone (`RECORD_AUDIO`), contacts, and location permissions in CI.
- **No keystore files or passwords** are ever committed to this repository.

## Debug APK vs. Signed Release APK

| Build Type | When to Use | Signing |
| :--- | :--- | :--- |
| **Debug APK** (`app-debug.apk`) | Quick personal sideloading on your Pixel 9 Pro right away. | Signed automatically with a temporary Android debug key inside GitHub Actions. |
| **Signed Release APK** (`app-release.apk`) | Updating cleanly over previous installs or sharing with testers / publishing later. | Signed with your own private keystore stored strictly in **GitHub Secrets**. |

## 1. Download a Debug APK (Zero Setup)

1. Push/upload these files to `ennisday21/Koaldify-edits` on GitHub.
2. Open the **Actions** tab in your repo → select **Build Android APK** → click **Run workflow**.
3. Wait ~3–4 minutes for the green checkmark.
4. Open the completed run → download **`koaldify-edits-v1.1-debug-apk`** → unzip `app-debug.apk` on your Pixel 9 Pro and tap to install.

## 2. Optional: Signed Release APK via GitHub Secrets

Generate a release keystore **locally** (never upload the `.keystore` file to GitHub):

```bash
keytool -genkey -v -keystore koaldify-release.keystore -alias koaldify -keyalg RSA -keysize 2048 -validity 10000
base64 -w 0 koaldify-release.keystore > keystore.b64
```

Then in GitHub go to **Settings → Secrets and variables → Actions → New repository secret** and add:

- `KEYSTORE_BASE64` — contents of `keystore.b64`
- `KEYSTORE_PASSWORD` — your keystore password
- `KEY_ALIAS` — `koaldify`
- `KEY_PASSWORD` — your key password

On the next workflow run, GitHub Actions automatically builds and uploads **`koaldify-edits-v1.1-release-apk`**, then deletes the temporary keystore file from the runner immediately after signing.
