"""
AUDIO // CORE — Local Offline Audio-to-Text Converter
Backend: Flask + OpenAI Whisper (CPU/CUDA auto-detect) + python-docx

Run locally:
    python app.py
Then open:
    http://127.0.0.1:5000
"""

from __future__ import annotations

import datetime
import os
import re
import shutil
import sys
import time
import uuid
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import torch
import whisper
from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Inches, Pt, RGBColor
from flask import (
    Flask,
    after_this_request,
    jsonify,
    render_template,
    request,
    send_file,
)
from werkzeug.exceptions import RequestEntityTooLarge
from werkzeug.utils import secure_filename

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent
TEMP_DIR = (BASE_DIR / "temp").resolve()
TEMP_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {"mp3", "wav", "m4a", "ogg", "flac", "mp4", "webm"}
ALLOWED_MODELS = {"tiny", "base", "small"}
LANGUAGE_MAP = {
    "auto": None,
    "en": "en",
    "bn": "bn",
    "hi": "hi",
}
LANGUAGE_LABELS = {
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

MAX_UPLOAD_MB = 100
STALE_FILE_MAX_AGE_SECONDS = 3600  # 1 hour

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_MB * 1024 * 1024
app.config["JSON_SORT_KEYS"] = False

# In-memory cache of loaded Whisper weights so consecutive runs stay fast.
_MODEL_CACHE: Dict[str, whisper.Whisper] = {}

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
GPU_NAME = torch.cuda.get_device_name(0) if DEVICE == "cuda" else None


# ---------------------------------------------------------------------------
# Helpers & Security Guards
# ---------------------------------------------------------------------------
def _safe_temp_path(filename: str) -> Path:
    """Resolve a filename strictly inside TEMP_DIR to prevent path traversal."""
    cleaned = secure_filename(filename) or f"file_{uuid.uuid4().hex}"
    candidate = (TEMP_DIR / cleaned).resolve()
    if not candidate.is_relative_to(TEMP_DIR):
        raise ValueError("Invalid file path.")
    return candidate


def _cleanup_stale_temp_files() -> None:
    """Remove orphaned temporary files older than STALE_FILE_MAX_AGE_SECONDS."""
    now = time.time()
    for entry in TEMP_DIR.iterdir():
        try:
            if entry.is_file() and (now - entry.stat().st_mtime) > STALE_FILE_MAX_AGE_SECONDS:
                entry.unlink(missing_ok=True)
        except OSError:
            pass


def _is_allowed_audio(filename: str) -> bool:
    if "." not in filename:
        return False
    ext = filename.rsplit(".", 1)[1].lower()
    return ext in ALLOWED_EXTENSIONS


def _get_whisper_model(model_size: str) -> whisper.Whisper:
    if model_size not in ALLOWED_MODELS:
        model_size = "base"
    if model_size not in _MODEL_CACHE:
        _MODEL_CACHE[model_size] = whisper.load_model(model_size, device=DEVICE)
    return _MODEL_CACHE[model_size]


def _format_timestamp(seconds: float) -> str:
    total_sec = max(0, int(round(seconds)))
    hours, remainder = divmod(total_sec, 3600)
    minutes, secs = divmod(remainder, 60)
    if hours > 0:
        return f"{hours:02d}:{minutes:02d}:{secs:02d}"
    return f"{minutes:02d}:{secs:02d}"


def _format_language_name(code: Optional[str]) -> str:
    if not code:
        return "Auto-Detected"
    normalized = str(code).strip().lower()
    return LANGUAGE_LABELS.get(normalized, normalized.upper())


def _group_segments_into_paragraphs(segments: List[dict], group_size: int = 4) -> str:
    """Group Whisper segments into clean, readable paragraphs when timestamps are off."""
    texts = [str(seg.get("text", "")).strip() for seg in segments if str(seg.get("text", "")).strip()]
    if not texts:
        return ""
    paragraphs: List[str] = []
    for idx in range(0, len(texts), group_size):
        paragraphs.append(" ".join(texts[idx : idx + group_size]))
    return "\n\n".join(paragraphs)


def _set_cell_shading(cell, fill_hex: str) -> None:
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def _set_cell_margins(cell, top=80, bottom=80, left=140, right=140) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = OxmlElement("w:tcMar")
    for side, val in (("top", top), ("bottom", bottom), ("left", left), ("right", right)):
        node = OxmlElement(f"w:{side}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tc_mar.append(node)
    tc_pr.append(tc_mar)


def _set_table_borders(table, color: str = "BFD7EA", size: str = "4") -> None:
    tbl_pr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'  <w:top w:val="single" w:sz="{size}" w:space="0" w:color="{color}"/>'
        f'  <w:bottom w:val="single" w:sz="{size}" w:space="0" w:color="{color}"/>'
        f'  <w:left w:val="single" w:sz="{size}" w:space="0" w:color="{color}"/>'
        f'  <w:right w:val="single" w:sz="{size}" w:space="0" w:color="{color}"/>'
        f'  <w:insideH w:val="single" w:sz="{size}" w:space="0" w:color="{color}"/>'
        f'  <w:insideV w:val="single" w:sz="{size}" w:space="0" w:color="{color}"/>'
        f'</w:tblBorders>'
    )
    tbl_pr.append(borders)


def _set_banner_bottom_border(cell, color: str = "00B4D8", size: str = "24") -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'  <w:top w:val="none"/>'
        f'  <w:left w:val="none"/>'
        f'  <w:right w:val="none"/>'
        f'  <w:bottom w:val="single" w:sz="{size}" w:space="0" w:color="{color}"/>'
        f'</w:tcBorders>'
    )
    tc_pr.append(borders)


def _build_docx_report(
    transcript: str,
    source_filename: str,
    detected_language: str,
    model_size: str,
    include_timestamps: bool,
) -> Path:
    """Create a polished Microsoft Word (.docx) transcript report inside TEMP_DIR."""
    doc = Document()

    # Page margins
    for section in doc.sections:
        section.top_margin = Inches(0.7)
        section.bottom_margin = Inches(0.7)
        section.left_margin = Inches(0.75)
        section.right_margin = Inches(0.75)

        # Quiet footer
        footer = section.footer
        fp = footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        frun = fp.add_run(f"Generated by AUDIO // CORE  •  Source: {source_filename}")
        frun.font.name = "Calibri"
        frun.font.size = Pt(8.5)
        frun.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)

    # Normal body font
    normal_style = doc.styles["Normal"]
    normal_style.font.name = "Calibri"
    normal_style.font.size = Pt(11)
    normal_style.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)

    # Top Title Banner
    banner = doc.add_table(rows=1, cols=1)
    banner.alignment = WD_TABLE_ALIGNMENT.CENTER
    banner.autofit = True
    bcell = banner.cell(0, 0)
    bcell.width = Inches(7.0)
    _set_cell_shading(bcell, "040914")
    _set_cell_margins(bcell, top=180, bottom=180, left=220, right=220)
    _set_banner_bottom_border(bcell, color="00E5FF", size="24")

    bp = bcell.paragraphs[0]
    bp.paragraph_format.space_before = Pt(0)
    bp.paragraph_format.space_after = Pt(4)
    kicker = bp.add_run("AUDIO // CORE  •  OFFLINE WHISPER TRANSCRIPTION")
    kicker.font.name = "Calibri"
    kicker.font.size = Pt(8.5)
    kicker.font.bold = True
    kicker.font.color.rgb = RGBColor(0x00, 0xE5, 0xFF)

    bp2 = bcell.add_paragraph()
    bp2.paragraph_format.space_before = Pt(0)
    bp2.paragraph_format.space_after = Pt(0)
    title_run = bp2.add_run("Audio Transcript Report")
    title_run.font.name = "Calibri"
    title_run.font.size = Pt(20)
    title_run.font.bold = True
    title_run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(6)

    # Metadata Grid
    now_str = datetime.datetime.now().strftime("%B %d, %Y at %I:%M %p")
    word_count = len([w for w in transcript.split() if w.strip()])
    meta_rows: List[Tuple[str, str, str, str]] = [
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
    meta_table.autofit = True
    _set_table_borders(meta_table, color="CBD5E1", size="4")

    for r_idx, (k1, v1, k2, v2) in enumerate(meta_rows):
        row = meta_table.rows[r_idx]
        for c_idx, (text, is_label) in enumerate(
            [(k1, True), (v1, False), (k2, True), (v2, False)]
        ):
            cell = row.cells[c_idx]
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            _set_cell_margins(cell, top=75, bottom=75, left=120, right=120)
            if is_label:
                _set_cell_shading(cell, "EFF6FF")
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            run = p.add_run(text)
            run.font.name = "Calibri"
            run.font.size = Pt(9.5)
            if is_label:
                run.font.bold = True
                run.font.color.rgb = RGBColor(0x0F, 0x3D, 0x5E)
            else:
                run.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)

    # Section heading
    heading_p = doc.add_paragraph()
    heading_p.paragraph_format.space_before = Pt(16)
    heading_p.paragraph_format.space_after = Pt(8)
    heading_run = heading_p.add_run("TRANSCRIPT")
    heading_run.font.name = "Calibri"
    heading_run.font.size = Pt(11.5)
    heading_run.font.bold = True
    heading_run.font.color.rgb = RGBColor(0x03, 0x69, 0xA1)

    p_bdr = parse_xml(
        f'<w:pBdr {nsdecls("w")}>'
        f'  <w:bottom w:val="single" w:sz="8" w:space="4" w:color="00B4D8"/>'
        f'</w:pBdr>'
    )
    heading_p._p.get_or_add_pPr().append(p_bdr)

    # Transcript body parsing
    timestamp_re = re.compile(r"^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.*)$")
    normalized_text = transcript.replace("\r\n", "\n").strip()

    if not normalized_text:
        empty_p = doc.add_paragraph("(No speech detected in transcript.)")
        empty_p.runs[0].italic = True
        empty_p.runs[0].font.color.rgb = RGBColor(0x64, 0x74, 0x8B)
    elif include_timestamps:
        for line in normalized_text.splitlines():
            clean_line = line.strip()
            if not clean_line:
                continue
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(6)
            p.paragraph_format.line_spacing = 1.25
            match = timestamp_re.match(clean_line)
            if match:
                ts_run = p.add_run(f"[{match.group(1)}]  ")
                ts_run.font.name = "Consolas"
                ts_run.font.size = Pt(10)
                ts_run.font.bold = True
                ts_run.font.color.rgb = RGBColor(0x02, 0x84, 0xC7)

                body_run = p.add_run(match.group(2))
                body_run.font.name = "Calibri"
                body_run.font.size = Pt(10.8)
                body_run.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)
            else:
                body_run = p.add_run(clean_line)
                body_run.font.name = "Calibri"
                body_run.font.size = Pt(10.8)
                body_run.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)
    else:
        for block in re.split(r"\n{2,}", normalized_text):
            paragraph_text = " ".join(part.strip() for part in block.splitlines() if part.strip())
            if not paragraph_text:
                continue
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(10)
            p.paragraph_format.line_spacing = 1.35
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            body_run = p.add_run(paragraph_text)
            body_run.font.name = "Calibri"
            body_run.font.size = Pt(11)
            body_run.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)

    output_name = f"transcript_{uuid.uuid4().hex}.docx"
    output_path = _safe_temp_path(output_name)
    doc.save(str(output_path))
    return output_path


# ---------------------------------------------------------------------------
# Error Handlers
# ---------------------------------------------------------------------------
@app.errorhandler(RequestEntityTooLarge)
def handle_file_too_large(_error):
    return (
        jsonify({"error": f"Audio file exceeds the {MAX_UPLOAD_MB} MB upload limit."}),
        413,
    )


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/health", methods=["GET"])
def health():
    _cleanup_stale_temp_files()
    return jsonify(
        {
            "status": "ready",
            "device": DEVICE.upper(),
            "gpu_name": GPU_NAME,
            "ffmpeg_available": shutil.which("ffmpeg") is not None,
            "loaded_models": sorted(_MODEL_CACHE.keys()),
            "allowed_extensions": sorted(ALLOWED_EXTENSIONS),
            "max_upload_mb": MAX_UPLOAD_MB,
        }
    )


@app.route("/transcribe", methods=["POST"])
def transcribe():
    _cleanup_stale_temp_files()

    if shutil.which("ffmpeg") is None:
        return (
            jsonify(
                {
                    "error": (
                        "FFmpeg was not found on your system PATH. "
                        "Install FFmpeg (e.g. 'winget install Gyan.FFmpeg', "
                        "'brew install ffmpeg', or 'sudo apt install ffmpeg') "
                        "and restart app.py."
                    )
                }
            ),
            500,
        )

    if "audio" not in request.files:
        return jsonify({"error": "No audio file uploaded."}), 400

    audio_file = request.files["audio"]
    original_name = (audio_file.filename or "").strip()
    if not original_name:
        return jsonify({"error": "Please select an audio file."}), 400

    if not _is_allowed_audio(original_name):
        allowed_list = ", ".join(f".{ext}" for ext in sorted(ALLOWED_EXTENSIONS))
        return (
            jsonify({"error": f"Unsupported file format. Allowed formats: {allowed_list}."}),
            400,
        )

    model_size = request.form.get("model_size", "base").strip().lower()
    if model_size not in ALLOWED_MODELS:
        model_size = "base"

    language_key = request.form.get("language", "auto").strip().lower()
    if language_key not in LANGUAGE_MAP:
        language_key = "auto"
    language_arg = LANGUAGE_MAP[language_key]

    include_timestamps = request.form.get("include_timestamps", "false").lower() in {
        "true",
        "1",
        "yes",
        "on",
    }

    safe_original = secure_filename(original_name) or "audio.wav"
    temp_audio_path = _safe_temp_path(f"{uuid.uuid4().hex}_{safe_original}")

    try:
        audio_file.save(str(temp_audio_path))
        model = _get_whisper_model(model_size)

        transcribe_kwargs = {
            "fp16": DEVICE == "cuda",
            "verbose": False,
        }
        if language_arg is not None:
            transcribe_kwargs["language"] = language_arg

        started = time.perf_counter()
        result = model.transcribe(str(temp_audio_path), **transcribe_kwargs)
        elapsed_seconds = round(time.perf_counter() - started, 2)

        raw_segments = result.get("segments") or []
        detected_code = result.get("language") or language_arg
        detected_language = _format_language_name(detected_code)

        formatted_segments = []
        for seg in raw_segments:
            seg_text = str(seg.get("text", "")).strip()
            if not seg_text:
                continue
            start_s = float(seg.get("start", 0.0))
            end_s = float(seg.get("end", 0.0))
            formatted_segments.append(
                {
                    "start": round(start_s, 2),
                    "end": round(end_s, 2),
                    "timestamp": _format_timestamp(start_s),
                    "text": seg_text,
                }
            )

        if include_timestamps and formatted_segments:
            transcript_text = "\n".join(
                f"[{seg['timestamp']}] {seg['text']}" for seg in formatted_segments
            )
        elif formatted_segments:
            transcript_text = _group_segments_into_paragraphs(raw_segments)
        else:
            transcript_text = str(result.get("text", "")).strip()

        duration_seconds = (
            round(float(raw_segments[-1].get("end", 0.0)), 1) if raw_segments else 0.0
        )
        word_count = len([w for w in transcript_text.split() if w.strip()])

        return jsonify(
            {
                "transcript": transcript_text,
                "detected_language": detected_language,
                "language_code": detected_code or "unknown",
                "model_size": model_size,
                "filename": safe_original,
                "include_timestamps": include_timestamps,
                "duration_seconds": duration_seconds,
                "processing_seconds": elapsed_seconds,
                "word_count": word_count,
                "device": DEVICE.upper(),
                "segments": formatted_segments,
            }
        )
    except Exception as exc:
        return jsonify({"error": f"Transcription failed: {exc}"}), 500
    finally:
        try:
            temp_audio_path.unlink(missing_ok=True)
        except OSError:
            pass


@app.route("/export-docx", methods=["POST"])
def export_docx():
    payload = request.get_json(silent=True) or {}
    transcript = str(payload.get("transcript", "")).strip()
    if not transcript:
        return jsonify({"error": "Transcript is empty. Nothing to export."}), 400

    raw_filename = str(payload.get("filename", "audio_transcript.wav")).strip()
    safe_source_name = secure_filename(raw_filename) or "audio_transcript"
    detected_language = str(payload.get("detected_language", "Auto-Detected"))[:60]
    model_size = str(payload.get("model_size", "base")).strip().lower()
    if model_size not in ALLOWED_MODELS:
        model_size = "base"
    include_timestamps = bool(payload.get("include_timestamps", False))

    try:
        docx_path = _build_docx_report(
            transcript=transcript,
            source_filename=safe_source_name,
            detected_language=detected_language,
            model_size=model_size,
            include_timestamps=include_timestamps,
        )
    except Exception as exc:
        return jsonify({"error": f"Failed to generate Word document: {exc}"}), 500

    stem = Path(safe_source_name).stem or "transcript"
    download_name = f"{secure_filename(stem) or 'transcript'}_transcript.docx"

    @after_this_request
    def _remove_docx(response):
        try:
            docx_path.unlink(missing_ok=True)
        except OSError:
            pass
        return response

    return send_file(
        str(docx_path),
        as_attachment=True,
        download_name=download_name,
        mimetype="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    py_ver = f"{sys.version_info[0]}.{sys.version_info[1]}"
    print("=" * 60)
    print("  AUDIO // CORE  —  Local Offline Whisper Transcription")
    print(f"  Python Version : {py_ver}")
    print(f"  Compute Device : {DEVICE.upper()}" + (f" ({GPU_NAME})" if GPU_NAME else ""))
    print(f"  FFmpeg Status  : {'OK' if shutil.which('ffmpeg') else 'NOT FOUND'}")
    print("  Open in Browser: http://127.0.0.1:5000")
    print("=" * 60)
    app.run(host="127.0.0.1", port=5000, debug=False)
