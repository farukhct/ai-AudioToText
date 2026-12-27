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

### 2026-12-27 — Added Google Calendar & Google Tasks Integration
- **Type:** Feature | Integration | Workspace APIs
- **Details:**
  - Integrated real client-side **Google Calendar** (`calendar.events`) and **Google Tasks** (`tasks`) using Firebase Authentication (`firebase-applet-config.json`) with in-memory-only access token caching cleared on sign-out and automatic `401` re-authentication prompts.
  - Added official-style **Sign in with Google** connect gates (`src/components/GoogleSignInButton.tsx`) inside both the Calendar and Task Manager modals—no fake or seeded Workspace data is ever displayed.
  - Added **`GoogleCalendarPanel`** (search, range filters, create/edit/delete events, external links, loading skeletons, real empty states) and **`GoogleTasksPanel`** (task list switcher and creator, status filters, create/complete/edit/delete tasks with due dates and notes, loading skeletons, real empty states), keeping offline `Local` tabs available alongside.
  - Enforced the elevated in-app **Confirmation Gate** (`z-[60]`) before every update, completion toggle, or deletion in Google Calendar and Google Tasks.
  - Wired live synced Google Calendar events into `03 Upcoming Schedule`, active Google Tasks into `05 Active Tasks`, and added a quick **GOOGLE** status button in the top HUD header.
- **Files Added/Modified:** `package.json`, `src/lib/googleAuth.ts`, `src/lib/googleWorkspace.ts`, `src/components/GoogleSignInButton.tsx`, `src/components/GoogleCalendarPanel.tsx`, `src/components/GoogleTasksPanel.tsx`, `src/components/CommandModals.tsx`, `src/App.tsx`, `NOTE.md`

---

### 2026-12-27 — Added Interactive Voice Command Module
- **Type:** Feature | UX | Command Center
- **Details:**
  - Added a dedicated **Voice Command Module** (`src/lib/voiceCommands.ts`, `src/components/VoiceCommandModule.tsx`) accessible from the new circular `VOICE` button on the bottom **MarkDock**, the `Module` link in `09 Quick Actions`, and the `CTRL` modal.
  - Upgraded browser speech recognition to stream live interim transcripts (`interimResults: true`), support multi-language selection (`en-US`, `en-GB`, `bn-BD`, `hi-IN`), and show real-time heard phrases under the center waveform bar.
  - Added a typed command bar fallback (works even when browser SpeechRecognition is unavailable), grouped one-click built-in command presets (`Navigate`, `Actions`, `Smart Create`, `System`), smart parameterized intents (`add task ...`, `add event HH:MM ...`, `remember ...`, `weather ...`, `theme <preset>`, `say ...`), user-defined custom voice rules, and a persisted command history log (up to 40 entries with Undo support on clear).
- **Files Added/Modified:** `src/types.ts`, `src/lib/voiceCommands.ts`, `src/components/VoiceCommandModule.tsx`, `src/components/CommandModals.tsx`, `src/components/MarkDock.tsx`, `src/App.tsx`, `NOTE.md`

---

### 2026-12-27 — Rebuilt Command Center HUD in the `Mark-LVIII-main` Architecture
- **Type:** UI / Architecture Redesign
- **Details:**
  - Redesigned the live **AUDIO // CORE** Command Center to mirror **Mark LVIII**'s visual language and interactive architecture from `Mark-LVIII-main/gui/`:
    - Deep void `#00060a` palette, `#010d14` panel glass, `#0d3347`/`#1a5c7a` borders, semantic green listening / amber speaking / red halted core states, and optional CRT scanlines.
    - New **Arc Core** centerpiece with compass bearing ticks, rotating segmented rings, radar sweep, embedded `SYS` / `MEM` / `DSK` telemetry arcs, live decoding `%`, and subtle cursor parallax — alongside selectable **Reactor** globe and **Compact** centerpiece modes in **Look**.
    - Subtle background guide circles and animated dashed signal connector lines converging on the Arc Core (toggleable via **Guides** in **Look**).
    - Numbered **`01`–`12` HUD Modules** (`HudModule`) with outer tick rulers and lit top rules, plus a **Classic** boxed panel toggle in **Look**.
    - **`SYSTEMS` ring gauges** (`CPU`, `MEM`, `DISK`, `HLTH`) with automatic amber warning at `>= 85%` load.
    - New circular bottom **MarkDock** (`SETUP`, `CTRL`, `LOOK`, `PLUGINS`, `MEMORY`, `SCREEN`, plus central `TALK TO CORE`, live `Version`, `Weather`, `Network`, `Auto`, `Speak`, `Free Hand`, `Apps`).
    - Added corner-bracketed Mark LVIII dock pop-up modals for **Plugins** (showing the 4 real active plugins inside `Mark-LVIII-main/plugins/`), **Setup**, **Controls**, and **Screen**.
- **Files Added/Modified:** `src/components/MarkDock.tsx`, `src/components/ArcReactorCore.tsx`, `src/components/CommandModals.tsx`, `src/types.ts`, `src/lib/commandData.ts`, `src/index.css`, `src/App.tsx`, `NOTE.md`

---

### 2026-12-26 — Converted AUDIO // CORE into Native `Mark-LVIII-main` Python Plugins
- **Type:** Feature | Python Port | Integration
- **Details:**
  - Now that the complete `Mark-LVIII-main/` repository is present in the workspace, converted all core **AUDIO // CORE** capabilities into native auto-discovered **Mark LVIII** Python plugins adhering strictly to `Mark-LVIII-main/AGENTS.md` and `core/plugin_loader.py` (background worker threads, zero Qt widget calls, `player.write_log` / `player.show_content`, `memory.config_manager` key lookup, `core.paths`, `core.user_dirs`, `core.undo`, and `core.confirm`).
  - Created 5 Python modules inside `Mark-LVIII-main/plugins/`: `_audio_core_utils.py`, `audio_to_text.py`, `text_to_audio.py`, `audio_core_history.py`, and `audio_core_studio.py`.
  - Exposed all 5 converted plugins inside the Web Studio's **PYTHON KIT** inspector and **PYTHON .ZIP** downloader (both Express `server.ts` with path-confinement allowlist and client-side `src/lib/pythonKitBundle.ts` fallback).
  - Kept the live web studio preview server (`server.ts` + React HUD on port `3000`) intact because the AI Studio browser iframe hosts a Node/web runtime rather than a native desktop PyQt6 window.
- **Files Added/Modified:** `Mark-LVIII-main/plugins/_audio_core_utils.py`, `Mark-LVIII-main/plugins/audio_to_text.py`, `Mark-LVIII-main/plugins/text_to_audio.py`, `Mark-LVIII-main/plugins/audio_core_history.py`, `Mark-LVIII-main/plugins/audio_core_studio.py`, `server.ts`, `src/lib/pythonKitBundle.ts`, `README.md`, `NOTE.md`

---

### 2026-12-26 — Mark LVIII-Inspired Upgrades Applied
- **Type:** Feature | Security | Hardening
- **Details:**
  - Adapted transferable improvements from the uploaded Mark LVIII files (`setup.py`, `.gitignore`, `AGENTS.md`, `requirements.txt`, `main.py`, `ui.py`, `readme.md`) into the web Command Center and offline Python bundle.
  - Hardened root `/.gitignore` and added `/python_bundle/.gitignore` covering secrets, OAuth tokens, local memory DBs, Python caches, virtualenvs, and runtime output (every comment strictly on its own line).
  - Added `/python_bundle/setup.py` with UTF-8 stdio reconfiguration (`errors="replace"`), Python version validation, asset presence checks, pip install execution, and OS-specific FFmpeg guidance.
  - Added UTF-8 stdio reconfiguration and Python version reporting in `/python_bundle/app.py`.
  - Registered `setup.py` and `.gitignore` inside `server.ts` (`BUNDLE_FILES`) and `src/lib/pythonKitBundle.ts`, and added `version` to `/api/health`.
  - Added live **Appearance & Look** modal (`Arc Cyan`, `Reactor Amber`, `Emerald Pulse`, `Quantum Violet`, `Mark Crimson`; `Grid`/`Dots`/`Stars`/`Plain` backgrounds; `Full`/`Calm`/`Still` motion; optional scanlines) using semantic CSS variable overrides so alert colors stay accurate.
  - Added **Memory & Identity** modal (customizable assistant/operator name + searchable local notes/preferences/facts/contacts stored in `localStorage`).
  - Added **Undo Stack** (`UNDO` header button + `Ctrl+Z` / `Cmd+Z`) for reversible deletions and alert dismissals, plus an elevated **Confirmation Gate** (`z-[60]` alert dialog) for destructive clear/wipe operations.
  - Added voice commands for `"theme"`/`"look"`, `"memory"`/`"remember"`, and `"undo"`.
- **Scope Note:** The uploaded desktop PyQt6 sub-packages (`gui/`, `core/`, `actions/`, `plugins/`, `providers/`, `memory/`, `dashboard/`, `models/`, `locales/`, `agents/`) were not attached, so the React/Vite/Express web app was upgraded with the transferable features rather than replaced by `main.py`/`ui.py`.
- **Files Added/Modified:** `.gitignore`, `python_bundle/.gitignore`, `python_bundle/setup.py`, `python_bundle/app.py`, `python_bundle/requirements.txt`, `python_bundle/README.md`, `server.ts`, `src/lib/pythonKitBundle.ts`, `src/types.ts`, `src/lib/commandData.ts`, `src/index.css`, `src/components/CommandModals.tsx`, `src/App.tsx`, `README.md`, `NOTE.md`

---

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
