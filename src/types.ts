export type TabId = "command" | "python" | "guide" | "history";

export type HudStatus =
  | "ready"
  | "recording"
  | "transcribing"
  | "complete"
  | "error"
  | "stopped";

export type CoreStage = "listening" | "thinking" | "planning" | "executing";

export type ModelSize = "tiny" | "base" | "small";

export type LanguageCode = "auto" | "en" | "bn" | "hi";

export interface PythonKitFile {
  path: string;
  label: string;
  language: string;
  sizeBytes: number;
  lines: number;
  content: string;
}

export interface TranscriptRecord {
  id: string;
  filename: string;
  transcript: string;
  detectedLanguage: string;
  modelSize: ModelSize;
  includeTimestamps: boolean;
  wordCount: number;
  processingSeconds: number;
  createdAt: string;
}

export interface ServerHealth {
  status: string;
  version?: string;
  previewEngine: string;
  localBundle: string;
  hasApiKey: boolean;
  maxUploadMb: number;
  maxChars?: number;
  allowedExtensions: string[];
}

export interface DeviceItem {
  id: string;
  name: string;
  category: string;
  online: boolean;
  color: string;
}

export interface ScheduleEvent {
  id: string;
  time: string;
  title: string;
  subtitle: string;
  done?: boolean;
}

export interface AlertItem {
  id: string;
  title: string;
  detail: string;
  actionLabel: "View" | "Run";
  severity: "warning" | "info" | "amber";
  resolved?: boolean;
}

export interface TaskItem {
  id: string;
  title: string;
  due: string;
  progress: number;
}

export interface OperationItem {
  id: string;
  title: string;
  detail: string;
  progress: number;
  paused?: boolean;
  system?: boolean;
}

export interface ApprovalItem {
  id: string;
  title: string;
  detail: string;
  status: "pending" | "approved" | "declined";
}

export interface WeatherState {
  city: string;
  tempC: number | null;
  condition: string;
  loading: boolean;
  error: string | null;
}

export interface CommandSettings {
  autoApprove: boolean;
  speakResponses: boolean;
  freeHand: boolean;
  manualOverride: boolean;
  weatherCity: string;
}

export type LookThemePreset = "cyan" | "amber" | "emerald" | "violet" | "crimson";

export type LookBgPattern = "grid" | "hex" | "stars" | "plain";

export type LookMotion = "full" | "calm" | "still";

export type LookCenterStyle = "arc" | "reactor" | "compact";

export type LookPanelStyle = "hud" | "classic";

export interface LookSettings {
  theme: LookThemePreset;
  bgPattern: LookBgPattern;
  motion: LookMotion;
  scanlines: boolean;
  centerStyle: LookCenterStyle;
  panelStyle: LookPanelStyle;
  guideLines: boolean;
  parallax: boolean;
}

export type MemoryCategory = "preference" | "fact" | "note" | "contact";

export interface MemoryEntry {
  id: string;
  category: MemoryCategory;
  key: string;
  value: string;
  updatedAt: string;
}

export interface MemoryProfile {
  assistantName: string;
  userName: string;
}

export interface UndoEntry {
  id: string;
  label: string;
  restore: () => void;
}

export interface ConfirmRequest {
  title: string;
  detail: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

export type VoiceCommandLang = "en-US" | "bn-BD" | "hi-IN" | "en-GB";

export type VoiceActionId =
  | "open_calendar"
  | "system_scan"
  | "open_alerts"
  | "open_devices"
  | "open_tasks"
  | "open_stt"
  | "open_tts"
  | "open_python"
  | "open_guide"
  | "open_history"
  | "open_look"
  | "open_memory"
  | "open_plugins"
  | "open_setup"
  | "open_controls"
  | "open_screen"
  | "open_voice"
  | "undo"
  | "emergency_stop"
  | "take_control"
  | "toggle_free_hand"
  | "toggle_speak"
  | "toggle_auto_approve"
  | "clear_tts"
  | "set_theme"
  | "set_weather"
  | "add_task"
  | "add_event"
  | "add_memory"
  | "speak_text"
  | "fallback_tts";

export interface VoiceCommandLogEntry {
  id: string;
  rawText: string;
  matchedLabel: string;
  actionId: VoiceActionId;
  source: "mic" | "text" | "preset";
  status: "ok" | "tts" | "err";
  createdAt: string;
}

export interface CustomVoiceRule {
  id: string;
  phrase: string;
  actionId: Exclude<
    VoiceActionId,
    | "set_theme"
    | "set_weather"
    | "add_task"
    | "add_event"
    | "add_memory"
    | "speak_text"
    | "fallback_tts"
  >;
  createdAt: string;
}

