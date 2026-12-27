"""
AUDIO // CORE — Audio-to-Text plugin for Mark LVIII.

Auto-discovered by core/plugin_loader.py.
Transcribes local audio files (.mp3, .wav, .m4a, .ogg, .flac, .mp4, .webm)
using faster-whisper (or openai-whisper fallback), displays live progress in
the HUD log, saves the transcript to memory/audio_core_history.json, and
exports formatted Word (.docx) + plain text (.txt) reports.
"""
from __future__ import annotations

import threading

from plugins._audio_core_utils import (
    ALLOWED_MODELS,
    append_history,
    build_docx_report,
    output_dir,
    safe_log,
    safe_show_content,
    safe_stem,
    transcribe_file,
    validate_audio_path,
)

PLUGIN = {
    "name": "audio_to_text",
    "description": (
        "Transcribe an audio or video file (.mp3, .wav, .m4a, .ogg, .flac, .mp4, .webm) "
        "to text using local Whisper and optionally export a formatted Word (.docx) report. "
        "Use when the user asks to transcribe, decode, or convert an audio file to text."
    ),
    "parameters": {
        "type": "OBJECT",
        "properties": {
            "audio_path": {
                "type": "STRING",
                "description": "Full path to the audio file to transcribe.",
            },
            "model_size": {
                "type": "STRING",
                "description": "Whisper model size: tiny, base (default), or small.",
            },
            "language": {
                "type": "STRING",
                "description": "Language code: auto (default), en, bn, or hi.",
            },
            "include_timestamps": {
                "type": "BOOLEAN",
                "description": "True to include [MM:SS] timestamps on every spoken line.",
            },
            "export_docx": {
                "type": "BOOLEAN",
                "description": "True (default) to also generate a styled Word (.docx) report.",
            },
        },
        "required": ["audio_path"],
    },
    "tier": "extra",
    "brief": "Transcribe an audio file to text and Word (.docx).",
}


def run(parameters: dict, player=None, session_memory=None) -> str:
    try:
        audio_path, err = validate_audio_path(str(parameters.get("audio_path", "")))
        if err or audio_path is None:
            return err or "Could not locate that audio file."

        model_size = str(parameters.get("model_size") or "base").strip().lower()
        if model_size not in ALLOWED_MODELS:
            model_size = "base"

        language = str(parameters.get("language") or "auto").strip().lower()
        include_timestamps = bool(parameters.get("include_timestamps", False))
        export_docx = bool(parameters.get("export_docx", True))

        def _worker() -> None:
            last_reported = [-1]

            def _progress(pct: int, msg: str) -> None:
                # Throttle HUD log spam to meaningful steps
                if pct == 100 or pct - last_reported[0] >= 15:
                    last_reported[0] = pct
                    safe_log(player, f"AUDIO // CORE: {msg}")

            try:
                res = transcribe_file(
                    audio_path=audio_path,
                    model_size=model_size,
                    language=language,
                    include_timestamps=include_timestamps,
                    progress_cb=_progress,
                )

                docx_path_str = ""
                if export_docx and res["transcript"].strip():
                    try:
                        docx_path = build_docx_report(
                            transcript=res["transcript"],
                            source_filename=res["filename"],
                            detected_language=res["detected_language"],
                            model_size=res["model_size"],
                            include_timestamps=include_timestamps,
                        )
                        docx_path_str = str(docx_path)
                    except ImportError:
                        safe_log(
                            player,
                            "AUDIO // CORE: python-docx not installed — saved transcript without .docx.",
                        )

                # Always save a clean .txt companion file
                txt_path = output_dir() / f"{safe_stem(res['filename'])}_transcript.txt"
                try:
                    txt_path.write_text(res["transcript"], encoding="utf-8")
                except OSError:
                    txt_path = None

                record = append_history(
                    {
                        "filename": res["filename"],
                        "transcript": res["transcript"],
                        "detected_language": res["detected_language"],
                        "model_size": res["model_size"],
                        "include_timestamps": include_timestamps,
                        "word_count": res["word_count"],
                        "processing_seconds": res["processing_seconds"],
                        "docx_path": docx_path_str,
                    }
                )

                header = (
                    f"Source: {res['filename']}\n"
                    f"Language: {res['detected_language']} | Model: {res['model_size'].upper()} "
                    f"({res['engine']}, {res['device']})\n"
                    f"Words: {res['word_count']:,} | Time: {res['processing_seconds']}s | ID: {record['id']}\n"
                )
                if docx_path_str:
                    header += f"Word Report: {docx_path_str}\n"
                if txt_path:
                    header += f"Text File: {txt_path}\n"
                body = f"{header}\n{'─' * 48}\n\n{res['transcript']}"

                safe_show_content(player, f"Transcript — {res['filename']}", body)
                safe_log(
                    player,
                    f"AUDIO // CORE: Transcribed {res['filename']} "
                    f"({res['word_count']:,} words in {res['processing_seconds']}s).",
                )
            except Exception as exc:
                safe_log(player, f"AUDIO // CORE: Transcription failed — {exc}")

        threading.Thread(target=_worker, name="audio-core-stt", daemon=True).start()
        return (
            f"Started transcribing {audio_path.name} with Whisper {model_size}. "
            "I will display the transcript and save the report as soon as decoding finishes."
        )
    except Exception as exc:
        return f"AUDIO // CORE could not start transcription: {exc}"
