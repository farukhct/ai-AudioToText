import { useEffect, useState } from "react";
import { Check, Copy, Download, FileCode2, FileText, FolderOpen } from "lucide-react";
import { apiFetch, readJsonResponse } from "../lib/http";
import { getBundledPythonKitFiles } from "../lib/pythonKitBundle";
import type { PythonKitFile } from "../types";

interface PythonKitViewProps {
  onDownloadZip: () => void;
  downloadingZip: boolean;
}

export function PythonKitView({ onDownloadZip, downloadingZip }: PythonKitViewProps) {
  const [files, setFiles] = useState<PythonKitFile[]>(() => getBundledPythonKitFiles());
  const [selectedPath, setSelectedPath] = useState<string>("app.py");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch("/api/python-kit/files")
      .then(async (res) => {
        const data = await readJsonResponse<{ files?: PythonKitFile[]; error?: string }>(
          res,
          "Could not load Python bundle."
        );
        if (!res.ok) throw new Error(data.error || "Could not load Python bundle.");
        return data.files || [];
      })
      .then((list) => {
        if (!active || list.length === 0) return;
        setFiles(list);
        setSelectedPath((prev) => (list.some((f) => f.path === prev) ? prev : list[0].path));
        setError(null);
      })
      .catch(() => {
        // Keep the bundled real python_bundle source files loaded cleanly
        if (!active) return;
        setError(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentFile = files.find((f) => f.path === selectedPath) || files[0];

  const handleCopy = async () => {
    if (!currentFile) return;
    try {
      await navigator.clipboard.writeText(currentFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadSingle = () => {
    if (!currentFile) return;
    const blob = new Blob([currentFile.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = currentFile.label.split("/").pop() || "file.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-4">
      {/* Left Sidebar: Folder Structure */}
      <aside className="hud-panel hud-panel-chamfer p-4 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-[#00f0ff]/25 pb-2.5">
          <span className="font-display text-xs font-bold tracking-[0.16em] text-[#00f0ff] uppercase flex items-center gap-2">
            <FolderOpen className="w-4 h-4" />
            audio-core/
          </span>
          <span className="font-hud-mono text-xs text-[#7ab6cc]">{files.length} files</span>
        </div>

        <button
          type="button"
          onClick={onDownloadZip}
          disabled={downloadingZip}
          className="hud-btn-cut w-full py-3 px-4 bg-gradient-to-r from-[#0097b2] via-[#00f0ff] to-[#0097b2] text-[#031224] font-display text-xs font-bold tracking-[0.14em] uppercase flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(0,240,255,0.4)] hover:brightness-110 transition-all disabled:opacity-60 whitespace-nowrap"
        >
          <span className="inline-flex items-center shrink-0">
            <Download className="w-4 h-4 shrink-0" />
          </span>
          <span>{downloadingZip ? "PACKAGING ZIP..." : "DOWNLOAD .ZIP KIT"}</span>
        </button>

        {loading && (
          <div className="font-hud-mono text-xs text-[#7ab6cc] py-4 text-center">
            Loading bundle source files...
          </div>
        )}

        {error && (
          <div className="border border-red-500/50 bg-red-950/40 text-red-200 p-3 font-hud-mono text-xs">
            {error}
          </div>
        )}

        <nav className="flex flex-col gap-2" aria-label="Python kit files">
          {files.map((file) => {
            const isSelected = file.path === currentFile?.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`w-full text-left px-3 py-2.5 border transition-colors flex items-center justify-between gap-2 ${
                  isSelected
                    ? "border-[#00f0ff] bg-[#00f0ff]/15 text-white shadow-[inset_0_0_14px_rgba(0,240,255,0.16)]"
                    : "border-[#00f0ff]/20 bg-[#020814]/60 text-[#9ad5e8] hover:border-[#00f0ff]/50 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {file.language === "python" || file.language === "html" ? (
                    <FileCode2 className="w-4 h-4 text-[#00f0ff] shrink-0" />
                  ) : (
                    <FileText className="w-4 h-4 text-[#7ab6cc] shrink-0" />
                  )}
                  <span className="font-hud-mono text-xs truncate">{file.label}</span>
                </span>
                <span className="font-hud-mono text-[11px] text-[#6faec4] shrink-0">
                  {file.lines}L
                </span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-[#00f0ff]/20 pt-3 font-hud-mono text-xs text-[#7ab6cc] space-y-1.5">
          <div className="flex justify-between">
            <span>Backend</span>
            <span className="text-white">Flask 3.x</span>
          </div>
          <div className="flex justify-between">
            <span>Model Engine</span>
            <span className="text-white">openai-whisper</span>
          </div>
          <div className="flex justify-between">
            <span>Word Export</span>
            <span className="text-white">python-docx</span>
          </div>
          <div className="flex justify-between">
            <span>Compute</span>
            <span className="text-emerald-300">CUDA / CPU Auto</span>
          </div>
        </div>
      </aside>

      {/* Right Code Viewer */}
      <section className="hud-panel hud-panel-chamfer p-4 flex flex-col min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#00f0ff]/25 pb-3 mb-3">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold tracking-[0.14em] text-white truncate">
              {currentFile ? currentFile.label : "SOURCE INSPECTOR"}
            </h2>
            {currentFile && (
              <p className="font-hud-mono text-xs text-[#7ab6cc] mt-0.5">
                {currentFile.lines} lines · {(currentFile.sizeBytes / 1024).toFixed(1)} KB ·{" "}
                {currentFile.language.toUpperCase()}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!currentFile}
              className="hud-btn-cut px-3.5 py-2 border border-[#00f0ff]/45 bg-[#00f0ff]/10 text-[#00f0ff] font-display text-[11px] font-bold tracking-[0.12em] uppercase flex items-center gap-1.5 hover:bg-[#00f0ff]/20 transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              <span className="inline-flex items-center shrink-0">
                {copied ? <Check key="ic-check" className="w-3.5 h-3.5" /> : <Copy key="ic-copy" className="w-3.5 h-3.5" />}
              </span>
              <span>{copied ? "COPIED" : "COPY FILE"}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSingle}
              disabled={!currentFile}
              className="hud-btn-cut px-3.5 py-2 border border-[#00f0ff]/45 bg-[#020814]/80 text-[#dff6ff] font-display text-[11px] font-bold tracking-[0.12em] uppercase flex items-center gap-1.5 hover:border-[#00f0ff] transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              <span className="inline-flex items-center shrink-0">
                <Download className="w-3.5 h-3.5" />
              </span>
              <span>SAVE FILE</span>
            </button>
          </div>
        </div>

        <div className="relative flex-1 min-h-[460px] max-h-[620px] overflow-auto border border-[#00f0ff]/25 bg-[#020814]/90 p-4">
          {currentFile ? (
            <pre className="font-hud-mono text-[12.5px] leading-relaxed text-[#d4f3ff] whitespace-pre">
              <code>{currentFile.content}</code>
            </pre>
          ) : (
            <div className="h-full flex items-center justify-center font-hud-mono text-sm text-[#7ab6cc]">
              {loading ? "Reading Python bundle..." : "Select a file from the left panel."}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
