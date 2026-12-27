"""
AUDIO // CORE — one-time OS-aware setup for the offline Whisper bundle.

Adapted from Mark LVIII's setup script:
  * configures UTF-8 console output so Windows code pages never crash;
  * checks the Python version up front before invoking pip;
  * verifies required bundle files are present and non-empty;
  * checks whether FFmpeg is installed on PATH and gives OS-specific guidance;
  * installs requirements.txt for the active Python interpreter.
"""
from __future__ import annotations

import platform
import shutil
import subprocess
import sys
from pathlib import Path

OS = platform.system()  # "Windows" | "Darwin" | "Linux"
HERE = Path(__file__).resolve().parent

MIN_PY = (3, 10)
MAX_PY = (3, 14)


def _configure_stdio() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")


def _run(label: str, args: list[str]) -> None:
    print(f"\n> {label}")
    subprocess.run(args, check=True)


def _check_python() -> None:
    v = sys.version_info[:2]
    if v < MIN_PY:
        print(
            f"\n[ERROR] Python {v[0]}.{v[1]} detected — AUDIO // CORE needs at "
            f"least Python {MIN_PY[0]}.{MIN_PY[1]}."
        )
        print("Install a supported version and re-run setup with it, e.g.:")
        print(f"  py -{MIN_PY[0]}.{MIN_PY[1]} setup.py        (Windows)")
        print(f"  python{MIN_PY[0]}.{MIN_PY[1]} setup.py      (macOS / Linux)")
        sys.exit(1)
    if v > MAX_PY:
        print(
            f"\n[WARN] Python {v[0]}.{v[1]} is newer than tested range "
            f"{MIN_PY[0]}.{MIN_PY[1]}–{MAX_PY[0]}.{MAX_PY[1]}. "
            "If PyTorch wheels fail to install, switch to Python 3.12."
        )


def _check_assets() -> None:
    required = [
        HERE / "app.py",
        HERE / "requirements.txt",
        HERE / "templates" / "index.html",
    ]
    missing = [str(p.relative_to(HERE)) for p in required if not p.exists() or p.stat().st_size == 0]
    if missing:
        print("\n[WARN] Missing or empty bundle file(s):")
        for rel in missing:
            print(f"  - {rel}")
        print("Re-download the AUDIO // CORE Python kit archive before launching app.py.")


def _check_ffmpeg() -> None:
    if shutil.which("ffmpeg"):
        print("\n[OK] FFmpeg detected on PATH.")
        return

    print("\n[WARN] FFmpeg was not found on your system PATH.")
    print("Whisper needs FFmpeg to decode .mp3, .wav, .m4a, .ogg, .flac, and .mp4 files.")
    if OS == "Windows":
        print("  Install: winget install Gyan.FFmpeg")
    elif OS == "Darwin":
        print("  Install: brew install ffmpeg")
    else:
        print("  Install: sudo apt update && sudo apt install -y ffmpeg")


def main() -> None:
    _configure_stdio()
    print(
        f"AUDIO // CORE setup — OS: {OS or 'unknown'}, "
        f"Python {sys.version_info[0]}.{sys.version_info[1]}"
    )
    _check_python()
    _check_assets()

    req_file = HERE / "requirements.txt"
    if not req_file.exists():
        print("\n[ERROR] requirements.txt not found beside setup.py.")
        sys.exit(1)

    _run(
        "Installing Python dependencies...",
        [sys.executable, "-m", "pip", "install", "-r", str(req_file)],
    )

    _check_ffmpeg()

    (HERE / "temp").mkdir(parents=True, exist_ok=True)

    print("\n[OK] Setup complete!")
    print("  1) Start the local server:  python app.py")
    print("  2) Open in your browser:    http://127.0.0.1:5000")
    print("  3) First transcription downloads the selected Whisper model once.")


if __name__ == "__main__":
    main()
