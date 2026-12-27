import type {
  CustomVoiceRule,
  LookThemePreset,
  VoiceActionId,
  VoiceCommandLang,
  VoiceCommandLogEntry,
} from "../types";

export const VOICE_STATE_KEY = "audio_core_voice_module_v1";

export const VOICE_LANGUAGES: Array<{ code: VoiceCommandLang; label: string }> = [
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "bn-BD", label: "Bengali (BD)" },
  { code: "hi-IN", label: "Hindi (IN)" },
];

export const CUSTOM_ACTION_OPTIONS: Array<{
  id: CustomVoiceRule["actionId"];
  label: string;
}> = [
  { id: "open_calendar", label: "Open Calendar" },
  { id: "system_scan", label: "Run System Scan" },
  { id: "open_alerts", label: "Open Alerts" },
  { id: "open_devices", label: "Open Connected Apps" },
  { id: "open_tasks", label: "Open Active Tasks" },
  { id: "open_stt", label: "Open Audio-to-Text Studio" },
  { id: "open_tts", label: "Open Text-to-Audio Studio" },
  { id: "open_python", label: "Open Python Kit" },
  { id: "open_guide", label: "Open Install Guide" },
  { id: "open_history", label: "Open Transcript History" },
  { id: "open_look", label: "Open Appearance & Look" },
  { id: "open_memory", label: "Open Memory Manager" },
  { id: "open_plugins", label: "Open Mark LVIII Plugins" },
  { id: "open_setup", label: "Open System Setup" },
  { id: "open_controls", label: "Open HUD Controls" },
  { id: "open_screen", label: "Open Screen Panel" },
  { id: "toggle_free_hand", label: "Toggle Free Hand Mic" },
  { id: "toggle_speak", label: "Toggle Speak Responses" },
  { id: "toggle_auto_approve", label: "Toggle Auto-approve" },
  { id: "undo", label: "Undo Last Action" },
  { id: "clear_tts", label: "Clear Text-to-Audio" },
  { id: "take_control", label: "Resume / Take Control" },
  { id: "emergency_stop", label: "Emergency Stop" },
];

export interface VoiceCommandPreset {
  group: "Navigate" | "Actions" | "Smart Create" | "System";
  phrase: string;
  description: string;
}

export const BUILT_IN_VOICE_COMMANDS: VoiceCommandPreset[] = [
  { group: "Navigate", phrase: "Open calendar", description: "View & edit schedule" },
  { group: "Navigate", phrase: "Open alerts", description: "Inspect active alerts" },
  { group: "Navigate", phrase: "Open tasks", description: "Manage active tasks" },
  { group: "Navigate", phrase: "Open devices", description: "Connected apps & devices" },
  { group: "Navigate", phrase: "Audio to text", description: "Open transcription studio" },
  { group: "Navigate", phrase: "Text to audio", description: "Open voice synthesis studio" },
  { group: "Navigate", phrase: "Open plugins", description: "Inspect Mark LVIII plugins" },
  { group: "Navigate", phrase: "Open memory", description: "Manage saved notes & name" },
  { group: "Navigate", phrase: "Open look", description: "Customize HUD appearance" },
  { group: "Navigate", phrase: "Open python kit", description: "Browse Python source files" },
  { group: "Navigate", phrase: "Open history", description: "View saved transcripts" },
  { group: "Actions", phrase: "System scan", description: "Run diagnostics refresh" },
  { group: "Actions", phrase: "Undo", description: "Revert last deletion/action" },
  { group: "Actions", phrase: "Toggle free hand", description: "Continuous listening mode" },
  { group: "Actions", phrase: "Toggle speak", description: "Spoken status feedback" },
  { group: "Actions", phrase: "Toggle auto approve", description: "Auto-approve queue items" },
  { group: "Smart Create", phrase: "Add task Review audio clips", description: "Create a new task" },
  { group: "Smart Create", phrase: "Add event 15:30 Client sync", description: "Add calendar event" },
  { group: "Smart Create", phrase: "Remember Voice preference Kore", description: "Save note to memory" },
  { group: "Smart Create", phrase: "Weather London", description: "Update live weather city" },
  { group: "Smart Create", phrase: "Theme emerald", description: "Switch HUD color preset" },
  { group: "Smart Create", phrase: "Say System is ready", description: "Load text into TTS" },
  { group: "System", phrase: "Take control", description: "Resume from halt state" },
  { group: "System", phrase: "Emergency stop", description: "Halt active tasks & mic" },
];

export interface ParsedVoiceCommand {
  actionId: VoiceActionId;
  matchedLabel: string;
  argument?: string;
  theme?: LookThemePreset;
  eventTime?: string;
  memoryKey?: string;
  memoryValue?: string;
  customRulePhrase?: string;
}

const VALID_THEMES: LookThemePreset[] = ["cyan", "amber", "emerald", "violet", "crimson"];

function actionLabelForId(id: CustomVoiceRule["actionId"]): string {
  return CUSTOM_ACTION_OPTIONS.find((item) => item.id === id)?.label || id;
}

export function parseVoiceCommand(
  rawSpoken: string,
  customRules: CustomVoiceRule[]
): ParsedVoiceCommand {
  const original = rawSpoken.trim();
  const cmd = original.toLowerCase();

  // 1. Check user-defined custom voice rules first (exact or phrase match)
  const matchedCustom = [...customRules]
    .sort((a, b) => b.phrase.length - a.phrase.length)
    .find((rule) => rule.phrase.trim() && cmd.includes(rule.phrase.toLowerCase().trim()));

  if (matchedCustom) {
    return {
      actionId: matchedCustom.actionId,
      matchedLabel: actionLabelForId(matchedCustom.actionId),
      customRulePhrase: matchedCustom.phrase,
    };
  }

  // 2. Smart parameterized commands
  const taskMatch = original.match(/^(?:add|create|new)\s+task\s+(.+)$/i);
  if (taskMatch?.[1]?.trim()) {
    return {
      actionId: "add_task",
      matchedLabel: "Add Task",
      argument: taskMatch[1].trim(),
    };
  }

  const eventMatch = original.match(
    /^(?:add|schedule|create)\s+(?:event|meeting|reminder)\s+(?:(\d{1,2}:\d{2})\s+)?(.+)$/i
  );
  if (eventMatch?.[2]?.trim()) {
    const rawTime = eventMatch[1] || "15:00";
    const [h, m] = rawTime.split(":");
    const normalizedTime = `${String(Math.min(23, Number(h) || 0)).padStart(2, "0")}:${String(
      Math.min(59, Number(m) || 0)
    ).padStart(2, "0")}`;
    return {
      actionId: "add_event",
      matchedLabel: "Add Calendar Event",
      eventTime: normalizedTime,
      argument: eventMatch[2].trim(),
    };
  }

  const rememberMatch = original.match(/^remember\s+(.+)$/i);
  if (rememberMatch?.[1]?.trim()) {
    const body = rememberMatch[1].trim();
    const parts = body.split(/\s+(?:is|:|=)\s+|\s+/i);
    if (parts.length >= 2) {
      const key = body.includes(":")
        ? body.split(":")[0].trim()
        : body.includes(" is ")
        ? body.split(/ is /i)[0].trim()
        : parts.slice(0, 2).join(" ");
      const value = body.includes(":")
        ? body.split(":").slice(1).join(":").trim()
        : body.includes(" is ")
        ? body.split(/ is /i).slice(1).join(" is ").trim()
        : parts.slice(2).join(" ") || body;
      return {
        actionId: "add_memory",
        matchedLabel: "Save Memory",
        memoryKey: key.slice(0, 40),
        memoryValue: value.slice(0, 180),
      };
    }
    return {
      actionId: "add_memory",
      matchedLabel: "Save Memory",
      memoryKey: "Voice Note",
      memoryValue: body.slice(0, 180),
    };
  }

  const weatherMatch = original.match(/^(?:weather|forecast)(?:\s+(?:in|for))?\s+([a-zA-Z\s'-]{2,40})$/i);
  if (weatherMatch?.[1]?.trim()) {
    return {
      actionId: "set_weather",
      matchedLabel: "Update Weather City",
      argument: weatherMatch[1].trim(),
    };
  }

  const themeMatch = cmd.match(/\btheme\s+(cyan|amber|emerald|violet|crimson)\b/);
  if (themeMatch?.[1]) {
    const preset = themeMatch[1] as LookThemePreset;
    if (VALID_THEMES.includes(preset)) {
      return {
        actionId: "set_theme",
        matchedLabel: `Switch Theme (${preset})`,
        theme: preset,
      };
    }
  }

  const sayMatch = original.match(/^(?:say|speak|read aloud)\s+(.+)$/i);
  if (sayMatch?.[1]?.trim()) {
    return {
      actionId: "speak_text",
      matchedLabel: "Send to Text-to-Audio",
      argument: sayMatch[1].trim(),
    };
  }

  // 3. Built-in command intents
  if (cmd.includes("emergency stop") || cmd === "stop" || cmd.includes("halt")) {
    return { actionId: "emergency_stop", matchedLabel: "Emergency Stop" };
  }
  if (cmd.includes("take control") || cmd.includes("resume control") || cmd === "resume") {
    return { actionId: "take_control", matchedLabel: "Take Control" };
  }
  if (cmd.includes("free hand") || cmd.includes("hands free")) {
    return { actionId: "toggle_free_hand", matchedLabel: "Toggle Free Hand" };
  }
  if (cmd.includes("auto approve") || cmd.includes("auto-approve")) {
    return { actionId: "toggle_auto_approve", matchedLabel: "Toggle Auto-approve" };
  }
  if (cmd.includes("toggle speak") || cmd.includes("mute voice") || cmd.includes("speak responses")) {
    return { actionId: "toggle_speak", matchedLabel: "Toggle Speak Responses" };
  }
  if (cmd.includes("clear text to audio") || cmd.includes("clear voice")) {
    return { actionId: "clear_tts", matchedLabel: "Clear Text-to-Audio" };
  }
  if (cmd.includes("undo")) {
    return { actionId: "undo", matchedLabel: "Undo Last Action" };
  }
  if (cmd.includes("scan")) {
    return { actionId: "system_scan", matchedLabel: "System Scan" };
  }
  if (cmd.includes("calendar") || cmd.includes("schedule")) {
    return { actionId: "open_calendar", matchedLabel: "Open Calendar" };
  }
  if (cmd.includes("alert")) {
    return { actionId: "open_alerts", matchedLabel: "Open Alerts" };
  }
  if (cmd.includes("plugin")) {
    return { actionId: "open_plugins", matchedLabel: "Open Plugins" };
  }
  if (cmd.includes("setup")) {
    return { actionId: "open_setup", matchedLabel: "Open Setup" };
  }
  if (cmd.includes("control")) {
    return { actionId: "open_controls", matchedLabel: "Open Controls" };
  }
  if (cmd.includes("screen") || cmd.includes("fullscreen")) {
    return { actionId: "open_screen", matchedLabel: "Open Screen Panel" };
  }
  if (cmd.includes("install") || cmd.includes("guide")) {
    return { actionId: "open_guide", matchedLabel: "Open Install Guide" };
  }
  if (cmd.includes("history") || cmd.includes("archive")) {
    return { actionId: "open_history", matchedLabel: "Open History" };
  }
  if (cmd.includes("connect") || cmd.includes("device") || cmd.includes("app")) {
    return { actionId: "open_devices", matchedLabel: "Open Connected Apps" };
  }
  if (cmd.includes("task")) {
    return { actionId: "open_tasks", matchedLabel: "Open Active Tasks" };
  }
  if (cmd.includes("text to audio") || cmd.includes("voice studio")) {
    return { actionId: "open_tts", matchedLabel: "Open Text-to-Audio Studio" };
  }
  if (cmd.includes("transcript") || cmd.includes("audio to text") || cmd.includes("studio")) {
    return { actionId: "open_stt", matchedLabel: "Open Audio-to-Text Studio" };
  }
  if (cmd.includes("python")) {
    return { actionId: "open_python", matchedLabel: "Open Python Kit" };
  }
  if (cmd.includes("theme") || cmd.includes("look") || cmd.includes("color") || cmd.includes("appearance")) {
    return { actionId: "open_look", matchedLabel: "Open Appearance & Look" };
  }
  if (cmd.includes("memory") || cmd.includes("memories")) {
    return { actionId: "open_memory", matchedLabel: "Open Memory Manager" };
  }
  if (cmd.includes("voice command") || cmd.includes("commands")) {
    return { actionId: "open_voice", matchedLabel: "Voice Command Module" };
  }
  if (cmd.includes("weather")) {
    return { actionId: "set_weather", matchedLabel: "Open Weather Settings" };
  }

  return {
    actionId: "fallback_tts",
    matchedLabel: "Sent to Text-to-Audio",
    argument: original,
  };
}

export interface PersistedVoiceState {
  lang: VoiceCommandLang;
  log: VoiceCommandLogEntry[];
  customRules: CustomVoiceRule[];
}

export function loadVoiceState(): PersistedVoiceState {
  const defaults: PersistedVoiceState = {
    lang: "en-US",
    log: [],
    customRules: [
      {
        id: "cvr_default_1",
        phrase: "morning briefing",
        actionId: "open_calendar",
        createdAt: "2026-12-27T00:00:00.000Z",
      },
      {
        id: "cvr_default_2",
        phrase: "run diagnostics",
        actionId: "system_scan",
        createdAt: "2026-12-27T00:00:00.000Z",
      },
    ],
  };
  try {
    const raw = window.localStorage.getItem(VOICE_STATE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedVoiceState>;
    const validLang = VOICE_LANGUAGES.some((l) => l.code === parsed.lang)
      ? (parsed.lang as VoiceCommandLang)
      : defaults.lang;
    return {
      lang: validLang,
      log: Array.isArray(parsed.log) ? parsed.log.slice(0, 40) : defaults.log,
      customRules: Array.isArray(parsed.customRules)
        ? parsed.customRules
        : defaults.customRules,
    };
  } catch {
    return defaults;
  }
}

export function saveVoiceState(state: PersistedVoiceState): void {
  try {
    window.localStorage.setItem(
      VOICE_STATE_KEY,
      JSON.stringify({
        lang: state.lang,
        log: state.log.slice(0, 40),
        customRules: state.customRules.slice(0, 40),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}
