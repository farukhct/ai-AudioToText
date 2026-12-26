import { ArrowUpRight, Copy, Download, History, Trash2 } from "lucide-react";
import type { TranscriptRecord } from "../types";

interface HistoryViewProps {
  records: TranscriptRecord[];
  onLoadRecord: (record: TranscriptRecord) => void;
  onCopyRecord: (record: TranscriptRecord) => void;
  onExportRecordDocx: (record: TranscriptRecord) => void;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryView({
  records,
  onLoadRecord,
  onCopyRecord,
  onExportRecordDocx,
  onDeleteRecord,
  onClearAll,
}: HistoryViewProps) {
  return (
    <section className="hud-panel hud-panel-chamfer p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#00f0ff]/25 pb-3">
        <div>
          <h2 className="font-display text-base font-bold tracking-[0.14em] text-white hud-text-glow flex items-center gap-2">
            <History className="w-4 h-4 text-[#00f0ff]" />
            LOCAL TRANSCRIPT ARCHIVE
          </h2>
          <p className="font-hud-mono text-xs text-[#7ab6cc] mt-1">
            <span>{`Saved in this browser only (${records.length} ${records.length === 1 ? "entry" : "entries"}).`}</span>
          </p>
        </div>

        {records.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="hud-btn-cut px-4 py-2 border border-red-500/60 bg-red-950/35 text-red-200 font-display text-[11px] font-bold tracking-[0.12em] uppercase hover:bg-red-900/40 transition-colors whitespace-nowrap"
          >
            CLEAR ARCHIVE
          </button>
        )}
      </div>

      {records.length === 0 ? (
        <div className="py-16 text-center border border-dashed border-[#00f0ff]/25 bg-[#020814]/55 space-y-2">
          <p className="font-display text-sm tracking-[0.14em] text-[#9bd6ea]">
            NO SAVED TRANSCRIPTS YET
          </p>
          <p className="font-hud-mono text-xs text-[#6faec4]">
            Completed transcriptions from the Command Center appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {records.map((record) => (
            <article
              key={record.id}
              className="border border-[#00f0ff]/28 bg-[#020814]/75 p-4 flex flex-col gap-3 hover:border-[#00f0ff]/60 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-xs font-bold tracking-[0.12em] text-white truncate">
                    {record.filename}
                  </h3>
                  <p className="font-hud-mono text-[11px] text-[#7ab6cc] mt-0.5">
                    {new Date(record.createdAt).toLocaleString()} · {record.detectedLanguage} ·{" "}
                    {record.modelSize.toUpperCase()} · {record.wordCount} words
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteRecord(record.id)}
                  className="p-1.5 text-[#7ab6cc] hover:text-red-300 transition-colors shrink-0"
                  aria-label={`Delete ${record.filename}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <p className="font-hud-mono text-xs text-[#ccefff] line-clamp-3 leading-relaxed bg-[#01050d] border border-[#00f0ff]/15 p-2.5">
                {record.transcript}
              </p>

              <div className="mt-auto flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onLoadRecord(record)}
                  className="hud-btn-cut px-3 py-1.5 border border-[#00f0ff]/55 bg-[#00f0ff]/12 text-[#00f0ff] font-display text-[10px] font-bold tracking-[0.12em] uppercase flex items-center gap-1 hover:bg-[#00f0ff]/22 transition-colors whitespace-nowrap"
                >
                  <span className="inline-flex items-center shrink-0">
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                  <span>OPEN</span>
                </button>
                <button
                  type="button"
                  onClick={() => onCopyRecord(record)}
                  className="hud-btn-cut px-3 py-1.5 border border-[#00f0ff]/35 bg-[#020814] text-[#dff6ff] font-display text-[10px] font-bold tracking-[0.12em] uppercase flex items-center gap-1 hover:border-[#00f0ff] transition-colors whitespace-nowrap"
                >
                  <span className="inline-flex items-center shrink-0">
                    <Copy className="w-3.5 h-3.5" />
                  </span>
                  <span>COPY</span>
                </button>
                <button
                  type="button"
                  onClick={() => onExportRecordDocx(record)}
                  className="hud-btn-cut px-3 py-1.5 border border-[#00f0ff]/35 bg-[#020814] text-[#dff6ff] font-display text-[10px] font-bold tracking-[0.12em] uppercase flex items-center gap-1 hover:border-[#00f0ff] transition-colors whitespace-nowrap"
                >
                  <span className="inline-flex items-center shrink-0">
                    <Download className="w-3.5 h-3.5" />
                  </span>
                  <span>.DOCX</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
