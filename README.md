# Koaldify Edits v1.0.1

A **100% free, ad-free, watermark-free, offline-capable PWA creative studio** designed for indie developers on phones (Pixel 9 Pro Chrome, iPhone Safari) and desktop. Every image resize, filter, overlay, retouch stroke, GIF encode, and video recording runs **locally in your browser** with zero servers, zero uploads, and zero AI quotas.

## Features

- **Frame & Ratio Studio:** Exact aspect-ratio presets (`9:16`, `4:5`, `1:1`, `16:9`, `Play Store Feature 1024×500`, `App Icon 512×512`, plus custom `W×H`), zero-crop **Fit** mode (auto edge-sampled color, custom solid color + eyedropper, two-color gradient, or blurred photo fill), **Fill/Zoom** pan & scale, real pixel enhancements (Brightness, Contrast, Saturation, 3×3 unsharp Sharpness, Warmth, Vignette), and full-res `PNG` / `JPEG` / `WebP` export.
- **Overlays & Retouch:** Draggable/touch-friendly, resizable, rotatable text layers, comic speech bubbles (round, jagged burst, rounded box with movable tail left/center/right/none), rounded pill promo banners, PNG/sticker cutouts, plus non-destructive **Spot Retouch / Paint-Over** brush with eyedropper, hardness/size sliders, Undo/Redo stack, and layer manager.
- **Splash & Motion Timeline (GIF / Video):** Multi-scene image sequencer with reorder/duplicate/remove, exact per-scene hold duration (`0.5s`–`20s`, `1×`/`2×`/`3×` quick multipliers), motion presets (`None`, `Slow Zoom In`, `Slow Zoom Out`, `Pan Up`, `Pan Down`), crossfade transitions (`0s`–`1.5s`), optional local audio track with live waveform preview + start/end/fade-out sliders, Canvas `MediaRecorder` video export (`WebM` or `MP4` depending on browser), and a **built-in pure-JavaScript offline animated GIF encoder** (median-cut quantization + LZW + looping GIF89a).
- **Kits, Projects & Settings:** Local project library (`IndexedDB` with `localStorage` fallback), portable JSON project backup export/import, reusable **Brand Kits** (pre-seeded with `F.I.T.I.L.D.I.M.`), local-only **BYOK Multi-Provider AI Router** settings slot (Gemini, OpenAI, Replicate, fal.ai, Custom endpoint), and a gentle dismissible Support the Dev card after 3 completed exports.

## Free Hosting on GitHub Pages

1. Create a new public repository on GitHub (for example `koaldify-edits`).
2. Upload all files from this folder (`index.html`, `styles.css`, `app.js`, `manifest.json`, `sw.js`, and `README.md`) to the root of the `main` branch.
3. In your repository, go to **Settings → Pages**.
4. Under **Build and deployment**, select **Deploy from a branch**, choose branch **`main`** and folder **`/ (root)`**, then click **Save**.
5. After about 1 minute, your live HTTPS studio will be ready at `https://<your-username>.github.io/koaldify-edits/`.

## Install as a Mobile App ("Add to Home Screen")

### Android (Pixel 9 Pro / Chrome)
1. Open your GitHub Pages URL in **Chrome**.
2. Tap the **⋮** menu in the top-right corner.
3. Tap **Add to Home screen** → **Install** (or **Create shortcut**).
4. Launch **Koaldify Edits** from your home screen — it opens full-screen and works offline after the first load.

### iPhone (Safari)
1. Open your GitHub Pages URL in **Safari**.
2. Tap the **Share** button (square with upward arrow).
3. Scroll down and tap **Add to Home Screen** → **Add**.
4. Launch from your home screen for standalone studio editing.

## Browser Compatibility Notes

- **Animated GIF export** uses a pure-JavaScript encoder and produces a standard looping `.gif` on both Chrome and Safari without external CDNs.
- **Video export** uses `canvas.captureStream()` + `MediaRecorder`:
  - **Chrome (Android & Desktop)** typically exports `video/webm` (with VP9/VP8 codecs) and supports synced Web Audio tracks.
  - **Safari (iOS & macOS)** typically exports `video/mp4` when supported by the iOS version; otherwise the studio alerts you to the exact supported MIME format.
- **Offline Storage:** Projects are stored locally in `IndexedDB` (with automatic `localStorage` fallback). Exporting a portable `.json` backup regularly is recommended before clearing browser site data.

## Repository Structure

```text
koaldify-edits-v1.0.1/
├── index.html
├── styles.css
├── app.js
├── manifest.json
├── sw.js
├── README.md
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

> **Koala Krew** is the official umbrella name for the recurring comic mascot crew: the **Koala** lead mascot, **Raccoon** sidekick, and **Laura Turtle** sidekick.

## License

Free for personal and indie-developer creative workflows. No ads, no watermarks, no tracking.
