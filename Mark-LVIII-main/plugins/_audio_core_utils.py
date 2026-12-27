"""
Shared helpers for the AUDIO // CORE plugin suite inside Mark LVIII.

Prefixed with '_' so core/plugin_loader.py skips this module during discovery.
Follows Mark-LVIII-main/AGENTS.md:
  * never imports or touches PyQt6 widgets;
  * reads configuration through memory.config_manager;
  * stores persistent archive data under core.paths.data("memory", ...);
  * exports user-facing .docx / .txt / .wav files to Documents/AUDIO_CORE.
"""
from __future__ import annotations

import base64
import datetime
import json
import os
import re
import shutil
import threading
import time
import uuid
from pathlib import Path
from typing import Callable, Optional

from core.paths import data as app_data_path
from core.user_dirs import folder as user_folder

ALLOWED_AUDIO_EXTENSIONS = {".mp3", ".wav", ".m4a", ".ogg", ".flac", ".mp4", ".webm"}
ALLOWED_MODELS = {"tiny", "base", "small"}
MAX_AUDIO_MB = 100
MAX_TTS_CHARS = 5000
MAX_HISTORY_ITEMS = 50

LANGUAGE_MAP = {
    "auto": None,
    "en": "en",
    "bn": "bn",
    "hi": "hi",
}

LANGUAGE_LABELS = {
    "auto": "Auto-Detected",
    "en": "English",
    "bn": "Bengali",
    "hi": "Hindi",
    "es": "Spanish",
    "fr": "French",
    "de": "German",
    "ar": "Arabic",
    "ur": "Urdu",
    "zh": "Chinese",
    "ja": "Japanese",
    "ko": "Korean",
    "pt": "Portuguese",
    "ru": "Russian",
    "it": "Italian",
}

TTS_VOICES = ("Kore", "Zephyr", "Puck", "Charon", "Fenrir")
TTS_LANGUAGES = ("en-US", "bn-BD", "hi-IN")
EDGE_VOICE_FALLBACKS = {
    "en-US": "en-US-AriaNeural",
    "bn-BD": "bn-BD-NabanitaNeural",
    "hi-IN": "hi-IN-SwaraNeural",
}

_HISTORY_LOCK = threading.RLock()
_MODEL_CACHE: dict[str, tuple[str, object]] = {}
_CACHE_LOCK = threading.Lock()


def history_file() -> Path:
    path = app_data_path("memory", "audio_core_history.json")
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def output_dir() -> Path:
    """Return a real writable export directory (Documents/AUDIO_CORE)."""
    for candidate in (
        user_folder("documents") / "AUDIO_CORE",
        app_data_path("downloads", "AUDIO_CORE"),
    ):
        try:
            candidate.mkdir(parents=True, exist_ok=True)
            return candidate
        except OSError:
            continue
    fallback = app_data_path("downloads")
    fallback.mkdir(parents=True, exist_ok=True)
    return fallback


def safe_stem(name: str, fallback: str = "audio_core") -> str:
    stem = Path(name or fallback).stem
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "_", stem).strip("._-")
    return cleaned[:80] or fallback


def format_timestamp(seconds: float) -> str:
    total_sec = max(0, int(round(seconds)))
    hours, remainder = divmod(total_sec, 3600)
    minutes, secs = divmod(remainder, 60)
    if hours > 0:
        return f"{hours:02d}:{minutes:02d}:{secs:02d}"
    return f"{minutes:02d}:{secs:02d}"


def format_language_name(code: Optional[str]) -> str:
    if not code:
        return "Auto-Detected"
    normalized = str(code).strip().lower()
    return LANGUAGE_LABELS.get(normalized, normalized.upper())


def safe_log(player, message: str) -> None:
    if player is not None and hasattr(player, "write_log"):
        try:
            player.write_log(message)
        except Exception:
            pass


def safe_show_content(player, title: str, text: str) -> None:
    if player is not None and hasattr(player, "show_content"):
        try:
            player.show_content(title, text)
        except Exception:
            pass


def detect_compute_device() -> tuple[str, Optional[str]]:
    try:
        import torch  # noqa: PLC0415
        if torch.cuda.is_available():
            return "cuda", torch.cuda.get_device_name(0)
    except Exception:
        pass
    return "cpu", None


def validate_audio_path(raw_path: str) -> tuple[Optional[Path], Optional[str]]:
    cleaned = str(raw_path or "").strip().strip('"').strip("'")
    if not cleaned:
        return None, "Please provide the path to an audio file."
    path = Path(cleaned).expanduser()
    try:
        resolved = path.resolve(strict=True)
    except OSError:
        return None, f"Audio file not found: {cleaned}"
    if not resolved.is_file():
        return None, f"Path is not a file: {resolved.name}"
    ext = resolved.suffix.lower()
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        allowed = ", ".join(sorted(ALLOWED_AUDIO_EXTENSIONS))
        return None, f"Unsupported format ({ext or 'none'}). Allowed: {allowed}."
    size_mb = resolved.stat().st_size / (1024 * 1024)
    if size_mb > MAX_AUDIO_MB:
        return None, f"File is {size_mb:.1f} MB, which exceeds the {MAX_AUDIO_MB} MB limit."
    return resolved, None


# ── Local Transcript Archive ──────────────────────────────────────────────────

def load_history() -> list[dict]:
    path = history_file()
    with _HISTORY_LOCK:
        if not path.exists():
            return []
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            return raw if isinstance(raw, list) else []
        except Exception:
            return []


def save_history(entries: list[dict]) -> None:
    path = history_file()
    with _HISTORY_LOCK:
        tmp = path.with_name(path.name + ".tmp")
        tmp.write_text(json.dumps(entries[:MAX_HISTORY_ITEMS], indent=2), encoding="utf-8")
        os.replace(tmp, path)


def append_history(entry: dict) -> dict:
    record = {
        "id": entry.get("id") or f"ac_{uuid.uuid4().hex[:8]}",
        "filename": str(entry.get("filename", "audio.wav")),
        "transcript": str(entry.get("transcript", "")),
        "detected_language": str(entry.get("detected_language", "Auto-Detected")),
        "model_size": str(entry.get("model_size", "base")),
        "include_timestamps": bool(entry.get("include_timestamps", False)),
        "word_count": int(entry.get("word_count", 0)),
        "processing_seconds": float(entry.get("processing_seconds", 0.0)),
        "docx_path": str(entry.get("docx_path", "")),
        "created_at": entry.get("created_at") or datetime.datetime.now().isoformat(timespec="seconds"),
    }
    with _HISTORY_LOCK:
        items = load_history()
        items.insert(0, record)
        save_history(items)
    return record


# ── Whisper Transcription (faster-whisper preferred, openai-whisper fallback) ─

def _group_paragraphs(texts: list[str], group_size: int = 4) -> str:
    clean = [t.strip() for t in texts if t and t.strip()]
    if not clean:
        return ""
    return "\n\n".join(
        " ".join(clean[i : i + group_size]) for i in range(0, len(clean), group_size)
    )


def transcribe_file(
    audio_path: Path,
    model_size: str = "base",
    language: str = "auto",
    include_timestamps: bool = False,
    progress_cb: Optional[Callable[[int, str], None]] = None,
) -> dict:
    if model_size not in ALLOWED_MODELS:
        model_size = "base"
    lang_key = str(language or "auto").strip().lower()
    lang_arg = LANGUAGE_MAP.get(lang_key)
    device, _gpu = detect_compute_device()

    def _emit(pct: int, msg: str) -> None:
        if progress_cb:
            try:
                progress_cb(max(0, min(100, int(pct))), msg)
            except Exception:
                pass

    started = time.perf_counter()
    _emit(10, f"Loading Whisper '{model_size}' ({device.upper()})…")

    backend_used = ""
    segments_out: list[dict] = []
    detected_code: Optional[str] = lang_arg
    raw_full_text = ""

    # 1. Prefer faster-whisper (Mark LVIII's native STT library)
    try:
        from faster_whisper import WhisperModel  # noqa: PLC0415

        compute_type = "float16" if device == "cuda" else "int8"
        cache_key = f"faster:{model_size}:{device}"
        with _CACHE_LOCK:
            cached = _MODEL_CACHE.get(cache_key)
            if cached:
                model = cached[1]
            else:
                model = WhisperModel(model_size, device=device, compute_type=compute_type)
                _MODEL_CACHE[cache_key] = ("faster-whisper", model)

        _emit(35, f"Decoding {audio_path.name} with faster-whisper…")
        seg_iter, info = model.transcribe(
            str(audio_path),
            language=lang_arg,
            beam_size=1,
            best_of=1,
            condition_on_previous_text=False,
            vad_filter=True,
        )
        duration = float(getattr(info, "duration", 0.0) or 0.0)
        detected_code = getattr(info, "language", None) or lang_arg
        for seg in seg_iter:
            txt = str(seg.text or "").strip()
            if not txt:
                continue
            start_s = float(seg.start or 0.0)
            end_s = float(seg.end or start_s)
            segments_out.append(
                {
                    "start": round(start_s, 2),
                    "end": round(end_s, 2),
                    "timestamp": format_timestamp(start_s),
                    "text": txt,
                }
            )
            if duration > 0:
                pct = 35 + int(min(1.0, end_s / duration) * 58)
                _emit(pct, f"Decoding {pct}%…")
        backend_used = "faster-whisper"
    except ImportError:
        # 2. Fallback to openai-whisper (from original AUDIO // CORE python_bundle)
        try:
            import whisper  # noqa: PLC0415
        except ImportError as exc:
            raise RuntimeError(
                "Neither faster-whisper nor openai-whisper is installed. "
                "Install one with: pip install faster-whisper   (or pip install openai-whisper)"
            ) from exc

        if shutil.which("ffmpeg") is None:
            raise RuntimeError(
                "FFmpeg was not found on PATH (required by openai-whisper). "
                "Install FFmpeg or switch to: pip install faster-whisper"
            )

        cache_key = f"openai:{model_size}:{device}"
        with _CACHE_LOCK:
            cached = _MODEL_CACHE.get(cache_key)
            if cached:
                model = cached[1]
            else:
                model = whisper.load_model(model_size, device=device)
                _MODEL_CACHE[cache_key] = ("openai-whisper", model)

        _emit(45, f"Decoding {audio_path.name} with openai-whisper…")
        kwargs = {"fp16": device == "cuda", "verbose": False}
        if lang_arg is not None:
            kwargs["language"] = lang_arg
        result = model.transcribe(str(audio_path), **kwargs)
        detected_code = result.get("language") or lang_arg
        raw_full_text = str(result.get("text", "")).strip()
        for seg in result.get("segments") or []:
            txt = str(seg.get("text", "")).strip()
            if not txt:
                continue
            start_s = float(seg.get("start", 0.0))
            end_s = float(seg.get("end", start_s))
            segments_out.append(
                {
                    "start": round(start_s, 2),
                    "end": round(end_s, 2),
                    "timestamp": format_timestamp(start_s),
                    "text": txt,
                }
            )
        backend_used = "openai-whisper"

    if include_timestamps and segments_out:
        transcript = "\n".join(f"[{s['timestamp']}] {s['text']}" for s in segments_out)
    elif segments_out:
        transcript = _group_paragraphs([s["text"] for s in segments_out])
    else:
        transcript = raw_full_text

    elapsed = round(time.perf_counter() - started, 2)
    word_count = len([w for w in transcript.split() if w.strip()])
    _emit(100, "Decoding complete.")

    return {
        "transcript": transcript,
        "detected_language": format_language_name(detected_code),
        "language_code": detected_code or "unknown",
        "model_size": model_size,
        "filename": audio_path.name,
        "include_timestamps": include_timestamps,
        "processing_seconds": elapsed,
        "word_count": word_count,
        "device": device.upper(),
        "engine": backend_used,
        "segments": segments_out,
    }


# ── Formatted Word (.docx) Report Export ──────────────────────────────────────

def build_docx_report(
    transcript: str,
    source_filename: str,
    detected_language: str = "Auto-Detected",
    model_size: str = "base",
    include_timestamps: bool = False,
) -> Path:
    from docx import Document  # noqa: PLC0415
    from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT  # noqa: PLC0415
    from docx.enum.text import WD_ALIGN_PARAGRAPH  # noqa: PLC0415
    from docx.oxml import OxmlElement, parse_xml  # noqa: PLC0415
    from docx.oxml.ns import nsdecls, qn  # noqa: PLC0415
    from docx.shared import Inches, Pt, RGBColor  # noqa: PLC0415

    def _shade(cell, fill_hex: str) -> None:
        cell._tc.get_or_add_tcPr().append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>'))

    def _margins(cell, top=80, bottom=80, left=140, right=140) -> None:
        tc_mar = OxmlElement("w:tcMar")
        for side, val in (("top", top), ("bottom", bottom), ("left", left), ("right", right)):
            node = OxmlElement(f"w:{side}")
            node.set(qn("w:w"), str(val))
            node.set(qn("w:type"), "dxa")
            tc_mar.append(node)
        cell._tc.get_or_add_tcPr().append(tc_mar)

    doc = Document()
    for section in doc.sections:
        section.top_margin = Inches(0.7)
        section.bottom_margin = Inches(0.7)
        section.left_margin = Inches(0.75)
        section.right_margin = Inches(0.75)
        fp = section.footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        frun = fp.add_run(f"Generated by AUDIO // CORE (Mark LVIII)  •  Source: {source_filename}")
        frun.font.name = "Calibri"
        frun.font.size = Pt(8.5)
        frun.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)

    normal_style = doc.styles["Normal"]
    normal_style.font.name = "Calibri"
    normal_style.font.size = Pt(11)
    normal_style.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)

    banner = doc.add_table(rows=1, cols=1)
    banner.alignment = WD_TABLE_ALIGNMENT.CENTER
    bcell = banner.cell(0, 0)
    bcell.width = Inches(7.0)
    _shade(bcell, "040914")
    _margins(bcell, top=180, bottom=180, left=220, right=220)
    bcell._tc.get_or_add_tcPr().append(
        parse_xml(
            f'<w:tcBorders {nsdecls("w")}>'
            '  <w:top w:val="none"/><w:left w:val="none"/><w:right w:val="none"/>'
            '  <w:bottom w:val="single" w:sz="24" w:space="0" w:color="00E5FF"/>'
            "</w:tcBorders>"
        )
    )
    bp = bcell.paragraphs[0]
    bp.paragraph_format.space_after = Pt(4)
    kicker = bp.add_run("AUDIO // CORE  •  MARK LVIII TRANSCRIPTION")
    kicker.font.name = "Calibri"
    kicker.font.size = Pt(8.5)
    kicker.font.bold = True
    kicker.font.color.rgb = RGBColor(0x00, 0xE5, 0xFF)

    bp2 = bcell.add_paragraph()
    title_run = bp2.add_run("Audio Transcript Report")
    title_run.font.name = "Calibri"
    title_run.font.size = Pt(20)
    title_run.font.bold = True
    title_run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)

    doc.add_paragraph().paragraph_format.space_after = Pt(6)

    now_str = datetime.datetime.now().strftime("%B %d, %Y at %I:%M %p")
    word_count = len([w for w in transcript.split() if w.strip()])
    meta_rows = [
        ("Source File", source_filename, "Export Date", now_str),
        ("Detected Language", detected_language, "Whisper Model", model_size.upper()),
        (
            "Timestamp Mode",
            "Included ([MM:SS])" if include_timestamps else "Clean Paragraphs",
            "Word Count",
            f"{word_count:,} words",
        ),
    ]
    meta_table = doc.add_table(rows=len(meta_rows), cols=4)
    meta_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    meta_table._tbl.tblPr.append(
        parse_xml(
            f'<w:tblBorders {nsdecls("w")}>'
            '  <w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
            '  <w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
            '  <w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
            '  <w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
            '  <w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
            '  <w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
            "</w:tblBorders>"
        )
    )
    for r_idx, (k1, v1, k2, v2) in enumerate(meta_rows):
        row = meta_table.rows[r_idx]
        for c_idx, (val, is_label) in enumerate(((k1, True), (v1, False), (k2, True), (v2, False))):
            cell = row.cells[c_idx]
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            _margins(cell, top=75, bottom=75, left=120, right=120)
            if is_label:
                _shade(cell, "EFF6FF")
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            run = p.add_run(str(val))
            run.font.name = "Calibri"
            run.font.size = Pt(9.5)
            run.font.bold = is_label
            run.font.color.rgb = RGBColor(0x0F, 0x3D, 0x5E) if is_label else RGBColor(0x0F, 0x17, 0x2A)

    heading = doc.add_paragraph()
    heading.paragraph_format.space_before = Pt(16)
    heading.paragraph_format.space_after = Pt(8)
    hrun = heading.add_run("TRANSCRIPT")
    hrun.font.name = "Calibri"
    hrun.font.size = Pt(11.5)
    hrun.font.bold = True
    hrun.font.color.rgb = RGBColor(0x03, 0x69, 0xA1)
    heading._p.get_or_add_pPr().append(
        parse_xml(
            f'<w:pBdr {nsdecls("w")}>'
            '  <w:bottom w:val="single" w:sz="8" w:space="4" w:color="00B4D8"/>'
            "</w:pBdr>"
        )
    )

    ts_re = re.compile(r"^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.*)$")
    normalized = transcript.replace("\r\n", "\n").strip()
    if not normalized:
        ep = doc.add_paragraph("(No speech detected in transcript.)")
        ep.runs[0].italic = True
    elif include_timestamps:
        for line in normalized.splitlines():
            clean = line.strip()
            if not clean:
                continue
            p = doc.add_paragraph()
            p.paragraph_format.space_after = Pt(6)
            m = ts_re.match(clean)
            if m:
                r1 = p.add_run(f"[{m.group(1)}]  ")
                r1.font.name = "Consolas"
                r1.font.size = Pt(10)
                r1.font.bold = True
                r1.font.color.rgb = RGBColor(0x02, 0x84, 0xC7)
                r2 = p.add_run(m.group(2))
                r2.font.size = Pt(10.8)
            else:
                p.add_run(clean).font.size = Pt(10.8)
    else:
        for block in re.split(r"\n{2,}", normalized):
            para = " ".join(s.strip() for s in block.splitlines() if s.strip())
            if not para:
                continue
            p = doc.add_paragraph()
            p.paragraph_format.space_after = Pt(10)
            p.paragraph_format.line_spacing = 1.35
            p.add_run(para).font.size = Pt(11)

    stamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    out_path = output_dir() / f"{safe_stem(source_filename)}_{stamp}_transcript.docx"
    doc.save(str(out_path))
    return out_path


# ── Text-to-Audio Synthesis (Gemini TTS via configured key, EdgeTTS fallback) ─

def synthesize_text_to_audio(
    text: str,
    voice: str = "Kore",
    language: str = "en-US",
    style: str = "",
    filename: str = "",
) -> tuple[Path, str]:
    clean_text = str(text or "").strip()
    if not clean_text:
        raise ValueError("Text cannot be empty.")
    if len(clean_text) > MAX_TTS_CHARS:
        raise ValueError(f"Text exceeds the {MAX_TTS_CHARS:,}-character limit.")

    voice = voice if voice in TTS_VOICES else "Kore"
    language = language if language in TTS_LANGUAGES else "en-US"
    clean_style = str(style or "").strip()[:120]
    stamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    stem = safe_stem(filename, f"tts_{voice.lower()}_{stamp}")

    # Read Gemini API key through Mark LVIII's config_manager (never hardcoded)
    gemini_key: Optional[str] = None
    try:
        from memory.config_manager import get_gemini_key  # noqa: PLC0415
        gemini_key = get_gemini_key()
    except Exception:
        gemini_key = None

    if gemini_key:
        try:
            from google import genai  # noqa: PLC0415

            client = genai.Client(api_key=gemini_key, http_options={"api_version": "v1beta"})
            input_block: dict = {"type": "text", "text": clean_text}
            if clean_style:
                input_block["annotations"] = [{"type": "speech_metadata", "style": clean_style}]

            interaction = client.interactions.create(
                model="gemini-3.8-flash-lite-tts",
                input=[input_block],
                response_format={"type": "audio"},
                generation_config={
                    "speech_config": [{"language": language, "voice": voice}],
                },
                store=False,
            )
            audio = getattr(interaction, "output_audio", None)
            audio_b64 = getattr(audio, "data", None)
            if audio_b64:
                out_path = output_dir() / f"{stem}.wav"
                out_path.write_bytes(base64.b64decode(audio_b64))
                return out_path, f"Gemini TTS ({voice}, {language})"
        except Exception:
            # Fall through cleanly to EdgeTTS offline/free fallback
            pass

    # Fallback: free Microsoft EdgeTTS (if installed)
    try:
        import asyncio  # noqa: PLC0415
        import edge_tts  # noqa: PLC0415

        edge_voice = EDGE_VOICE_FALLBACKS.get(language, "en-US-AriaNeural")
        out_path = output_dir() / f"{stem}.mp3"

        async def _save() -> None:
            comm = edge_tts.Communicate(clean_text, edge_voice)
            await comm.save(str(out_path))

        loop = asyncio.new_event_loop()
        try:
            loop.run_until_complete(_save())
        finally:
            loop.close()
        return out_path, f"EdgeTTS ({edge_voice})"
    except ImportError as exc:
        raise RuntimeError(
            "No TTS backend succeeded. Configure your Gemini API key in Settings "
            "or install edge-tts with: pip install edge-tts"
        ) from exc
