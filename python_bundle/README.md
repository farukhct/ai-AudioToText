# AUDIO // CORE — Local Offline Audio-to-Text Converter

A lightweight, stateless Python tool built with **Flask**, **OpenAI Whisper** (CPU default, automatic CUDA/GPU detection), and **python-docx**. Runs completely offline on your computer with a J.A.R.V.I.S. Command Center HUD interface.

## Folder Structure

```text
audio-core/
├── .gitignore
├── app.py
├── setup.py
├── requirements.txt
├── templates/
│   └── index.html
└── temp/          (created automatically & cleaned up after each request)
```

## 3-Step Local Setup

### 1. Install FFmpeg
FFmpeg is required by Whisper to decode `.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`, and `.mp4` files.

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

Verify it works:
```bash
ffmpeg -version
```

### 2. Run One-Time Setup (Python 3.10+)
Inside the project folder (a virtual environment is recommended):

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
source .venv/bin/activate

python setup.py
```

`setup.py` validates your Python version, installs `requirements.txt`, checks bundle files, and verifies FFmpeg is available on `PATH`.

### 3. Launch the App
```bash
python app.py
```

Open your browser to: **http://127.0.0.1:5000**

## Notes
- **First Run:** Whisper automatically downloads the selected model weights (`tiny`, `base`, or `small`) once and caches them locally.
- **GPU Acceleration:** If PyTorch detects an NVIDIA CUDA GPU, Whisper automatically switches from CPU to CUDA for faster transcription.
- **Privacy:** All audio processing happens locally on your machine. Temporary uploads and `.docx` files are deleted automatically from `temp/`.
- **Supported Languages:** Auto-Detect, English, Bengali, and Hindi (Whisper handles many more languages automatically when set to `Auto-Detect`).

