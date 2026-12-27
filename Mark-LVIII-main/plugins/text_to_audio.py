"""
AUDIO // CORE — Text-to-Audio plugin for Mark LVIII.

Auto-discovered by core/plugin_loader.py.
Synthesizes text (or the most recent saved transcript) into a downloadable WAV
or MP3 audio file under Documents/AUDIO_CORE using Gemini TTS (via Mark LVIII's
configured API key) with automatic EdgeTTS fallback.
"""
from __future__ import annotations

import threading

from plugins._audio_core_utils import (
    MAX_TTS_CHARS,
    TTS_LANGUAGES,
    TTS_VOICES,
    load_history,
    safe_log,
    safe_show_content,
    synthesize_text_to_audio,
)

PLUGIN = {
    "name": "text_to_audio",
    "description": (
        "Convert text (or the latest saved transcript) into a saved WAV/MP3 speech audio file. "
        "Use when the user asks to generate, synthesize, export, or save text as an audio file. "
        "Supports voices Kore, Zephyr, Puck, Charon, Fenrir and locales en-US, bn-BD, hi-IN."
    ),
    "parameters": {
        "type": "OBJECT",
        "properties": {
            "text": {
                "type": "STRING",
                "description": "Text to synthesize (up to 5,000 chars). Leave empty to use the latest saved transcript.",
            },
            "use_latest_transcript": {
                "type": "BOOLEAN",
                "description": "Set true to synthesize the most recently transcribed audio file.",
            },
            "voice": {
                "type": "STRING",
                "description": "Voice preset: Kore (default), Zephyr, Puck, Charon, or Fenrir.",
            },
            "language": {
                "type": "STRING",
                "description": "Locale: en-US (default), bn-BD, or hi-IN.",
            },
            "style": {
                "type": "STRING",
                "description": "Optional speaking style, e.g. 'Warm, friendly conversational tone'.",
            },
            "filename": {
                "type": "STRING",
                "description": "Optional output filename stem without extension.",
            },
        },
        "required": [],
    },
    "tier": "extra",
    "brief": "Synthesize text into a saved WAV/MP3 audio file.",
}


def run(parameters: dict, player=None, session_memory=None) -> str:
    try:
        use_latest = bool(parameters.get("use_latest_transcript", False))
        text = str(parameters.get("text") or "").strip()

        if (not text or use_latest):
            items = load_history()
            if items and items[0].get("transcript"):
                text = str(items[0]["transcript"]).strip()
            elif not text:
                return "Please provide text to convert to audio, or transcribe a file first."

        if len(text) > MAX_TTS_CHARS:
            text = text[:MAX_TTS_CHARS]

        voice = str(parameters.get("voice") or "Kore").strip()
        if voice not in TTS_VOICES:
            voice = "Kore"

        language = str(parameters.get("language") or "en-US").strip()
        if language not in TTS_LANGUAGES:
            language = "en-US"

        style = str(parameters.get("style") or "").strip()
        filename = str(parameters.get("filename") or "").strip()

        def _worker() -> None:
            try:
                safe_log(player, f"AUDIO // CORE: Synthesizing audio ({voice}, {language})…")
                out_path, engine = synthesize_text_to_audio(
                    text=text,
                    voice=voice,
                    language=language,
                    style=style,
                    filename=filename,
                )
                size_kb = out_path.stat().st_size / 1024.0
                safe_show_content(
                    player,
                    "Text-to-Audio Export Ready",
                    f"File: {out_path}\nEngine: {engine}\nSize: {size_kb:.1f} KB\n\nPreview:\n{text[:400]}",
                )
                safe_log(player, f"AUDIO // CORE: Saved audio to {out_path.name} ({engine}).")
            except Exception as exc:
                safe_log(player, f"AUDIO // CORE: Text-to-Audio failed — {exc}")

        threading.Thread(target=_worker, name="audio-core-tts", daemon=True).start()
        return f"Generating speech audio using voice {voice} in {language}. I will let you know when the file is saved."
    except Exception as exc:
        return f"AUDIO // CORE could not start Text-to-Audio: {exc}"
