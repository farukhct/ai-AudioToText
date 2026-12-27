import type { ReactNode } from "react";
import {
  Brain,
  CloudSun,
  Hand,
  Mic,
  Monitor,
  Palette,
  Plug,
  Puzzle,
  Settings,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { CommandSettings, LookPanelStyle, WeatherState } from "../types";
import type { ActiveModalId } from "./CommandModals";

interface HudModuleProps {
  index: string;
  title: string;
  right?: ReactNode;
  ruler?: "left" | "right";
  panelStyle?: LookPanelStyle;
  className?: string;
  accent?: "cyan" | "red";
  children: ReactNode;
}

export function HudModule({
  index,
  title,
  right,
  ruler,
  panelStyle = "hud",
  className = "",
  accent = "cyan",
  children,
}: HudModuleProps) {
  const isHud = panelStyle === "hud";
  const rulerClass =
    isHud && ruler === "left"
      ? "hud-ruler-left pl-3"
      : isHud && ruler === "right"
      ? "hud-ruler-right pr-3"
      : "";

  return (
    <div
      className={`${
        isHud
          ? "hud-panel hud-panel-chamfer-sm hud-module-shell"
          : "hud-panel-classic"
      } ${
        accent === "red" ? "border-red-500/45" : ""
      } p-2.5 ${rulerClass} ${className}`}
    >
      <div
        className={`flex items-center justify-between gap-2 pb-1 mb-1.5 shrink-0 border-b ${
          accent === "red" ? "border-red-500/30" : "border-[var(--hud-cyan)]/25"
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {isHud && (
            <span
              className={`font-hud-mono text-[9px] font-bold px-1 py-0 border leading-tight shrink-0 tabular-nums ${
                accent === "red"
                  ? "border-red-400/60 bg-red-950/60 text-red-200"
                  : "border-[var(--hud-cyan)]/45 bg-[var(--hud-cyan)]/10 text-[var(--hud-cyan)]"
              }`}
            >
              {index}
            </span>
          )}
          <h2
            className={`font-display text-[10px] font-bold tracking-[0.14em] uppercase truncate ${
              accent === "red" ? "text-red-300" : "text-[var(--hud-cyan)]"
            }`}
          >
            {title}
          </h2>
        </div>
        {right ? <div className="shrink-0">{right}</div> : null}
      </div>
      {children}
    </div>
  );
}

interface MiniRingProps {
  label: string;
  valueText: string;
  percent: number;
  warnHigh?: boolean;
  color?: string;
}

function MiniRing({ label, valueText, percent, warnHigh = true, color }: MiniRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const r = 18;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped / 100);
  const strokeColor =
    warnHigh && clamped >= 85 ? "#ffb547" : color || "var(--hud-cyan)";

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative w-[48px] h-[48px] flex items-center justify-center">
        <svg viewBox="0 0 46 46" className="w-full h-full -rotate-90" aria-hidden="true">
          <circle
            cx="23"
            cy="23"
            r={r}
            fill="none"
            stroke="rgba(13,51,71,0.7)"
            strokeWidth="3.2"
          />
          <circle
            cx="23"
            cy="23"
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-300"
          />
        </svg>
        <span className="absolute font-hud-mono text-[9.5px] font-bold text-white tabular-nums">
          {valueText}
        </span>
      </div>
      <span className="mt-0.5 font-hud-mono text-[8.5px] tracking-[0.1em] text-[#7ab6cc] uppercase">
        {label}
      </span>
    </div>
  );
}

interface SystemsRingGridProps {
  cpuCores: number;
  memoryPct: number | null;
  storagePct: number | null;
  healthPct: number;
  stopped?: boolean;
}

export function SystemsRingGrid({
  cpuCores,
  memoryPct,
  storagePct,
  healthPct,
  stopped = false,
}: SystemsRingGridProps) {
  const cpuUtilEst = stopped ? 0 : Math.min(100, Math.round((cpuCores / 16) * 100));
  return (
    <div className="grid grid-cols-4 gap-1 py-0.5">
      <MiniRing
        label="CPU"
        valueText={`${cpuCores}C`}
        percent={cpuUtilEst}
        warnHigh={false}
        color={stopped ? "#ff3355" : "var(--hud-cyan)"}
      />
      <MiniRing
        label="MEM"
        valueText={memoryPct !== null ? `${memoryPct}%` : "N/A"}
        percent={memoryPct ?? 0}
        warnHigh
      />
      <MiniRing
        label="DISK"
        valueText={storagePct !== null ? `${storagePct}%` : "LOC"}
        percent={storagePct ?? 12}
        warnHigh
      />
      <MiniRing
        label="HLTH"
        valueText={`${healthPct}%`}
        percent={healthPct}
        warnHigh={false}
        color={stopped ? "#ff3355" : healthPct >= 80 ? "#00ff88" : "#ffb547"}
      />
    </div>
  );
}

interface MarkDockProps {
  version: string;
  weather: WeatherState;
  online: boolean;
  networkLabel: string;
  activeModal: ActiveModalId;
  onOpenModal: (id: ActiveModalId) => void;
  recording: boolean;
  voiceActive: boolean;
  onToggleTalk: () => void;
  settings: CommandSettings;
  onToggleAutoApprove: () => void;
  onToggleSpeak: () => void;
  onToggleFreeHand: () => void;
  onlineDevicesCount: number;
}

export function MarkDock({
  version,
  weather,
  online,
  networkLabel,
  activeModal,
  onOpenModal,
  recording,
  voiceActive,
  onToggleTalk,
  settings,
  onToggleAutoApprove,
  onToggleSpeak,
  onToggleFreeHand,
  onlineDevicesCount,
}: MarkDockProps) {
  const dockButtons: Array<{
    id: Exclude<ActiveModalId, null>;
    label: string;
    icon: ReactNode;
  }> = [
    { id: "setup", label: "SETUP", icon: <Settings className="w-3.5 h-3.5" /> },
    { id: "controls", label: "CTRL", icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
    { id: "voice", label: "VOICE", icon: <Mic className="w-3.5 h-3.5" /> },
    { id: "look", label: "LOOK", icon: <Palette className="w-3.5 h-3.5" /> },
    { id: "plugins", label: "PLUGINS", icon: <Puzzle className="w-3.5 h-3.5" /> },
    { id: "memory", label: "MEMORY", icon: <Brain className="w-3.5 h-3.5" /> },
    { id: "screen", label: "SCREEN", icon: <Monitor className="w-3.5 h-3.5" /> },
  ];

  const talking = recording || voiceActive;

  return (
    <footer className="hud-panel hud-panel-chamfer-sm hud-footer-wave px-2.5 sm:px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 font-hud-mono text-[10px] text-[#8bc8db] shrink-0">
      {/* Left: Version, Weather, Network */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="leading-tight whitespace-nowrap">
          <div className="text-[8px] uppercase tracking-[0.14em] text-[#6aa7bd]">Version</div>
          <div className="text-white font-bold">{version}</div>
        </div>

        <button
          type="button"
          onClick={() => onOpenModal("weather")}
          className="flex items-center gap-1.5 pl-2.5 border-l border-[var(--hud-cyan)]/25 leading-tight text-left hover:text-white transition-colors whitespace-nowrap"
          title="Click to change weather city"
        >
          <CloudSun className="w-3.5 h-3.5 text-[#ffb547] shrink-0" />
          <div>
            <div className="text-[8px] uppercase tracking-[0.14em] text-[#6aa7bd]">Weather</div>
            <div className="text-white tabular-nums">
              {weather.loading
                ? "..."
                : weather.tempC !== null
                ? `${weather.tempC}°C ${weather.condition}`
                : weather.condition}
            </div>
          </div>
        </button>

        <div className="hidden lg:flex items-center gap-1.5 pl-2.5 border-l border-[var(--hud-cyan)]/25 leading-tight whitespace-nowrap">
          {online ? (
            <Wifi className="w-3.5 h-3.5 text-[#00ff88] shrink-0" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-[#ff3355] shrink-0" />
          )}
          <div>
            <div className="text-[8px] uppercase tracking-[0.14em] text-[#6aa7bd]">Network</div>
            <div className={online ? "text-white" : "text-red-300"}>{networkLabel}</div>
          </div>
        </div>
      </div>

      {/* Center: Mark LVIII Round Dock + Talk Trigger */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 overflow-x-auto max-w-full">
        {dockButtons.slice(0, 3).map((btn) => {
          const active = activeModal === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => onOpenModal(active ? null : btn.id)}
              className="group flex flex-col items-center gap-0.5 shrink-0 focus-visible:outline-none"
              title={`Open ${btn.label}`}
            >
              <span
                className={`hud-dock-circle w-8 h-8 ${
                  active
                    ? "hud-dock-circle-active text-white"
                    : "text-[var(--hud-cyan)] group-hover:text-white"
                }`}
              >
                {btn.icon}
              </span>
              <span className="text-[7.5px] tracking-[0.12em] text-[#7ab6cc] group-hover:text-white">
                {btn.label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onToggleTalk}
          className={`hud-btn-cut mx-1 px-4 py-1.5 border font-display text-[10px] font-bold tracking-[0.14em] uppercase flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
            talking
              ? "border-[#00ff88] bg-[#00ff88]/20 text-[#d8ffec] shadow-[0_0_16px_rgba(0,255,136,0.38)]"
              : "border-[var(--hud-cyan)]/80 bg-[var(--hud-cyan)]/16 text-white shadow-[0_0_14px_color-mix(in_srgb,var(--hud-cyan)_28%,transparent)] hover:bg-[var(--hud-cyan)]/28"
          }`}
        >
          <span className="inline-flex items-center shrink-0">
            {talking ? (
              <Square key="dk-stop" className="w-3 h-3 text-[#00ff88]" />
            ) : (
              <Mic key="dk-mic" className="w-3 h-3 text-[var(--hud-cyan)]" />
            )}
          </span>
          <span>{talking ? "STOP TALKING" : "TALK TO CORE"}</span>
        </button>

        {dockButtons.slice(3).map((btn) => {
          const active = activeModal === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => onOpenModal(active ? null : btn.id)}
              className="group flex flex-col items-center gap-0.5 shrink-0 focus-visible:outline-none"
              title={`Open ${btn.label}`}
            >
              <span
                className={`hud-dock-circle w-8 h-8 ${
                  active
                    ? "hud-dock-circle-active text-white"
                    : "text-[var(--hud-cyan)] group-hover:text-white"
                }`}
              >
                {btn.icon}
              </span>
              <span className="text-[7.5px] tracking-[0.12em] text-[#7ab6cc] group-hover:text-white">
                {btn.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Right: Auto-approve, Speak responses, Free Hand, Connect Apps */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onToggleAutoApprove}
          className={`px-2 py-0.5 border flex items-center gap-1 whitespace-nowrap transition-colors ${
            settings.autoApprove
              ? "border-[#00ff88]/70 bg-emerald-950/45 text-emerald-200"
              : "border-[var(--hud-cyan)]/25 bg-[#00070d]/85 text-[#9ad5e8] hover:text-white"
          }`}
          title="Auto-approve pending queue items"
        >
          <span>Auto</span>
          <span className="font-bold text-[9px]">{settings.autoApprove ? "ON" : "OFF"}</span>
        </button>

        <button
          type="button"
          onClick={onToggleSpeak}
          className={`flex items-center gap-1 whitespace-nowrap transition-colors ${
            settings.speakResponses ? "text-[var(--hud-cyan)]" : "text-[#8bc8db] hover:text-white"
          }`}
          title="Speak status responses aloud"
        >
          <span className="inline-flex items-center shrink-0">
            {settings.speakResponses ? (
              <Volume2 key="dk-spk-on" className="w-3.5 h-3.5" />
            ) : (
              <VolumeX key="dk-spk-off" className="w-3.5 h-3.5" />
            )}
          </span>
          <span className="hidden sm:inline">Speak</span>
        </button>

        <button
          type="button"
          onClick={onToggleFreeHand}
          className={`flex items-center gap-1 whitespace-nowrap transition-colors ${
            settings.freeHand ? "text-[#00ff88]" : "text-[#8bc8db] hover:text-white"
          }`}
          title="Continuous hands-free voice commands"
        >
          <Hand className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Free Hand</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenModal("devices")}
          className="flex items-center gap-1 whitespace-nowrap text-[#8bc8db] hover:text-white transition-colors"
          title="Manage connected apps & devices"
        >
          <Plug className="w-3.5 h-3.5 text-[var(--hud-cyan)] shrink-0" />
          <span className="hidden xl:inline">{`Apps (${onlineDevicesCount})`}</span>
        </button>
      </div>
    </footer>
  );
}
