# AUDIO // CORE — Audio-to-Text & Text-to-Audio Studio

A full-stack speech workstation featuring a dark **J.A.R.V.I.S. Command Center** HUD for converting audio to editable text (with formatted Microsoft Word `.docx` export), synthesizing text to downloadable WAV speech, and packaging a standalone **offline Python (Flask + OpenAI Whisper + python-docx)** application you can download, install, and run locally on your own computer.

---

## Table of Contents

1. [Features](#features)
2. [Technologies Used](#technologies-used)
3. [Specifications](#specifications)
4. [Project Structure](#project-structure)
5. [Installation Guide](#installation-guide)
   - [Option A: Run the Web Studio (Node.js + Vite)](#option-a-run-the-web-studio-nodejs--vite)
   - [Option B: Run the Offline Python App (Local PC)](#option-b-run-the-offline-python-app-local-pc)
6. [User Guidelines](#user-guidelines)
7. [API Endpoints Reference](#api-endpoints-reference)
8. [Security & Privacy Safeguards](#security--privacy-safeguards)
9. [Troubleshooting](#troubleshooting)

---

## Features

- **Command Center (Audio-to-Text)**
  - Drag-and-drop or browse audio upload with an interactive orbital reactor core and built-in audio preview player.
  - Live browser microphone recording (`MediaRecorder`) with a real-time audio-reactive waveform visualizer.
  - Model size target (`tiny`, `base`, `small`), language selector (`Auto-Detect`, `English`, `Bengali`, `Hindi`), and optional `[MM:SS]` timestamp formatting.
  - Editable transcript terminal with live word/character counts, one-click **Copy Text**, plain **`.TXT`** export, and formatted Microsoft Word **`.DOCX`** report generation.
  - Real-time workflow progress gauge, pipeline step tracker, audio telemetry panel, and recent files quick loader.
- **Command Center (Text-to-Audio)**
  - Integrated directly below the audio-to-text panels inside the **Command Center**.
  - Convert custom text—or import the current transcript in one click (**Use Transcript**)—into spoken WAV audio.
  - Selectable voice, language locale, and delivery style preset with waveform visualization, inline playback, and **`.WAV`** download.
- **Appearance & Look (Mark LVIII Upgrade)**
  - Live theme palette switcher (**Arc Cyan**, **Reactor Amber**, **Emerald Pulse**, **Quantum Violet**, **Mark Crimson**), background patterns (`Grid`, `Dots`, `Stars`, `Plain`), motion level (`Full`, `Calm`, `Still`), and optional CRT scanlines overlay—persisted in `localStorage`.
- **Memory & Identity Manager**
  - Customize the HUD assistant name and operator name, and store searchable local notes, preferences, facts, and contacts.
- **Undo Stack & Confirmation Gate**
  - Recoverable actions (deleting tasks, events, devices, memories, alerts, or transcripts) push to an in-HUD **UNDO** button (`Ctrl+Z` / `Cmd+Z`).
  - Irreversible clears (clearing all transcript history, resolved alerts, or wiping memories) require explicit confirmation via an elevated confirmation gate dialog.
- **Mark-LVIII-main Native Python Plugins (`Mark-LVIII-main/plugins/`)**
  - All core **AUDIO // CORE** features are converted into native auto-discovered **Mark LVIII** Python plugins:
    - `_audio_core_utils.py` (shared helpers for `faster-whisper`/`openai-whisper`, `.docx` report generation, Gemini TTS + `edge-tts` fallback, safe paths, and local history JSON)
    - `audio_to_text.py` (background audio transcription with live log progress, `.txt` & `.docx` reports, and archive saving)
    - `text_to_audio.py` (text or latest transcript to downloadable `.wav`/`.mp3` audio)
    - `audio_core_history.py` (list, view, re-export `.docx`, undoable delete, and confirmation-gated clear)
    - `audio_core_studio.py` (diagnostics for Whisper/FFmpeg/CUDA/`python-docx`/`edge-tts` + launcher for `python_bundle/app.py`)
- **Python Kit Inspector & ZIP Export**
  - Browse, inspect, copy, or download individual files from both the offline Python bundle (`app.py`, `setup.py`, `templates/index.html`, `requirements.txt`, `README.md`, `.gitignore`) and the converted **Mark-LVIII-main** Python plugins.
  - One-click **PYTHON .ZIP** packages the complete runnable `audio-core/` project and `mark-lviii-plugins/` folder (with automatic client-side fallback if accessed from a static preview).
- **Install Guide Tab**
  - Built-in 3-step local installation guide with OS-specific copyable commands for **Windows**, **macOS**, and **Linux**.
- **History Tab (Local Archive)**
  - Completed transcripts are saved in browser `localStorage` so you can reopen, copy, export to `.docx`, or delete past entries without requiring a database or login.

---

## Technologies Used

### Web Studio (Frontend)
- **React 19** (`react`, `react-dom`) with TypeScript
- **Vite 8** (development middleware, bundling, and `?raw` bundle imports)
- **Tailwind CSS v4** (`@tailwindcss/vite`) with custom chamfered HUD panel styles
- **Lucide React** for UI icons
- **HTML5 Web Audio API & Canvas** for live microphone waveform visualization
- **MediaRecorder API** for in-browser audio recording
- **Google Fonts** (`Orbitron`, `Share Tech Mono`, `Rajdhani`) with local system font fallbacks

### Web Studio (Backend)
- **Node.js 22+** with **Express 4** (`server.ts`, run via `tsx` in development or `node` in production)
- **`@google/genai` SDK** (`v1beta` client via `ai.interactions.create`):
  - **Audio Transcription:** `gemini-3.5-transcribe`
  - **Text-to-Audio Synthesis:** `gemini-3.8-flash-lite-tts`
- **`multer`** (in-memory multipart file uploads with extension & size validation)
- **`docx`** (server-side and client-side fallback `.docx` report generation)
- **`jszip`** (server-side and client-side fallback `.zip` archive packaging)
- **`dotenv`** for server-side environment configuration

### Offline Local Python Package (`python_bundle/`)
- **Python 3.10+**
- **Flask 3.x** & **Werkzeug 3.x** (lightweight local HTTP server & `secure_filename`)
- **OpenAI Whisper** (`openai-whisper`) with **PyTorch** (`torch`) — CPU default, automatic NVIDIA CUDA/GPU detection
- **`python-docx`** for formatted Microsoft Word report generation
- **FFmpeg** (external system dependency required by Whisper for audio decoding)
- **Single-file Vanilla Frontend** (`templates/index.html`) — pure HTML5, CSS3, and Vanilla JavaScript (zero Node.js or build step required)

---

## Specifications

| Specification | Web Studio (Live Preview) | Offline Python App (`python_bundle/`) |
| :--- | :--- | :--- |
| **Supported Audio Inputs** | `.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`, `.mp4`, `.webm` | `.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`, `.mp4`, `.webm` |
| **Max Audio Upload Size** | `25 MB` | `100 MB` |
| **Whisper / Model Profiles** | `tiny`, `base` (default), `small` | `tiny`, `base` (default), `small` |
| **Transcription Languages** | Auto-Detect, English, Bengali, Hindi | Auto-Detect, English, Bengali, Hindi (+ Whisper auto languages) |
| **Timestamp Format** | Optional `[MM:SS]` or clean paragraphs | Optional `[MM:SS]` (or `[HH:MM:SS]`) or clean paragraphs |
| **Transcript Exports** | Clipboard, `.TXT`, formatted `.DOCX` | Clipboard, `.TXT`, formatted `.DOCX` |
| **Text-to-Audio Output** | WAV (24 kHz, mono, 16-bit PCM RIFF) | — *(Web Studio feature)* |
| **TTS Character Limit** | `5,000` characters per generation | — |
| **TTS Voices** | `Kore`, `Zephyr`, `Puck`, `Charon`, `Fenrir` | — |
| **TTS Locales** | `en-US` (English), `bn-BD` (Bengali), `hi-IN` (Hindi) | — |
| **TTS Delivery Styles** | Neutral, Professional Narrator, Warm & Friendly, Calm & Slow, Energetic | — |
| **Compute Target** | Cloud API (server-side proxy) | Local CPU (default) or NVIDIA CUDA FP16 auto-detect |
| **Persistence** | Browser `localStorage` archive (up to 30 entries) | Stateless (`temp/` cleaned automatically after each request) |
| **Default Local Port** | `3000` (configurable via `PORT`) | `5000` (`http://127.0.0.1:5000`) |

---

## Project Structure

```text
.
├── .env.example              # Environment variable template (no real secrets)
├── index.html                # Web Studio HTML entry point & font links
├── metadata.json             # App name, description, permissions & capabilities
├── package.json              # Node.js dependencies and npm scripts
├── README.md                 # Project documentation (this file)
├── NOTE.md                   # Chronological development & modification log
├── server.ts                 # Express backend (API routes + Vite dev/prod static host)
├── tsconfig.json             # TypeScript configuration
├── vite.config.ts            # Vite bundler configuration
├── python_bundle/            # Downloadable offline Python Whisper app
│   ├── .gitignore            # Secret, cache, venv, and temp ignore rules
│   ├── app.py                # Flask + OpenAI Whisper + python-docx backend
│   ├── setup.py              # OS-aware Python version, pip, asset & FFmpeg setup
│   ├── requirements.txt      # Version-bounded Python package requirements
│   ├── README.md             # Quick-start guide bundled inside the .zip
│   └── templates/
│       └── index.html        # Standalone single-file J.A.R.V.I.S. HUD frontend
└── src/
    ├── main.tsx              # React entry point
    ├── index.css             # Tailwind v4 imports & HUD visual tokens/animations
    ├── types.ts              # Shared TypeScript interfaces and types
    ├── App.tsx               # Main Command Center shell & workflow orchestration
    ├── lib/
    │   ├── http.ts           # Safe JSON / binary fetch parsers (HTML fallback guard)
    │   ├── docxClient.ts     # Client-side Word .docx report fallback builder
    │   └── pythonKitBundle.ts# Bundled python_bundle raw reader & ZIP builder
    └── components/
        ├── ArcReactorCore.tsx# Orbital audio upload core component
        ├── WaveformBar.tsx   # Live canvas waveform visualizer
        ├── RadialGauge.tsx   # Circular SVG pipeline progress gauge
        ├── TextToAudioView.tsx# Integrated Text-to-Audio synthesis section
        ├── PythonKitView.tsx # Source file viewer & kit downloader
        ├── InstallGuideView.tsx# 3-step OS-aware local setup guide
        └── HistoryView.tsx   # Local browser transcript archive view
```

---

## Installation Guide

### Option A: Run the Web Studio (Node.js + Vite)

**Prerequisites:** Node.js `22+` and npm.

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env` and set your Gemini API key:
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
   APP_URL="http://localhost:3000"
   ```
   *(In AI Studio Build, `GEMINI_API_KEY` is injected automatically from **Settings > Secrets**.)*
3. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.
4. **Build and run for production:**
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```
5. **Type-check / lint:**
   ```bash
   npm run lint
   ```

---

### Option B: Run the Offline Python App (Local PC)

You can download the ready-to-run package directly from the app via **GET PYTHON .ZIP**, or use the `python_bundle/` folder directly.

**Prerequisites:** Python `3.10+` and `FFmpeg`.

1. **Install FFmpeg:**
   - **Windows (PowerShell):**
     ```powershell
     winget install Gyan.FFmpeg
     ```
   - **macOS (Homebrew):**
     ```bash
     brew install ffmpeg
     ```
   - **Linux (Ubuntu/Debian):**
     ```bash
     sudo apt update && sudo apt install -y ffmpeg
     ```
   Verify installation:
   ```bash
   ffmpeg -version
   ```
2. **Create a virtual environment & run one-time setup:**
   Inside the extracted `audio-core/` folder:
   ```bash
   # Windows:
   python -m venv .venv
   .venv\Scripts\activate
   python setup.py

   # macOS / Linux:
   python3 -m venv .venv
   source .venv/bin/activate
   python setup.py
   ```
3. **Run the application:**
   ```bash
   python app.py
   ```
   Open your browser to **`http://127.0.0.1:5000`**.

> **Note:** On the first transcription, Whisper automatically downloads the selected model weights (`tiny`, `base`, or `small`) once and caches them locally for offline reuse. If an NVIDIA CUDA GPU is available, PyTorch enables GPU acceleration automatically.

---

## User Guidelines

### 1. Converting Audio to Text
1. Open the **COMMAND CENTER** tab.
2. Upload an audio file by dragging and dropping it onto the **Whisper Audio Core** orb (or click to browse). Alternatively, click **RECORD MIC** or **SPEAK TO TRANSCRIBE** in the bottom bar to capture audio directly from your microphone.
3. Choose a **Model Size** (`tiny` for speed, `base` for balanced quality, `small` for higher accuracy), **Language**, and whether to **Include Timestamps** (`[MM:SS]`).
4. Click **INITIALIZE TRANSCRIPTION**. Progress is reflected in the orbital ring and the **System Overview** gauge.
5. Review or edit the transcript in the **Transcript Terminal**, then export using **COPY TEXT**, **`.TXT`**, or **DOWNLOAD .DOCX**.

### 2. Converting Text to Audio
1. Scroll to the **Text To Audio Synthesizer** section inside the **COMMAND CENTER**.
2. Type or paste up to `5,000` characters, or click **USE TRANSCRIPT** to load the current transcript automatically.
3. Choose a **Voice**, **Language**, and optional **Delivery Style**.
4. Click **GENERATE AUDIO**. Once ready, listen using the built-in audio player and click **DOWNLOAD .WAV** to save the file locally.

### 3. Downloading & Running the Offline Python Tool
1. Click **GET PYTHON .ZIP** in the top bar (or open the **PYTHON KIT** tab to inspect or download individual source files).
2. Follow the **INSTALL GUIDE** tab commands for your operating system (Windows, macOS, or Linux).

### 4. Managing Saved Transcripts
- Completed Web Studio transcriptions are saved automatically in your browser under the **HISTORY** tab (and the 3 most recent entries appear under **Recent Files** in the Command Center).
- From **HISTORY**, you can reopen any entry in the editor, copy text, download a `.docx` report, delete individual entries, or clear the archive.

---

## API Endpoints Reference

All API routes are served by `server.ts` with `Cache-Control: no-store`. Unmatched `/api/*` paths and middleware errors return structured JSON instead of HTML.

| Method | Endpoint | Description | Response Type |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Checks server status, API key presence, upload limits, and allowed extensions | `application/json` |
| `POST` | `/api/transcribe` | Multipart upload (`audio`, `model_size`, `language`, `include_timestamps`) | `application/json` |
| `POST` | `/api/text-to-audio` | JSON body (`text`, `voice`, `language`, `style`) synthesized to WAV | `audio/wav` |
| `POST` | `/api/export-docx` | JSON body (`transcript`, `filename`, `detected_language`, `model_size`, `include_timestamps`) | `.docx` attachment |
| `GET` | `/api/python-kit/files` | Returns metadata and source content of allowlisted `python_bundle/` files | `application/json` |
| `GET` | `/api/download-python-kit` | Packages `python_bundle/` into `audio-core-python-kit.zip` | `application/zip` |

In the standalone Python app (`python_bundle/app.py`), the equivalent routes are `GET /`, `GET /api/health`, `POST /transcribe`, and `POST /export-docx`.

---

## Security & Privacy Safeguards

- **Server-side API keys:** `GEMINI_API_KEY` stays strictly on the server and is never exposed to the browser or bundled into client code.
- **Input & upload validation:** Audio uploads are restricted by extension allowlist and size cap (`25 MB` Web Studio, `100 MB` Python app); model, language, voice, and style inputs are validated against allowlists.
- **Path confinement & safe filenames:** Python uploads and exports use `werkzeug.utils.secure_filename`, UUID prefixes, and strict `TEMP_DIR` containment checks; the Express bundle routes only serve a fixed allowlist of files confined to `python_bundle/`.
- **Automatic temp cleanup:** The Python app deletes uploaded audio immediately in a `finally:` block, removes generated `.docx` files via `@after_this_request`, and purges stale files older than 1 hour.
- **Safe rendering:** User filenames and transcripts are rendered with standard React/DOM text bindings without raw HTML injection.
- **Stateless AI calls:** Server-side Gemini requests pass `store: false`.

---

## Troubleshooting

- **`No Backend` or HTML page returned instead of JSON (HTTP 200):** Ensure you are viewing the live **Development App** URL (or running `npm run dev` / `NODE_ENV=production npm start`). Static-only hosts serve `index.html` for `/api/*` requests. The **Python Kit** viewer, **ZIP download**, and **`.DOCX` export** remain available via built-in browser fallbacks.
- **`FFmpeg was not found` (Python app):** Install FFmpeg using the command for your OS, reopen your terminal so `PATH` refreshes, and confirm `ffmpeg -version` works before restarting `python app.py`.
- **Microphone button reports permission denied:** Allow microphone access in your browser site settings and ensure an active input device is connected.
- **First transcription is slow (Python app):** The initial run downloads the selected Whisper model weights (`tiny`, `base`, or `small`). Subsequent runs load from the local cache and stay in memory while `app.py` is running.
- **Browser auto-translate glitches:** `index.html` sets `translate="no"` and `<meta name="google" content="notranslate" />` to keep React DOM reconciliation stable when extensions are active.
