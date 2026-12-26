import { useState } from "react";
import { Check, Copy, Cpu, Download, FolderTree, Terminal } from "lucide-react";

type OsKey = "windows" | "macos" | "linux";

interface InstallGuideViewProps {
  onDownloadZip: () => void;
  downloadingZip: boolean;
}

const FFMPEG_CMDS: Record<OsKey, string> = {
  windows: "winget install Gyan.FFmpeg",
  macos: "brew install ffmpeg",
  linux: "sudo apt update && sudo apt install -y ffmpeg",
};

const VENV_CMDS: Record<OsKey, string> = {
  windows: `python -m venv .venv\n.venv\\Scripts\\activate\npip install -r requirements.txt`,
  macos: `python3 -m venv .venv\nsource .venv/bin/activate\npip install -r requirements.txt`,
  linux: `python3 -m venv .venv\nsource .venv/bin/activate\npip install -r requirements.txt`,
};

const RUN_CMDS: Record<OsKey, string> = {
  windows: "python app.py",
  macos: "python3 app.py",
  linux: "python3 app.py",
};

export function InstallGuideView({ onDownloadZip, downloadingZip }: InstallGuideViewProps) {
  const [os, setOs] = useState<OsKey>("windows");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyCommand = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-4">
      {/* Main 3-Step Guide */}
      <section className="hud-panel hud-panel-chamfer p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#00f0ff]/25 pb-3">
          <div>
            <h2 className="font-display text-base font-bold tracking-[0.14em] text-white hud-text-glow">
              3-STEP LOCAL INSTALLATION
            </h2>
            <p className="font-hud-mono text-xs text-[#7ab6cc] mt-1">
              Run completely offline on Python 3.10+ with Flask, OpenAI Whisper, and python-docx.
            </p>
          </div>

          {/* OS Selector */}
          <div className="flex items-center gap-1 p-1 bg-[#020814] border border-[#00f0ff]/30">
            {(["windows", "macos", "linux"] as OsKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setOs(key)}
                className={`px-3 py-1.5 font-display text-[11px] font-bold tracking-[0.12em] uppercase transition-colors whitespace-nowrap ${
                  os === key
                    ? "bg-[#00f0ff] text-[#021020]"
                    : "text-[#8bcce0] hover:text-white"
                }`}
              >
                {key === "macos" ? "macOS" : key}
              </button>
            ))}
          </div>
        </div>

        {/* Step 1 */}
        <div className="border border-[#00f0ff]/25 bg-[#020814]/65 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-xs font-bold tracking-[0.15em] text-[#00f0ff] uppercase flex items-center gap-2">
              <Terminal className="w-4 h-4" />
              01. Install FFmpeg
            </h3>
            <span className="font-hud-mono text-xs text-[#7ab6cc]">Required for audio decoding</span>
          </div>
          <div className="flex items-center justify-between gap-3 bg-[#01050d] border border-[#00f0ff]/20 px-3.5 py-2.5">
            <code className="font-hud-mono text-sm text-white overflow-x-auto">
              {FFMPEG_CMDS[os]}
            </code>
            <button
              type="button"
              onClick={() => copyCommand("ffmpeg", FFMPEG_CMDS[os])}
              className="shrink-0 p-1.5 border border-[#00f0ff]/35 text-[#00f0ff] hover:bg-[#00f0ff]/15 transition-colors"
              aria-label="Copy FFmpeg install command"
            >
              <span className="inline-flex items-center">
                {copiedId === "ffmpeg" ? <Check key="ff-check" className="w-4 h-4" /> : <Copy key="ff-copy" className="w-4 h-4" />}
              </span>
            </button>
          </div>
        </div>

        {/* Step 2 */}
        <div className="border border-[#00f0ff]/25 bg-[#020814]/65 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-xs font-bold tracking-[0.15em] text-[#00f0ff] uppercase flex items-center gap-2">
              <Terminal className="w-4 h-4" />
              02. Install Python Packages
            </h3>
            <span className="font-hud-mono text-xs text-[#7ab6cc]">Inside extracted audio-core/ folder</span>
          </div>
          <div className="flex items-start justify-between gap-3 bg-[#01050d] border border-[#00f0ff]/20 px-3.5 py-2.5">
            <pre className="font-hud-mono text-sm text-white overflow-x-auto leading-relaxed">
              <code>{VENV_CMDS[os]}</code>
            </pre>
            <button
              type="button"
              onClick={() => copyCommand("venv", VENV_CMDS[os])}
              className="shrink-0 p-1.5 border border-[#00f0ff]/35 text-[#00f0ff] hover:bg-[#00f0ff]/15 transition-colors"
              aria-label="Copy Python install commands"
            >
              <span className="inline-flex items-center">
                {copiedId === "venv" ? <Check key="vn-check" className="w-4 h-4" /> : <Copy key="vn-copy" className="w-4 h-4" />}
              </span>
            </button>
          </div>
        </div>

        {/* Step 3 */}
        <div className="border border-[#00f0ff]/25 bg-[#020814]/65 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-xs font-bold tracking-[0.15em] text-[#00f0ff] uppercase flex items-center gap-2">
              <Terminal className="w-4 h-4" />
              03. Run &amp; Open Local HUD
            </h3>
            <span className="font-hud-mono text-xs text-emerald-300">http://127.0.0.1:5000</span>
          </div>
          <div className="flex items-center justify-between gap-3 bg-[#01050d] border border-[#00f0ff]/20 px-3.5 py-2.5">
            <code className="font-hud-mono text-sm text-white">{RUN_CMDS[os]}</code>
            <button
              type="button"
              onClick={() => copyCommand("run", RUN_CMDS[os])}
              className="shrink-0 p-1.5 border border-[#00f0ff]/35 text-[#00f0ff] hover:bg-[#00f0ff]/15 transition-colors"
              aria-label="Copy run command"
            >
              <span className="inline-flex items-center">
                {copiedId === "run" ? <Check key="rn-check" className="w-4 h-4" /> : <Copy key="rn-copy" className="w-4 h-4" />}
              </span>
            </button>
          </div>
          <p className="font-hud-mono text-xs text-[#8bcce0]">
            Then open <span className="text-[#00f0ff]">http://127.0.0.1:5000</span> in your browser.
            On the first transcription, Whisper automatically downloads the chosen model weights
            (tiny, base, or small) for offline reuse.
          </p>
        </div>
      </section>

      {/* Right Column: Structure & Hardware Notes */}
      <aside className="flex flex-col gap-4">
        <div className="hud-panel hud-panel-chamfer p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-[#00f0ff]/25 pb-2.5 font-display text-xs font-bold tracking-[0.15em] text-[#00f0ff] uppercase">
            <FolderTree className="w-4 h-4" />
            Folder Structure
          </div>
          <pre className="font-hud-mono text-xs leading-6 text-[#ccefff] bg-[#020814]/85 border border-[#00f0ff]/20 p-3">
{`audio-core/
├── app.py
├── requirements.txt
├── README.md
├── templates/
│   └── index.html
└── temp/  (auto-cleaned)`}
          </pre>
          <button
            type="button"
            onClick={onDownloadZip}
            disabled={downloadingZip}
            className="hud-btn-cut w-full py-3 px-4 bg-gradient-to-r from-[#0097b2] via-[#00f0ff] to-[#0097b2] text-[#031224] font-display text-xs font-bold tracking-[0.14em] uppercase flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(0,240,255,0.4)] hover:brightness-110 transition-all disabled:opacity-60 whitespace-nowrap"
          >
            <span className="inline-flex items-center shrink-0">
              <Download className="w-4 h-4" />
            </span>
            <span>{downloadingZip ? "PACKAGING ZIP..." : "DOWNLOAD PYTHON KIT"}</span>
          </button>
        </div>

        <div className="hud-panel hud-panel-chamfer p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-[#00f0ff]/25 pb-2.5 font-display text-xs font-bold tracking-[0.15em] text-[#00f0ff] uppercase">
            <Cpu className="w-4 h-4" />
            Hardware Notes
          </div>
          <ul className="space-y-2.5 font-hud-mono text-xs text-[#9ed4e6]">
            <li>
              <strong className="text-white block">Automatic GPU / CUDA</strong>
              Detects NVIDIA CUDA automatically and uses FP16 acceleration when available; falls back safely to CPU.
            </li>
            <li>
              <strong className="text-white block">Offline Font Fallbacks</strong>
              Orbitron and Share Tech Mono load when online and gracefully fall back to local system sans/monospace fonts offline.
            </li>
            <li>
              <strong className="text-white block">Stateless Privacy</strong>
              Uploaded audio and generated .docx files are written with secure random prefixes inside temp/ and deleted automatically.
            </li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
