# Koaldify Edits v1.1

A **100% free, ad-free, watermark-free, offline-capable creative studio** built for indie developers on phones (Pixel 9 Pro Chrome, iPhone Safari), Android APK, and desktop. Every crop, grid split, resize, enhance, overlay, GIF89a encode, and video recording runs **locally on your device**.

## What's New in v1.1

- **Simplified 3-Tab Mobile-First UI:**
  - **Studio** (default): Source dropzone, Quick Actions bar (**Crop** with interactive drag/resize box, **2×2 / 3×3 Grid Split** with per-tile PNG download + pure-JS **Download All ZIP**, **1-Tap Resize Presets** for Avatar `512×512` / Trivia BG `9:16` / Play Store `1024×500` / `1:1` / `4:5` / `16:9`, **Auto-Enhance**, and **Koala Krew Stickers**), **1-Tap GIF / Motion-Comic Maker** (`cut`, `crossfade`, `pop/zoom`, `sparkles`), and **Receive Job / Drive Handoff** (`job.json` + images picker, Paste JSON box, 1-Tap AI Handoff bundle, and Save to Done).
  - **AI Tab:** Live browser-to-Gemini HTTPS integration (`generativelanguage.googleapis.com`) using your own Google AI Studio API key stored strictly in `localStorage` on device. Includes Analyze Current Image, Suggest Polish/Crop, Generate Animation `job.json` Recipe (with **1-Tap Apply to Studio**), and Write App/Social Caption.
  - **Advanced Tab:** Custom `W×H`, manual enhancement sliders, Background Fill options, full Overlays & Spot Retouch controls, **Brand Kits** (`My Apps — Koala Krew`, `F.I.T.I.L.D.I.M.`), fine-grained Motion Timeline + audio trim/waveform, Export format/quality, IndexedDB Projects + JSON backup, and **Setup & Drive Guide**.
- **Android PWA Share Target (`share_target`):** Share any image directly from Google Photos or Files by Google to **Koaldify Edits**.
- **Optional Capacitor Android APK Scaffold:** Includes `capacitor.config.json`, `package.json`, `.github/workflows/build-android-apk.yml`, and `README_APK.md` (minimal permissions, secrets only via GitHub Secrets).

## Setup Guides

### 1. Android Chrome PWA (Zero Build Required)
1. Deploy the flat root files (`index.html`, `styles.css`, `app.js`, `manifest.json`, `sw.js`, PNG/SVG icons) to GitHub Pages or Cloudflare Workers.
2. Open your live HTTPS URL (e.g., `https://koaldify.ennisday21dev.com`) in **Chrome** on Pixel 9 Pro.
3. Do one hard refresh after updating to `v1.1`.
4. Tap **⋮ → Install app / Add to Home screen**. You can also tap **Share → Koaldify Edits** on images in Google Photos or Files!

### 2. Android APK Install (Optional)
See **`README_APK.md`** for one-click GitHub Actions builds (`app-debug.apk` or signed `app-release.apk` via GitHub Secrets).

### 3. iPhone Safari
1. Open your live HTTPS URL in **Safari**.
2. Tap **Share** (square with upward arrow) → **Add to Home Screen** → **Add**.

### 4. Windows Chrome Local Folder Workflow
1. Open your live URL in Chrome (or install via the address bar **Install** icon).
2. Drag and drop images, sprite sheets, or `job.json` directly from File Explorer into the Studio dropzone.
3. Save outputs straight to your synced local folder or Google Drive for Desktop folder.

### 5. Google Drive Mailbox (`Koaldify App` → `Inbox` / `Done`)
1. Drop source images and optional `job.json` into **`Koaldify App/Inbox`** in Google Drive.
2. In Koaldify Edits **Studio → Receive Job**, tap **Import Job (`job.json` + images)** — Android's file picker shows **Google Drive → Koaldify App → Inbox** directly.
3. After processing, tap **Save / Export to Done** to download your finished asset, then upload/move it into **`Koaldify App/Done`**.

## Privacy & API Key Safety

- Core studio features run **100% offline with zero API keys** and zero tracking, ads, or watermarks.
- Your optional **Gemini API key** from [Google AI Studio](https://aistudio.google.com) is stored **strictly in `localStorage` on your device** — never hardcoded in source code or sent to any server other than Google's official `generativelanguage.googleapis.com` API when you tap an AI button.
- Note: A Gemini API key uses a **separate quota** from Gemini App subscriptions. Text/vision/recipe actions work on the free tier; API image/video generation requires billing.

## Flat Root Structure (Phone-Upload Safe)

```text
koaldify-edits-v1.1/
├── index.html
├── styles.css
├── app.js
├── manifest.json
├── sw.js
├── README.md
├── README_APK.md
├── capacitor.config.json
├── package.json
├── .github/workflows/build-android-apk.yml
├── icon-192.png
├── icon-512.png
├── icon-maskable-512.png
├── apple-touch-icon.png
├── favicon.svg
├── icon-192.svg
├── icon-512.svg
├── icon-maskable.svg
├── crew-koala.svg
├── crew-raccoon.svg
└── crew-turtle.svg  # Koala Krew assets (Koala, Raccoon & Laura Turtle)
```
