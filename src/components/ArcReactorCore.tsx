import { useState } from "react";
import { Mic, Volume2 } from "lucide-react";
import type { LookCenterStyle } from "../types";

interface ArcReactorCoreProps {
  busy: boolean;
  progress?: number;
  recording: boolean;
  speaking?: boolean;
  stopped?: boolean;
  hasFile: boolean;
  isDragOver: boolean;
  filename?: string;
  fileSizeLabel?: string;
  onTriggerUpload: () => void;
  compact?: boolean;
  centerStyle?: LookCenterStyle;
  parallax?: boolean;
  assistantLabel?: string;
  cpuLabel?: string;
  memoryPct?: number | null;
  storagePct?: number | null;
  healthPct?: number;
}

const BEARING_TICKS = Array.from({ length: 72 }, (_, i) => i * 5);

function arcStrokeDash(radius: number, percent: number, spanDeg = 110) {
  const clamped = Math.max(0, Math.min(100, percent));
  const circumference = 2 * Math.PI * radius;
  const maxArc = (spanDeg / 360) * circumference;
  return {
    full: `${maxArc} ${circumference}`,
    value: `${(maxArc * clamped) / 100} ${circumference}`,
  };
}

export function ArcReactorCore({
  busy,
  progress = 0,
  recording,
  speaking = false,
  stopped = false,
  hasFile,
  isDragOver,
  filename,
  fileSizeLabel,
  onTriggerUpload,
  compact = false,
  centerStyle = "arc",
  parallax = true,
  assistantLabel = "AUDIO // CORE",
  cpuLabel = "8C",
  memoryPct = null,
  storagePct = null,
  healthPct = 90,
}: ArcReactorCoreProps) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const clampedProgress = Math.max(0, Math.min(100, Math.round(progress)));
  const ringCircumference = 2 * Math.PI * 94;
  const ringOffset = ringCircumference * (1 - clampedProgress / 100);

  // Mark LVIII semantic core tint: green listening, amber speaking, red halted, theme cyan idle
  const coreColor = stopped
    ? "#ff3355"
    : recording
    ? "#00ff88"
    : speaking
    ? "#ffb547"
    : "var(--hud-cyan)";

  const subStatus = stopped
    ? "SYSTEM HALTED"
    : busy
    ? `DECODING ${clampedProgress}%`
    : recording
    ? "LISTENING"
    : speaking
    ? "SPEAKING"
    : hasFile
    ? "AUDIO READY"
    : "MARK LVIII";

  const captionLine = stopped
    ? "Press Resume Control to unlock"
    : hasFile && filename
    ? filename
    : "Click or drop audio to transcribe";

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!parallax) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setOffset({ x: nx * 10, y: ny * 8 });
  };

  const handleMouseLeave = () => {
    if (offset.x !== 0 || offset.y !== 0) setOffset({ x: 0, y: 0 });
  };

  const memVal = memoryPct ?? 42;
  const diskVal = storagePct ?? 12;
  const healthArc = arcStrokeDash(92, healthPct, 96);
  const memArc = arcStrokeDash(92, memVal, 96);
  const diskArc = arcStrokeDash(92, diskVal, 96);
  const memColor = memVal >= 85 ? "#ffb547" : "#00d4ff";
  const diskColor = diskVal >= 85 ? "#ffb547" : "#00ff88";

  const shortTitle = assistantLabel.split("//")[0].trim() || "AUDIO";

  if (centerStyle === "compact") {
    return (
      <button
        type="button"
        onClick={onTriggerUpload}
        className={`group relative w-full h-full flex flex-col items-center justify-center gap-2 py-2 px-3 transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hud-cyan)] ${
          isDragOver ? "scale-[1.02]" : ""
        }`}
        aria-label="Upload or replace audio file"
      >
        <div
          className="relative w-[176px] h-[176px] rounded-full flex items-center justify-center border"
          style={{
            borderColor: coreColor,
            boxShadow: `0 0 28px color-mix(in srgb, ${coreColor} 32%, transparent), inset 0 0 22px color-mix(in srgb, ${coreColor} 18%, transparent)`,
          }}
        >
          <svg
            viewBox="0 0 200 200"
            className={`absolute inset-0 w-full h-full pointer-events-none ${
              stopped ? "" : busy ? "animate-hud-spin-fast" : "animate-hud-spin"
            }`}
            aria-hidden="true"
          >
            <circle
              cx="100"
              cy="100"
              r="90"
              fill="none"
              stroke={coreColor}
              strokeWidth="1.5"
              strokeDasharray="12 10 4 10"
              opacity="0.7"
            />
            {busy && (
              <circle
                cx="100"
                cy="100"
                r="78"
                fill="none"
                stroke="#00ff88"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 78}
                strokeDashoffset={2 * Math.PI * 78 * (1 - clampedProgress / 100)}
                transform="rotate(-90 100 100)"
              />
            )}
          </svg>
          <div className="relative z-10 text-center px-3">
            <div className="font-display text-sm font-extrabold tracking-[0.18em] text-white hud-text-glow">
              {shortTitle}
            </div>
            <div
              className="mt-1 font-hud-mono text-[10px] tracking-[0.16em] tabular-nums"
              style={{ color: coreColor }}
            >
              {subStatus}
            </div>
          </div>
        </div>
        <p className="font-hud-mono text-[10px] text-[#7ceeff] truncate max-w-[260px]">
          {captionLine}
          {hasFile && fileSizeLabel && !stopped ? ` · ${fileSizeLabel}` : ""}
        </p>
      </button>
    );
  }

  if (centerStyle === "arc") {
    return (
      <button
        type="button"
        onClick={onTriggerUpload}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className={`group relative w-full h-full flex flex-col items-center justify-center transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hud-cyan)] ${
          isDragOver ? "scale-[1.02]" : ""
        } ${compact ? "py-1 px-1" : "py-3 px-3"}`}
        aria-label="Upload or replace audio file"
      >
        <div
          className={`relative flex items-center justify-center shrink-0 transition-transform duration-200 ease-out ${
            compact
              ? "w-[244px] h-[244px] 2xl:w-[292px] 2xl:h-[292px]"
              : "w-[244px] h-[244px]"
          }`}
          style={{
            transform: parallax
              ? `translate3d(${offset.x}px, ${offset.y}px, 0)`
              : undefined,
          }}
        >
          {/* Ambient radial glow */}
          <div
            aria-hidden="true"
            className="absolute inset-4 rounded-full blur-3xl opacity-70 pointer-events-none transition-opacity duration-300"
            style={{
              background: `radial-gradient(circle, color-mix(in srgb, ${coreColor} 42%, transparent) 0%, transparent 70%)`,
            }}
          />

          {/* Mark LVIII Bearing Scale + Segmented Arcs + Embedded Telemetry Arcs */}
          <svg
            viewBox="0 0 260 260"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            {/* Outer bearing ring ticks (every 5°) */}
            <g>
              {BEARING_TICKS.map((deg) => {
                const isMajor = deg % 30 === 0;
                const isMid = deg % 15 === 0;
                const rad = (deg * Math.PI) / 180;
                const rOut = 124;
                const rIn = isMajor ? 114 : isMid ? 118 : 121;
                const x1 = 130 + rIn * Math.cos(rad);
                const y1 = 130 + rIn * Math.sin(rad);
                const x2 = 130 + rOut * Math.cos(rad);
                const y2 = 130 + rOut * Math.sin(rad);
                return (
                  <line
                    key={deg}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={coreColor}
                    strokeOpacity={isMajor ? 0.72 : isMid ? 0.42 : 0.24}
                    strokeWidth={isMajor ? 1.5 : 0.85}
                  />
                );
              })}
            </g>

            {/* Cardinal degree markers */}
            <text x="130" y="13" textAnchor="middle" fill={coreColor} fillOpacity="0.65" fontSize="7" fontFamily="monospace">
              000
            </text>
            <text x="249" y="133" textAnchor="middle" fill={coreColor} fillOpacity="0.65" fontSize="7" fontFamily="monospace">
              090
            </text>
            <text x="130" y="253" textAnchor="middle" fill={coreColor} fillOpacity="0.65" fontSize="7" fontFamily="monospace">
              180
            </text>
            <text x="11" y="133" textAnchor="middle" fill={coreColor} fillOpacity="0.65" fontSize="7" fontFamily="monospace">
              270
            </text>

            {/* Radar sweep sector */}
            {!stopped && (
              <g className="animate-hud-radar" style={{ transformOrigin: "130px 130px" }}>
                <defs>
                  <linearGradient id="markRadarGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={coreColor} stopOpacity="0" />
                    <stop offset="100%" stopColor={coreColor} stopOpacity="0.28" />
                  </linearGradient>
                </defs>
                <path
                  d="M130,130 L130,22 A108,108 0 0,1 184,36.5 Z"
                  fill="url(#markRadarGrad)"
                />
                <line
                  x1="130"
                  y1="130"
                  x2="184"
                  y2="36.5"
                  stroke={coreColor}
                  strokeOpacity="0.6"
                  strokeWidth="1.2"
                />
              </g>
            )}

            {/* Turning outer segmented ring */}
            <circle
              cx="130"
              cy="130"
              r="107"
              fill="none"
              stroke={coreColor}
              strokeOpacity="0.45"
              strokeWidth="1.4"
              strokeDasharray="34 14 8 14"
              className={stopped ? "" : busy ? "animate-hud-spin-fast" : "animate-hud-spin"}
              style={{ transformOrigin: "130px 130px" }}
            />

            {/* Thick Arc 1: System Health (top arc) */}
            <circle
              cx="130"
              cy="130"
              r="92"
              fill="none"
              stroke="rgba(13,51,71,0.55)"
              strokeWidth="6"
              strokeDasharray={healthArc.full}
              transform="rotate(-138 130 130)"
            />
            <circle
              cx="130"
              cy="130"
              r="92"
              fill="none"
              stroke={stopped ? "#ff3355" : "#00d4ff"}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={healthArc.value}
              transform="rotate(-138 130 130)"
              className="transition-[stroke-dasharray] duration-300"
            />

            {/* Thick Arc 2: Memory (right-bottom arc) */}
            <circle
              cx="130"
              cy="130"
              r="92"
              fill="none"
              stroke="rgba(13,51,71,0.55)"
              strokeWidth="6"
              strokeDasharray={memArc.full}
              transform="rotate(-18 130 130)"
            />
            <circle
              cx="130"
              cy="130"
              r="92"
              fill="none"
              stroke={stopped ? "#ff3355" : memColor}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={memArc.value}
              transform="rotate(-18 130 130)"
              className="transition-[stroke-dasharray] duration-300"
            />

            {/* Thick Arc 3: Storage / Quota (left-bottom arc) */}
            <circle
              cx="130"
              cy="130"
              r="92"
              fill="none"
              stroke="rgba(13,51,71,0.55)"
              strokeWidth="6"
              strokeDasharray={diskArc.full}
              transform="rotate(102 130 130)"
            />
            <circle
              cx="130"
              cy="130"
              r="92"
              fill="none"
              stroke={stopped ? "#ff3355" : diskColor}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={diskArc.value}
              transform="rotate(102 130 130)"
              className="transition-[stroke-dasharray] duration-300"
            />

            {/* Embedded telemetry labels inside Arc Core */}
            <text x="130" y="54" textAnchor="middle" fill="#8ffcff" fontSize="8" fontFamily="monospace" fontWeight="700">
              {`SYS ${healthPct}%`}
            </text>
            <text x="193" y="176" textAnchor="middle" fill={memColor} fontSize="7.5" fontFamily="monospace" fontWeight="700">
              {`MEM ${memoryPct !== null ? `${memoryPct}%` : cpuLabel}`}
            </text>
            <text x="67" y="176" textAnchor="middle" fill={diskColor} fontSize="7.5" fontFamily="monospace" fontWeight="700">
              {`DSK ${storagePct !== null ? `${storagePct}%` : "LOC"}`}
            </text>

            {/* Reverse rotating dashed inner precision ring */}
            <circle
              cx="130"
              cy="130"
              r="76"
              fill="none"
              stroke={coreColor}
              strokeOpacity="0.62"
              strokeWidth="1.2"
              strokeDasharray="6 6 2 6"
              className={stopped ? "" : busy || recording ? "animate-hud-spin-rev-fast" : "animate-hud-spin-rev"}
              style={{ transformOrigin: "130px 130px" }}
            />

            {/* Live Decoding Progress Arc */}
            {busy && (
              <circle
                cx="130"
                cy="130"
                r="67"
                fill="none"
                stroke="#00ff88"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 67}
                strokeDashoffset={2 * Math.PI * 67 * (1 - clampedProgress / 100)}
                transform="rotate(-90 130 130)"
                className="transition-[stroke-dashoffset] duration-150 ease-out"
              />
            )}
          </svg>

          {/* Center Core Orb */}
          <div
            className="relative z-10 w-[124px] h-[124px] 2xl:w-[144px] 2xl:h-[144px] rounded-full border-2 flex flex-col items-center justify-center text-center overflow-hidden px-2"
            style={{
              borderColor: coreColor,
              background: `radial-gradient(circle at center, color-mix(in srgb, ${coreColor} 28%, #021420) 0%, #010b12 78%)`,
              boxShadow: `0 0 32px color-mix(in srgb, ${coreColor} 38%, transparent), inset 0 0 26px color-mix(in srgb, ${coreColor} 26%, transparent)`,
            }}
          >
            {/* Subtle reticle crosshairs */}
            <svg
              viewBox="0 0 120 120"
              className="absolute inset-0 w-full h-full pointer-events-none opacity-30"
              aria-hidden="true"
            >
              <line x1="60" y1="6" x2="60" y2="26" stroke={coreColor} strokeWidth="1" />
              <line x1="60" y1="94" x2="60" y2="114" stroke={coreColor} strokeWidth="1" />
              <line x1="6" y1="60" x2="26" y2="60" stroke={coreColor} strokeWidth="1" />
              <line x1="94" y1="60" x2="114" y2="60" stroke={coreColor} strokeWidth="1" />
              <circle cx="60" cy="60" r="46" fill="none" stroke={coreColor} strokeWidth="0.6" strokeDasharray="3 5" />
            </svg>

            {recording ? (
              <span key="arc-rec-ic" className="relative z-10 mb-0.5 inline-flex items-center">
                <Mic className="w-4 h-4 text-[#00ff88]" />
              </span>
            ) : speaking ? (
              <span key="arc-spk-ic" className="relative z-10 mb-0.5 inline-flex items-center">
                <Volume2 className="w-4 h-4 text-[#ffb547]" />
              </span>
            ) : null}

            <span className="relative z-10 font-display text-sm 2xl:text-base font-extrabold tracking-[0.16em] text-white hud-text-glow leading-none">
              {shortTitle}
            </span>
            <span className="relative z-10 mt-0.5 font-display text-[9.5px] font-bold tracking-[0.22em] text-[#8ffcff] leading-none">
              AI CORE
            </span>
            <span
              className="relative z-10 mt-1.5 font-hud-mono text-[9.5px] tracking-[0.14em] tabular-nums font-semibold"
              style={{ color: coreColor }}
            >
              {subStatus}
            </span>
          </div>
        </div>

        {/* File / Hint Caption */}
        <div className="mt-0.5 text-center max-w-[270px]">
          <p className="font-hud-mono text-[10px] text-[#7ceeff] truncate">
            <span>{captionLine}</span>
            {hasFile && fileSizeLabel && !stopped ? (
              <span>{` · ${fileSizeLabel}`}</span>
            ) : null}
          </p>
        </div>
      </button>
    );
  }

  // Classic Wireframe Reactor Globe mode
  return (
    <button
      type="button"
      onClick={onTriggerUpload}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`group relative w-full h-full flex flex-col items-center justify-center transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hud-cyan)] ${
        isDragOver ? "scale-[1.02]" : ""
      } ${compact ? "py-1 px-1" : "py-4 px-4"}`}
      aria-label="Upload or replace audio file"
    >
      <div
        className={`relative flex items-center justify-center shrink-0 transition-transform duration-200 ease-out ${
          compact
            ? "w-[228px] h-[228px] 2xl:w-[272px] 2xl:h-[272px]"
            : "w-[220px] h-[220px]"
        }`}
        style={{
          transform: parallax
            ? `translate3d(${offset.x}px, ${offset.y}px, 0)`
            : undefined,
        }}
      >
        <div
          className={`absolute inset-2 rounded-full blur-3xl transition-opacity duration-300 ${
            stopped
              ? "bg-red-600/25 opacity-95"
              : recording
              ? "bg-emerald-500/28 opacity-100"
              : speaking
              ? "bg-amber-500/30 opacity-100"
              : busy
              ? "bg-[#00d4ff]/42 opacity-100"
              : isDragOver
              ? "bg-[#00d4ff]/38 opacity-100"
              : "bg-[#00b8ff]/24 opacity-85 group-hover:opacity-100"
          }`}
        />

        <svg
          viewBox="0 0 240 240"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <circle
            cx="120"
            cy="120"
            r="112"
            fill="none"
            stroke={stopped ? "rgba(255,51,85,0.3)" : "rgba(0,212,255,0.22)"}
            strokeWidth="1"
            strokeDasharray="2 7"
          />

          {busy && (
            <circle
              cx="120"
              cy="120"
              r="94"
              fill="none"
              stroke="#00ff88"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 120 120)"
              className="transition-[stroke-dashoffset] duration-150 ease-out"
            />
          )}

          <ellipse
            cx="120"
            cy="120"
            rx="108"
            ry="38"
            fill="none"
            stroke={stopped ? "rgba(255,51,85,0.5)" : "rgba(255, 181, 71, 0.72)"}
            strokeWidth="1.8"
            transform="rotate(-24 120 120)"
          />
          <ellipse
            cx="120"
            cy="120"
            rx="104"
            ry="32"
            fill="none"
            stroke={stopped ? "rgba(255,100,120,0.35)" : "rgba(0, 212, 255, 0.65)"}
            strokeWidth="1.2"
            strokeDasharray="8 6"
            transform="rotate(26 120 120)"
          />
          <circle cx="32" cy="158" r="2.8" fill={stopped ? "#ff3355" : "#ffb547"} opacity="0.9" />
          <circle cx="206" cy="82" r="2.4" fill={stopped ? "#ff3355" : "#67e8f9"} opacity="0.9" />
        </svg>

        <div
          className={`absolute inset-4 rounded-full border shadow-[0_0_24px_rgba(0,212,255,0.28)] ${
            stopped
              ? "border-red-500/45 border-t-red-400"
              : busy
              ? "border-[#00d4ff]/40 border-t-[#00ff88] animate-hud-spin-fast"
              : "border-[#00d4ff]/40 border-t-[#00d4ff] border-r-[#00d4ff]/75 animate-hud-spin"
          }`}
        />

        <div
          className={`absolute inset-7 rounded-full border border-dashed ${
            stopped
              ? "border-red-400/65"
              : recording
              ? "border-emerald-400/65 animate-hud-spin-rev-fast"
              : speaking
              ? "border-amber-400/65 animate-hud-spin-rev-fast"
              : busy
              ? "border-[#00d4ff]/55 animate-hud-spin-rev-fast"
              : "border-[#00d4ff]/55 animate-hud-spin-rev"
          }`}
        />

        <div
          className={`relative rounded-full border flex flex-col items-center justify-center text-center overflow-hidden ${
            compact
              ? "w-[138px] h-[138px] 2xl:w-[162px] 2xl:h-[162px]"
              : "w-[138px] h-[138px]"
          }`}
          style={{
            borderColor: coreColor,
            background: `radial-gradient(circle at center, color-mix(in srgb, ${coreColor} 28%, #021420) 0%, #010b12 78%)`,
            boxShadow: `0 0 36px color-mix(in srgb, ${coreColor} 42%, transparent), inset 0 0 28px color-mix(in srgb, ${coreColor} 26%, transparent)`,
          }}
        >
          <svg
            viewBox="0 0 140 140"
            className={`absolute inset-0 w-full h-full pointer-events-none opacity-45 ${
              stopped ? "" : busy ? "animate-hud-spin-fast" : "animate-hud-spin"
            }`}
            aria-hidden="true"
          >
            <ellipse cx="70" cy="70" rx="66" ry="24" fill="none" stroke={coreColor} strokeWidth="0.9" />
            <ellipse cx="70" cy="70" rx="66" ry="44" fill="none" stroke={coreColor} strokeWidth="0.8" />
            <ellipse cx="70" cy="70" rx="26" ry="66" fill="none" stroke={coreColor} strokeWidth="0.9" />
            <ellipse cx="70" cy="70" rx="48" ry="66" fill="none" stroke={coreColor} strokeWidth="0.8" />
            <line x1="4" y1="70" x2="136" y2="70" stroke={coreColor} strokeWidth="0.8" />
          </svg>

          <div className="relative z-10 flex flex-col items-center justify-center px-2">
            {recording ? (
              <span key="rec-ic" className="mb-0.5 inline-flex items-center">
                <Mic className="w-4 h-4 text-[#00ff88]" />
              </span>
            ) : null}
            <span className="font-display text-sm 2xl:text-base font-extrabold tracking-[0.16em] text-white hud-text-glow leading-none">
              {shortTitle}
            </span>
            <span className="mt-0.5 font-display text-[10px] font-bold tracking-[0.22em] text-[#8ffcff] leading-none">
              AI CORE
            </span>
            <span
              className="mt-1.5 font-hud-mono text-[10px] tracking-[0.12em] tabular-nums"
              style={{ color: coreColor }}
            >
              {subStatus}
            </span>
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="mt-[-10px] w-[184px] h-4 rounded-[100%] border pointer-events-none"
        style={{
          borderColor: `color-mix(in srgb, ${coreColor} 42%, transparent)`,
          background: `radial-gradient(ellipse at center, color-mix(in srgb, ${coreColor} 22%, transparent), transparent 70%)`,
        }}
      />

      <div className="mt-1 text-center max-w-[260px]">
        <p className="font-hud-mono text-[10px] text-[#7ceeff] truncate">
          <span>{captionLine}</span>
          {hasFile && fileSizeLabel && !stopped ? (
            <span>{` · ${fileSizeLabel}`}</span>
          ) : null}
        </p>
      </div>
    </button>
  );
}
