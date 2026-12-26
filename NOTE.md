# NOTE — Project Development & Modification Log

This file records the complete development history, architectural decisions, bug fixes, and updates for **AUDIO // CORE**. Append new entries chronologically whenever changes are made.

---

## Current Project Snapshot

- **Project Name:** AUDIO // CORE — Audio-to-Text & Text-to-Audio Studio
- **Web Stack:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Express 4, `@google/genai` (`v1beta`), `multer`, `docx`, `jszip`
- **Offline Python Stack:** Python 3.10+, Flask 3.x, Werkzeug 3.x, OpenAI Whisper (`openai-whisper`), PyTorch (`torch`), `python-docx`, FFmpeg
- **Status:** Active — Web Studio & downloadable Python kit verified

---

## Development & Update Log

### 2026-12-26 — Documentation Added (`README.md` & `NOTE.md`)
- **Type:** Documentation
- **Details:**
  - Added root `README.md` covering features, technologies used, technical specifications, folder structure, installation steps for both the Web Studio and offline Python app, user guidelines, API reference, security safeguards, and troubleshooting.
  - Added root `NOTE.md` (this file) to track full development history and future updates from time to time.
- **Files Added:** `README.md`, `NOTE.md`

---

### 2026-12-26 — Moved Text-to-Audio Inside Command Center
- **Type:** UI / Layout Refactor
- **Details:**
  - Removed the standalone `TEXT TO AUDIO` tab from the top navigation bar and removed `"tts"` from `TabId` in `src/types.ts`.
  - Embedded `TextToAudioView` directly below the 3-column Audio-to-Text workspace inside the **Command Center** (`activeTab === "command"`), keeping all core workflows together in one unified view.
- **Files Modified:** `src/types.ts`, `src/App.tsx`

---

### 2026-12-26 — API Caching & Backend Connection Diagnostics
- **Type:** Reliability / Diagnostics Fix
- **Issue Reported:** `The server returned an HTML page instead of JSON (HTTP 200).`
- **Root Cause Verified:** All live Express endpoints (`127.0.0.1:3000` and nginx proxy `127.0.0.1:8080`, including 2 MB multipart uploads and WAV synthesis) were confirmed working properly. An `HTTP 200` HTML response occurs when the browser hits a static/shared preview URL without the Express backend or a cached fallback page.
- **Changes Made:**
  - Added `Cache-Control: no-store` middleware on all `/api/*` routes in `server.ts`.
  - Added `cache: "no-store"` on `/api/health`, `/api/transcribe`, and `/api/text-to-audio` fetch requests.
  - Updated `src/lib/http.ts` to report the exact failing endpoint pathname and detect when the app HTML shell itself is returned.
  - Added live `apiMode` state (`checking` / `live` / `static`) to display **Active**, **No Key**, or **No Backend** directly in **System Overview**.
- **Files Modified:** `server.ts`, `src/lib/http.ts`, `src/App.tsx`, `src/components/TextToAudioView.tsx`

---

### 2026-12-26 — Added Text-to-Audio Synthesis Facility
- **Type:** New Feature
- **Details:**
  - Added server-side `POST /api/text-to-audio` route in `server.ts` using `gemini-3.8-flash-lite-tts` (via existing `audioAi` client on `apiVersion: "v1beta"`, `response_format: { type: "audio" }`, `store: false`).
  - Added allowlist validation for voices (`Kore`, `Zephyr`, `Puck`, `Charon`, `Fenrir`), languages (`en-US`, `bn-BD`, `hi-IN`), optional delivery style metadata (`speech_metadata`, max 120 chars), and text length cap (`5,000` chars).
  - Streams complete 24 kHz mono WAV audio (`audio/wav`) with `RIFF` header back to the browser.
  - Created `src/components/TextToAudioView.tsx` matching the J.A.R.V.I.S. Command Center HUD aesthetic with one-click **Use Transcript**, script telemetry, voice/language/style selectors, waveform visualizer, inline audio player, and **Download .WAV**.
- **Verification:** End-to-end smoke test returned `HTTP 200 audio/wav` (`RIFF` header, `83,120` bytes) and `HTTP 400` JSON on empty input.
- **Files Added/Modified:** `src/components/TextToAudioView.tsx`, `server.ts`, `src/types.ts`, `src/App.tsx`

---

### 2026-12-26 — Fixed React `NotFoundError: insertBefore` Crash
- **Type:** Bug Fix / Stability
- **Error Reported:** `NotFoundError: Failed to execute 'insertBefore' on 'Node': The node before which the new node is to be inserted is not a child of this node.`
- **Root Cause:** Dynamic bare text nodes placed next to conditional icons/spinners (and browser auto-translate extensions wrapping bare text nodes in `<font>`) caused React reconciliation mismatches during `commitPlacement`.
- **Changes Made:**
  - Added `translate="no"` on `<html>` and `<meta name="google" content="notranslate" />` in `index.html`.
  - Wrapped dynamic labels, clock segments, and conditional icons/spinners inside dedicated keyed `<span>` containers across `src/App.tsx`, `ArcReactorCore.tsx`, `PythonKitView.tsx`, `InstallGuideView.tsx`, and `HistoryView.tsx`.
  - Added unique `key` props to each tab view container in `src/App.tsx`.
- **Files Modified:** `index.html`, `src/App.tsx`, `src/components/ArcReactorCore.tsx`, `src/components/PythonKitView.tsx`, `src/components/InstallGuideView.tsx`, `src/components/HistoryView.tsx`

---

### 2026-12-26 — Safe JSON Parsing & Resilient Static Fallbacks
- **Type:** Bug Fix / Resilience
- **Error Reported:** `Unexpected token '<', "<!doctype "... is not valid JSON`
- **Root Cause:** Unmatched `/api/*` routes or Express middleware errors fell through to the Vite/SPA HTML fallback, causing raw `res.json()` calls to fail with a syntax error.
- **Changes Made:**
  - Added explicit `/api` JSON 404 catch-all and Express JSON error-handling middleware in `server.ts` before Vite/static middleware.
  - Added `src/lib/http.ts` (`readJsonResponse`, `isBinaryResponse`) to safely detect HTML responses before parsing JSON or treating responses as binary downloads.
  - Added `src/lib/pythonKitBundle.ts` using Vite `?raw` imports of real `python_bundle/` files so inspecting source code and downloading `audio-core-python-kit.zip` still work on static previews.
  - Added `src/lib/docxClient.ts` to generate identical formatted Word `.docx` reports client-side if the backend route is unavailable.
  - Hardened JSON parsing inside `python_bundle/templates/index.html` for the local Flask app.
- **Verification:** Verified `GET /api/does-not-exist` returns JSON `404` and malformed JSON `POST /api/export-docx` returns JSON `400`.
- **Files Added/Modified:** `src/lib/http.ts`, `src/lib/pythonKitBundle.ts`, `src/lib/docxClient.ts`, `server.ts`, `src/App.tsx`, `src/components/PythonKitView.tsx`, `python_bundle/templates/index.html`

---

### 2026-12-26 — Initial Project Build (`AUDIO // CORE`)
- **Type:** Initial Release
- **Architecture & Key Decisions:**
  - Designed a dark J.A.R.V.I.S. Command Center HUD (`#040914`, glowing `#00f0ff` chamfered glass panels, `Orbitron`, `Share Tech Mono`, `Rajdhani`) modeled closely on the attached reference layout.
  - Built **both** a live full-stack web preview (Node/Express + React + Vite + Gemini audio transcription) and the complete downloadable offline Python tool requested in `code_89e78f98.md`.
- **Core Components Built:**
  - `python_bundle/app.py`: Stateless Flask backend with `openai-whisper` (CPU default, automatic CUDA detection), model weight caching, `ffmpeg` check, `secure_filename`, UUID prefixes, `temp/` path confinement & cleanup, and styled `python-docx` export.
  - `python_bundle/templates/index.html`: Zero-dependency single-file HTML5/CSS3/Vanilla JS HUD frontend with drag-and-drop upload, model/language/timestamp controls, waveform canvas, editable transcript terminal, copy, `.txt`, and `.docx` export.
  - `python_bundle/requirements.txt` & `python_bundle/README.md`: Pinned Python requirements and 3-step setup guide.
  - `server.ts`: Express server hosting Vite middleware in dev and `dist/` in production, exposing `/api/health`, `/api/transcribe`, `/api/export-docx`, `/api/python-kit/files`, and `/api/download-python-kit`.
  - Frontend HUD components: `ArcReactorCore.tsx`, `WaveformBar.tsx`, `RadialGauge.tsx`, `PythonKitView.tsx`, `InstallGuideView.tsx`, and `HistoryView.tsx` (`localStorage` archive).
- **Packages Installed:** `multer`, `@types/multer`, `docx`, `jszip`
- **Verification:** `npm run build` and `npm run lint` (`tsc --noEmit`) passed, `python3 -m py_compile python_bundle/app.py` passed, and `/api/health`, `/api/download-python-kit`, `/api/export-docx`, and `/api/transcribe` all returned expected `200` responses.

---

## Template for Future Entries

```markdown
### YYYY-MM-DD — Short Update Title
- **Type:** Feature | Bug Fix | Refactor | Security | Documentation
- **Details:**
  - Describe what changed and why.
- **Verification:** Tests, builds, or manual checks performed.
- **Files Added/Modified:** List affected files.
```
