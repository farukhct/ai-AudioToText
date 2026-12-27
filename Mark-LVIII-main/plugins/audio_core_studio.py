"""
AUDIO // CORE — Diagnostics & Standalone Studio launcher plugin for Mark LVIII.

Auto-discovered by core/plugin_loader.py.
Checks installed speech/document engines (faster-whisper, openai-whisper,
python-docx, edge-tts, ffmpeg, CUDA) and can launch the optional Flask web HUD
included in the workspace's python_bundle/ directory without blocking the voice loop.
"""
from __future__ import annotations

import importlib.util
import shutil
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

from plugins._audio_core_utils import detect_compute_device, output_dir, safe_log, safe_show_content

PLUGIN = {
    "name": "audio_core_studio",
    "description": (
        "Check AUDIO // CORE audio engine status (Whisper, FFmpeg, CUDA, python-docx, edge-tts) "
        "or launch the local offline AUDIO // CORE Flask web studio on http://127.0.0.1:5000."
    ),
    "parameters": {
        "type": "OBJECT",
        "properties": {
            "action": {
                "type": "STRING",
                "description": "One of: status (default) or launch_web.",
            },
        },
        "required": [],
    },
    "tier": "extra",
    "brief": "Check AUDIO // CORE status or launch local web studio.",
}

_STUDIO_PROC: subprocess.Popen | None = None
_PROC_LOCK = threading.Lock()


def _has_mod(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


def _find_bundle_app() -> Path | None:
    here = Path(__file__).resolve()
    candidates = (
        here.parent.parent / "python_bundle" / "app.py",
        here.parent.parent.parent / "python_bundle" / "app.py",
    )
    for path in candidates:
        if path.is_file():
            return path
    return None


def run(parameters: dict, player=None, session_memory=None) -> str:
    global _STUDIO_PROC
    try:
        action = str(parameters.get("action") or "status").strip().lower()
        device, gpu = detect_compute_device()

        if action == "launch_web":
            app_py = _find_bundle_app()
            if app_py is None:
                return "Could not find python_bundle/app.py beside Mark-LVIII-main."
            with _PROC_LOCK:
                if _STUDIO_PROC is None or _STUDIO_PROC.poll() is not None:
                    _STUDIO_PROC = subprocess.Popen(
                        [sys.executable, str(app_py)],
                        cwd=str(app_py.parent),
                    )
                    safe_log(player, f"AUDIO // CORE: Started local web studio ({app_py.name}).")
            try:
                webbrowser.open("http://127.0.0.1:5000")
            except Exception:
                pass
            return "AUDIO // CORE local web studio is running at http://127.0.0.1:5000."

        checks = {
            "faster-whisper": _has_mod("faster_whisper"),
            "openai-whisper": _has_mod("whisper"),
            "python-docx": _has_mod("docx"),
            "edge-tts": _has_mod("edge_tts"),
            "flask": _has_mod("flask"),
            "ffmpeg": shutil.which("ffmpeg") is not None,
        }
        lines = [
            f"Compute Device : {device.upper()}" + (f" ({gpu})" if gpu else ""),
            f"Export Folder  : {output_dir()}",
            "",
            *[f"{k:<16}: {'READY' if ok else 'NOT INSTALLED'}" for k, ok in checks.items()],
        ]
        safe_show_content(player, "AUDIO // CORE — Diagnostics", "\n".join(lines))
        ready_count = sum(1 for ok in checks.values() if ok)
        return (
            f"AUDIO // CORE diagnostics ready on {device.upper()}. "
            f"{ready_count} of {len(checks)} optional components are installed."
        )
    except Exception as exc:
        return f"AUDIO // CORE diagnostics failed: {exc}"
