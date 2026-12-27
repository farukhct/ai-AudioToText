"""
AUDIO // CORE — Transcript Archive & History plugin for Mark LVIII.

Auto-discovered by core/plugin_loader.py.
Uses core.undo.push_undo for single-entry deletions and core.confirm.request
for clearing the entire transcript archive (matching Mark LVIII's safety rules).
"""
from __future__ import annotations

from core import confirm as confirm_gate
from core import undo as undo_stack
from plugins._audio_core_utils import (
    build_docx_report,
    load_history,
    safe_log,
    safe_show_content,
    save_history,
)

PLUGIN = {
    "name": "audio_core_history",
    "description": (
        "List, view, re-export to Word (.docx), delete, or clear saved AUDIO // CORE "
        "transcript history entries stored locally in memory/audio_core_history.json."
    ),
    "parameters": {
        "type": "OBJECT",
        "properties": {
            "action": {
                "type": "STRING",
                "description": "One of: list (default), view, export_docx, delete, clear.",
            },
            "entry_id": {
                "type": "STRING",
                "description": "Transcript ID for view, export_docx, or delete (defaults to latest).",
            },
            "limit": {
                "type": "INTEGER",
                "description": "Maximum number of entries to show when listing (default 10).",
            },
        },
        "required": [],
    },
    "tier": "extra",
    "brief": "Browse, export, or manage saved audio transcripts.",
}


def run(parameters: dict, player=None, session_memory=None) -> str:
    try:
        action = str(parameters.get("action") or "list").strip().lower()
        entry_id = str(parameters.get("entry_id") or "").strip()
        items = load_history()

        if action == "list":
            if not items:
                return "Your AUDIO // CORE transcript archive is currently empty."
            limit = max(1, min(30, int(parameters.get("limit") or 10)))
            lines = [
                f"[{r['id']}] {r['filename']}  —  {r['word_count']:,} words "
                f"({r['detected_language']}, {r['created_at']})"
                for r in items[:limit]
            ]
            safe_show_content(player, "AUDIO // CORE — Transcript Archive", "\n".join(lines))
            return f"Showing {min(limit, len(items))} of {len(items)} saved transcript(s)."

        if action == "clear":
            if not items:
                return "The transcript archive is already empty."
            snapshot = list(items)

            def _do_clear() -> str:
                save_history([])
                undo_stack.push_undo(
                    "clear AUDIO // CORE transcript archive",
                    lambda: (save_history(snapshot) or "Restored transcript archive."),
                )
                safe_log(player, "AUDIO // CORE: Cleared transcript archive.")
                return f"Cleared {len(snapshot)} saved transcript(s)."

            return confirm_gate.request(
                key="audio_core_clear_history",
                title="Clear transcript archive",
                detail=f"Remove all {len(items)} saved AUDIO // CORE transcript(s)?",
                run=_do_clear,
            )

        # Actions targeting a single entry (default to most recent)
        if not items:
            return "No saved transcripts found yet."
        target = next((r for r in items if r.get("id") == entry_id), None) if entry_id else items[0]
        if target is None:
            return f"Could not find transcript entry '{entry_id}'."

        if action == "view":
            safe_show_content(
                player,
                f"Transcript — {target['filename']} [{target['id']}]",
                target.get("transcript", ""),
            )
            return f"Displayed transcript for {target['filename']}."

        if action == "export_docx":
            out_path = build_docx_report(
                transcript=target.get("transcript", ""),
                source_filename=target.get("filename", "transcript.wav"),
                detected_language=target.get("detected_language", "Auto-Detected"),
                model_size=target.get("model_size", "base"),
                include_timestamps=bool(target.get("include_timestamps", False)),
            )
            safe_log(player, f"AUDIO // CORE: Exported Word report to {out_path}")
            return f"Exported {target['filename']} to Word document {out_path.name}."

        if action == "delete":
            remaining = [r for r in items if r.get("id") != target.get("id")]
            snapshot = list(items)
            save_history(remaining)
            undo_stack.push_undo(
                f"delete transcript {target['filename']}",
                lambda: (save_history(snapshot) or f"Restored {target['filename']}."),
            )
            return f"Deleted transcript {target['filename']}. Say undo to restore it."

        return f"Unknown action '{action}'. Use list, view, export_docx, delete, or clear."
    except Exception as exc:
        return f"AUDIO // CORE history error: {exc}"
