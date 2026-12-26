import { Mic, Upload } from "lucide-react";

interface ArcReactorCoreProps {
  busy: boolean;
  recording: boolean;
  hasFile: boolean;
  isDragOver: boolean;
  filename?: string;
  fileSizeLabel?: string;
  onTriggerUpload: () => void;
}

export function ArcReactorCore({
  busy,
  recording,
  hasFile,
  isDragOver,
  filename,
  fileSizeLabel,
  onTriggerUpload,
}: ArcReactorCoreProps) {
  const statusText = busy
    ? "DECODING AUDIO"
    : recording
    ? "RECORDING MIC"
    : hasFile
    ? "AUDIO LOADED"
    : "DROP AUDIO HERE";

  return (
    <button
      type="button"
      onClick={onTriggerUpload}
      className={`group relative w-full flex flex-col items-center justify-center py-5 px-4 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] ${
        isDragOver ? "scale-[1.01]" : ""
      }`}
      aria-label="Upload or replace audio file"
    >
      {/* Orbital Core Sphere */}
      <div className="relative w-[178px] h-[178px] flex items-center justify-center">
        {/* Ambient Back Halo */}
        <div
          className={`absolute inset-0 rounded-full blur-2xl transition-opacity duration-300 ${
            recording
              ? "bg-red-500/25 opacity-100"
              : busy
              ? "bg-[#00f0ff]/40 opacity-100"
              : isDragOver
              ? "bg-[#00f0ff]/35 opacity-100"
              : "bg-[#00b8d9]/22 opacity-80 group-hover:opacity-100"
          }`}
        />

        {/* Tilted Amber Orbit Ring (echoing the reference image) */}
        <svg
          viewBox="0 0 220 220"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <ellipse
            cx="110"
            cy="110"
            rx="98"
            ry="34"
            fill="none"
            stroke="rgba(245, 158, 11, 0.58)"
            strokeWidth="1.4"
            transform="rotate(-24 110 110)"
          />
          <ellipse
            cx="110"
            cy="110"
            rx="98"
            ry="34"
            fill="none"
            stroke="rgba(0, 240, 255, 0.45)"
            strokeWidth="1.2"
            strokeDasharray="6 6"
            transform="rotate(28 110 110)"
          />
        </svg>

        {/* Outer Rotating Segmented Ring */}
        <div
          className={`absolute inset-2 rounded-full border-2 border-[#00f0ff]/30 border-t-[#00f0ff] border-r-[#00f0ff]/80 shadow-[0_0_24px_rgba(0,240,255,0.3)] ${
            busy ? "animate-hud-spin-fast" : "animate-hud-spin"
          }`}
        />

        {/* Middle Dashed Ring */}
        <div
          className={`absolute inset-5 rounded-full border border-dashed ${
            recording ? "border-red-400/70" : "border-[#00f0ff]/55"
          } ${busy || recording ? "animate-hud-spin-rev-fast" : "animate-hud-spin-rev"}`}
        />

        {/* Inner Core Disc */}
        <div
          className={`relative w-[108px] h-[108px] rounded-full border flex flex-col items-center justify-center gap-1 text-center px-2 transition-colors ${
            recording
              ? "bg-red-950/70 border-red-400 shadow-[0_0_28px_rgba(239,68,68,0.5),inset_0_0_20px_rgba(239,68,68,0.35)]"
              : "bg-[radial-gradient(circle_at_center,rgba(0,240,255,0.28)_0%,rgba(4,22,48,0.92)_72%)] border-[#00f0ff]/85 shadow-[0_0_28px_rgba(0,240,255,0.4),inset_0_0_20px_rgba(0,240,255,0.24)]"
          }`}
        >
          <span className="inline-flex items-center justify-center shrink-0">
            {recording ? (
              <Mic key="icon-mic" className="w-6 h-6 text-red-300" />
            ) : (
              <Upload key="icon-upload" className="w-6 h-6 text-[#00f0ff] group-hover:translate-y-[-1px] transition-transform" />
            )}
          </span>
          <span className="font-display text-[10px] font-bold tracking-[0.14em] text-white leading-tight">
            {hasFile ? "READY" : "AUDIO CORE"}
          </span>
          <span className="font-hud-mono text-[9px] tracking-[0.12em] text-[#8be8ff]">
            {busy ? "ACTIVE" : recording ? "LIVE" : "UPLOAD"}
          </span>
        </div>
      </div>

      {/* Caption */}
      <div className="mt-3 text-center max-w-md">
        <div className="font-display text-sm font-bold tracking-[0.14em] text-white hud-text-glow">
          {statusText}
        </div>
        {hasFile && filename ? (
          <p key="caption-file" className="mt-1 font-hud-mono text-xs text-[#7ceeff] truncate max-w-[360px]">
            <span>{filename}</span>
            {fileSizeLabel ? <span>{` · ${fileSizeLabel}`}</span> : null}
          </p>
        ) : (
          <p key="caption-empty" className="mt-1 font-hud-mono text-xs text-[#79b7cc]">
            Drag and drop or click to select .mp3, .wav, .m4a, .ogg, .flac, .mp4, or .webm
          </p>
        )}
      </div>
    </button>
  );
}
