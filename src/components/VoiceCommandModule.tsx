import { useMemo, useState } from "react";
import {
  Hand,
  History,
  Mic,
  Play,
  Plus,
  RotateCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  BUILT_IN_VOICE_COMMANDS,
  CUSTOM_ACTION_OPTIONS,
  VOICE_LANGUAGES,
} from "../lib/voiceCommands";
import type {
  CustomVoiceRule,
  VoiceCommandLang,
  VoiceCommandLogEntry,
} from "../types";

type ModuleSection = "commands" | "rules" | "log";

interface VoiceCommandModuleProps {
  speechSupported: boolean;
  voiceActive: boolean;
  voiceInterim: string;
  voiceLang: VoiceCommandLang;
  freeHand: boolean;
  speakResponses: boolean;
  stopped: boolean;
  voiceLog: VoiceCommandLogEntry[];
  customRules: CustomVoiceRule[];
  onToggleVoice: () => void;
  onChangeLang: (lang: VoiceCommandLang) => void;
  onToggleFreeHand: () => void;
  onToggleSpeak: () => void;
  onExecuteCommand: (rawText: string, source: "mic" | "text" | "preset") => void;
  onClearLog: () => void;
  onAddCustomRule: (phrase: string, actionId: CustomVoiceRule["actionId"]) => void;
  onDeleteCustomRule: (id: string) => void;
}

const COMMAND_GROUPS = ["Navigate", "Actions", "Smart Create", "System"] as const;

function actionLabel(actionId: CustomVoiceRule["actionId"]): string {
  return CUSTOM_ACTION_OPTIONS.find((item) => item.id === actionId)?.label || actionId;
}

function formatLogTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "--:--";
  }
}

export function VoiceCommandModule({
  speechSupported,
  voiceActive,
  voiceInterim,
  voiceLang,
  freeHand,
  speakResponses,
  stopped,
  voiceLog,
  customRules,
  onToggleVoice,
  onChangeLang,
  onToggleFreeHand,
  onToggleSpeak,
  onExecuteCommand,
  onClearLog,
  onAddCustomRule,
  onDeleteCustomRule,
}: VoiceCommandModuleProps) {
  const [section, setSection] = useState<ModuleSection>("commands");
  const [typedCmd, setTypedCmd] = useState("");
  const [rulePhrase, setRulePhrase] = useState("");
  const [ruleAction, setRuleAction] = useState<CustomVoiceRule["actionId"]>("open_calendar");

  const groupedCommands = useMemo(() => {
    return COMMAND_GROUPS.map((group) => ({
      group,
      items: BUILT_IN_VOICE_COMMANDS.filter((item) => item.group === group),
    }));
  }, []);

  const micStateLabel = stopped
    ? "HALTED"
    : voiceActive
    ? "LISTENING"
    : speechSupported
    ? "READY"
    : "TEXT ONLY";

  const micRingClass = stopped
    ? "border-[#ff3355] bg-[#ff3355]/16 text-[#ffccd5] shadow-[0_0_18px_rgba(255,51,85,0.35)]"
    : voiceActive
    ? "border-[#00ff88] bg-[#00ff88]/18 text-[#d8ffec] shadow-[0_0_22px_rgba(0,255,136,0.45)]"
    : speechSupported
    ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/14 text-white shadow-[0_0_18px_color-mix(in_srgb,var(--hud-cyan)_30%,transparent)] hover:bg-[var(--hud-cyan)]/24"
    : "border-[#ffb547] bg-[#ffb547]/14 text-[#ffe3b0] shadow-[0_0_16px_rgba(255,181,71,0.28)]";

  const statusTextColor = stopped
    ? "text-[#ff3355]"
    : voiceActive
    ? "text-[#00ff88]"
    : speechSupported
    ? "text-[var(--hud-cyan)]"
    : "text-[#ffb547]";

  const handleRunTyped = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = typedCmd.trim();
    if (!trimmed) return;
    onExecuteCommand(trimmed, "text");
    setTypedCmd("");
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = rulePhrase.trim();
    if (!trimmed) return;
    onAddCustomRule(trimmed, ruleAction);
    setRulePhrase("");
  };

  return (
    <div className="space-y-3 font-hud-mono text-xs">
      {/* Top Control Strip */}
      <div className="border border-[var(--hud-cyan)]/35 bg-[#00070d]/90 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <button
            type="button"
            onClick={onToggleVoice}
            className={`w-14 h-14 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${micRingClass}`}
            title={voiceActive ? "Stop listening" : "Start voice command mic"}
            aria-label={voiceActive ? "Stop listening" : "Start voice command mic"}
          >
            <span className="inline-flex items-center justify-center">
              {voiceActive ? (
                <Square key="vm-stop" className="w-5 h-5" />
              ) : (
                <Mic key="vm-mic" className="w-5 h-5" />
              )}
            </span>
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`font-display text-[11px] font-bold tracking-[0.16em] ${statusTextColor}`}>
                {micStateLabel}
              </span>
              <span className="text-[10px] text-[#6faec4]">
                {speechSupported
                  ? freeHand
                    ? "Continuous hands-free mode"
                    : "Single utterance mode"
                  : "Browser Speech API unavailable — use typed input"}
              </span>
            </div>
            <div className="mt-1 min-h-[1.25rem] text-[11.5px] text-white truncate">
              {voiceActive && voiceInterim
                ? `"${voiceInterim}"`
                : voiceActive
                ? 'Listening… speak a command like "Open calendar" or "Add task Call Alex"'
                : voiceLog[0]
                ? `Last: "${voiceLog[0].rawText}" → ${voiceLog[0].matchedLabel}`
                : "Tap the mic or type a command below to control AUDIO // CORE."}
            </div>
          </div>
        </div>

        {/* Right Controls: Language, Free Hand, Speak */}
        <div className="flex flex-wrap sm:flex-col items-stretch gap-1.5 sm:w-[180px] shrink-0">
          <select
            value={voiceLang}
            onChange={(e) => onChangeLang(e.target.value as VoiceCommandLang)}
            className="bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2.5 py-1.5 text-[11px] text-white focus:outline-none focus:border-[var(--hud-cyan)]"
            aria-label="Voice recognition language"
          >
            {VOICE_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onToggleFreeHand}
              className={`px-2 py-1 border text-[10px] flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                freeHand
                  ? "border-[#00ff88]/70 bg-emerald-950/40 text-[#d8ffec]"
                  : "border-[var(--hud-cyan)]/28 bg-[#00060a] text-[#8bc8db] hover:text-white"
              }`}
              title="Toggle continuous Free Hand listening"
            >
              <Hand className="w-3 h-3 shrink-0" />
              <span>Free Hand</span>
            </button>
            <button
              type="button"
              onClick={onToggleSpeak}
              className={`px-2 py-1 border text-[10px] flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                speakResponses
                  ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/16 text-white"
                  : "border-[var(--hud-cyan)]/28 bg-[#00060a] text-[#8bc8db] hover:text-white"
              }`}
              title="Speak status confirmations aloud"
            >
              <span className="inline-flex items-center shrink-0">
                {speakResponses ? (
                  <Volume2 key="vm-spk-on" className="w-3 h-3 text-[var(--hud-cyan)]" />
                ) : (
                  <VolumeX key="vm-spk-off" className="w-3 h-3" />
                )}
              </span>
              <span>Speak</span>
            </button>
          </div>
        </div>
      </div>

      {/* Typed Command Bar */}
      <form onSubmit={handleRunTyped} className="flex items-center gap-2">
        <input
          type="text"
          value={typedCmd}
          onChange={(e) => setTypedCmd(e.target.value)}
          placeholder='Type a command (e.g. "Add task Call Alex", "Theme emerald", "Weather Tokyo")...'
          className="flex-1 min-w-0 bg-[#00060a] border border-[var(--hud-cyan)]/40 px-3 py-2 text-xs text-white placeholder:text-[#558da3] focus:outline-none focus:border-[var(--hud-cyan)]"
        />
        <button
          type="submit"
          disabled={!typedCmd.trim()}
          className="hud-btn-cut px-4 py-2 bg-[var(--hud-cyan)] text-[#000810] font-display text-[10px] font-extrabold tracking-[0.14em] uppercase flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-45"
        >
          <Send className="w-3.5 h-3.5 shrink-0" />
          <span>Run</span>
        </button>
      </form>

      {/* Section Switcher */}
      <div className="flex items-center gap-1.5 border-b border-[var(--hud-cyan)]/25 pb-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setSection("commands")}
          className={`px-3 py-1.5 border font-display text-[10px] font-bold tracking-[0.12em] uppercase flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
            section === "commands"
              ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/16 text-white"
              : "border-[var(--hud-cyan)]/22 bg-[#00070d]/70 text-[#8bc8db] hover:text-white"
          }`}
        >
          <Sparkles className="w-3 h-3 shrink-0" />
          <span>Commands</span>
        </button>

        <button
          type="button"
          onClick={() => setSection("rules")}
          className={`px-3 py-1.5 border font-display text-[10px] font-bold tracking-[0.12em] uppercase flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
            section === "rules"
              ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/16 text-white"
              : "border-[var(--hud-cyan)]/22 bg-[#00070d]/70 text-[#8bc8db] hover:text-white"
          }`}
        >
          <Plus className="w-3 h-3 shrink-0" />
          <span className="tabular-nums">{`Custom Rules (${customRules.length})`}</span>
        </button>

        <button
          type="button"
          onClick={() => setSection("log")}
          className={`px-3 py-1.5 border font-display text-[10px] font-bold tracking-[0.12em] uppercase flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
            section === "log"
              ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/16 text-white"
              : "border-[var(--hud-cyan)]/22 bg-[#00070d]/70 text-[#8bc8db] hover:text-white"
          }`}
        >
          <History className="w-3 h-3 shrink-0" />
          <span className="tabular-nums">{`Log (${voiceLog.length})`}</span>
        </button>
      </div>

      {/* Section: Built-in Command Library */}
      {section === "commands" && (
        <div className="space-y-3">
          {groupedCommands.map(({ group, items }) => (
            <div key={group} className="space-y-1.5">
              <div className="font-display text-[9.5px] font-bold tracking-[0.15em] text-[var(--hud-cyan)] uppercase">
                {group}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                {items.map((item) => (
                  <button
                    key={item.phrase}
                    type="button"
                    onClick={() => onExecuteCommand(item.phrase, "preset")}
                    className="group p-2 border border-[var(--hud-cyan)]/24 bg-[#00070d]/85 hover:border-[var(--hud-cyan)] hover:bg-[var(--hud-cyan)]/10 text-left transition-colors flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-white truncate">"{item.phrase}"</div>
                      <div className="text-[9.5px] text-[#7ab6cc] truncate">{item.description}</div>
                    </div>
                    <Play className="w-3 h-3 text-[var(--hud-cyan)] opacity-60 group-hover:opacity-100 shrink-0 mt-0.5" />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Section: Custom Voice Rules */}
      {section === "rules" && (
        <div className="space-y-3">
          <form
            onSubmit={handleAddRule}
            className="grid grid-cols-1 sm:grid-cols-[1fr_200px_auto] gap-2 pb-3 border-b border-[var(--hud-cyan)]/20"
          >
            <input
              type="text"
              value={rulePhrase}
              onChange={(e) => setRulePhrase(e.target.value)}
              placeholder='Trigger phrase (e.g. "status check")'
              className="bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2.5 py-1.5 text-xs text-white placeholder:text-[#558da3] focus:outline-none focus:border-[var(--hud-cyan)]"
              required
            />
            <select
              value={ruleAction}
              onChange={(e) => setRuleAction(e.target.value as CustomVoiceRule["actionId"])}
              className="bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[var(--hud-cyan)]"
              aria-label="Action for custom voice rule"
            >
              {CUSTOM_ACTION_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="hud-btn-cut px-3.5 py-1.5 bg-[var(--hud-cyan)] text-[#000810] font-display text-[10px] font-extrabold tracking-[0.12em] uppercase flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Add Rule</span>
            </button>
          </form>

          {customRules.length === 0 ? (
            <p className="text-center text-[#6faec4] py-6">
              No custom voice shortcuts yet. Add a phrase above to map it to any HUD action.
            </p>
          ) : (
            <div className="space-y-1.5">
              {customRules.map((rule) => (
                <div
                  key={rule.id}
                  className="px-3 py-2 border border-[var(--hud-cyan)]/25 bg-[#00070d]/85 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-white">"{rule.phrase}"</span>
                    <span className="text-[#5d96ab]">→</span>
                    <span className="text-[var(--hud-cyan)]">{actionLabel(rule.actionId)}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onExecuteCommand(rule.phrase, "preset")}
                      className="px-2 py-1 border border-[var(--hud-cyan)]/30 text-[10px] text-[#9be4f8] hover:text-white hover:border-[var(--hud-cyan)] whitespace-nowrap"
                    >
                      Test
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomRule(rule.id)}
                      className="p-1 text-[#6faec4] hover:text-red-300"
                      aria-label={`Delete rule ${rule.phrase}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Section: Voice Command Log */}
      {section === "log" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 pb-1">
            <span className="text-[10.5px] text-[#7ab6cc] tabular-nums">
              {`${voiceLog.length} recent command(s) saved locally`}
            </span>
            <button
              type="button"
              onClick={onClearLog}
              disabled={voiceLog.length === 0}
              className="px-2.5 py-1 border border-[var(--hud-cyan)]/30 text-[10px] text-[#9be4f8] hover:text-white hover:border-red-400/60 disabled:opacity-40 whitespace-nowrap"
            >
              Clear Log
            </button>
          </div>

          {voiceLog.length === 0 ? (
            <p className="text-center text-[#6faec4] py-6">
              No voice commands executed yet. Run a command from the mic, input box, or presets.
            </p>
          ) : (
            <div className="space-y-1.5">
              {voiceLog.map((entry) => {
                const statusClass =
                  entry.status === "ok"
                    ? "text-[#00ff88]"
                    : entry.status === "err"
                    ? "text-[#ff3355]"
                    : "text-[var(--hud-cyan)]";
                const srcTag =
                  entry.source === "mic" ? "MIC" : entry.source === "preset" ? "PRE" : "TXT";
                return (
                  <div
                    key={entry.id}
                    className="px-3 py-2 border border-[var(--hud-cyan)]/22 bg-[#00070d]/85 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[10px] text-[#6faec4] tabular-nums">
                        <span>{formatLogTime(entry.createdAt)}</span>
                        <span className="text-[#8bc8db]">{srcTag}</span>
                        <span className={statusClass}>{entry.matchedLabel}</span>
                      </div>
                      <div className="text-[11.5px] text-white truncate mt-0.5">
                        "{entry.rawText}"
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onExecuteCommand(entry.rawText, "preset")}
                      className="p-1.5 border border-[var(--hud-cyan)]/25 text-[#9be4f8] hover:text-white hover:border-[var(--hud-cyan)] shrink-0"
                      title="Re-run command"
                      aria-label={`Re-run ${entry.rawText}`}
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
