import type {
  AlertItem,
  ApprovalItem,
  CommandSettings,
  DeviceItem,
  LookSettings,
  LookThemePreset,
  MemoryEntry,
  MemoryProfile,
  OperationItem,
  ScheduleEvent,
  TaskItem,
} from "../types";

export const COMMAND_STATE_KEY = "audio_core_command_center_v1";

export interface PersistedCommandState {
  devices: DeviceItem[];
  schedule: ScheduleEvent[];
  alerts: AlertItem[];
  tasks: TaskItem[];
  approvals: ApprovalItem[];
  operations: OperationItem[];
  settings: CommandSettings;
  look: LookSettings;
  profile: MemoryProfile;
  memories: MemoryEntry[];
}

export const LOOK_THEME_META: Record<
  LookThemePreset,
  { label: string; accent: string; mid: string; bg: string; swatch: string }
> = {
  cyan: {
    label: "Arc Cyan",
    accent: "#00d4ff",
    mid: "#0099cc",
    bg: "#00060a",
    swatch: "#00d4ff",
  },
  amber: {
    label: "Reactor Amber",
    accent: "#fbbf24",
    mid: "#d97706",
    bg: "#0c0803",
    swatch: "#fbbf24",
  },
  emerald: {
    label: "Emerald Pulse",
    accent: "#34d399",
    mid: "#059669",
    bg: "#030c09",
    swatch: "#34d399",
  },
  violet: {
    label: "Quantum Violet",
    accent: "#a78bfa",
    mid: "#7c3aed",
    bg: "#080512",
    swatch: "#a78bfa",
  },
  crimson: {
    label: "Mark Crimson",
    accent: "#fb7185",
    mid: "#e11d48",
    bg: "#100407",
    swatch: "#fb7185",
  },
};

export const DEFAULT_DEVICES: DeviceItem[] = [
  { id: "gcal", name: "Google Calendar", category: "Schedule", online: true, color: "#38bdf8" },
  { id: "gmail", name: "Gmail (Inbox)", category: "Mail", online: true, color: "#f87171" },
  { id: "github", name: "GitHub", category: "Code", online: true, color: "#e2e8f0" },
  { id: "docker", name: "Docker", category: "Containers", online: true, color: "#0ea5e9" },
  { id: "slack", name: "Slack", category: "Chat", online: true, color: "#a78bfa" },
  { id: "notion", name: "Notion", category: "Docs", online: true, color: "#f1f5f9" },
  { id: "whatsapp", name: "WhatsApp", category: "Messaging", online: true, color: "#34d399" },
];

export const DEFAULT_SCHEDULE: ScheduleEvent[] = [
  { id: "ev-1", time: "09:30", title: "Team stand-up", subtitle: "Daily sync with product team" },
  { id: "ev-2", time: "11:00", title: "Client call — Northwind", subtitle: "Discuss Q3 roadmap" },
  { id: "ev-3", time: "14:00", title: "Design review", subtitle: "UI/UX feedback session" },
  { id: "ev-4", time: "16:30", title: "Workout", subtitle: "Mobility & cardio — 1 hour" },
];

export const DEFAULT_ALERTS: AlertItem[] = [
  {
    id: "al-1",
    title: "Invoice from Acme due tomorrow",
    detail: "$1,250.00 — Payment confirmation required",
    actionLabel: "View",
    severity: "amber",
  },
  {
    id: "al-2",
    title: "3 unread notes awaiting review",
    detail: "Action items flagged in your workspace",
    actionLabel: "View",
    severity: "warning",
  },
  {
    id: "al-3",
    title: "Browser cache check available",
    detail: "Run a quick diagnostic to inspect quota usage",
    actionLabel: "Run",
    severity: "info",
  },
];

export const DEFAULT_TASKS: TaskItem[] = [
  { id: "tk-1", title: "Prepare Q3 report", due: "Due today at 2:00 PM", progress: 72 },
  { id: "tk-2", title: "Reply to supplier quotes", due: "Due today", progress: 46 },
  { id: "tk-3", title: "Review transcript archive", due: "Organize saved exports", progress: 68 },
  { id: "tk-4", title: "Book travel itinerary", due: "Next week", progress: 15 },
];

export const DEFAULT_APPROVALS: ApprovalItem[] = [
  {
    id: "ap-1",
    title: "Send email to Sarah Chen",
    detail: "Draft ready for approval",
    status: "pending",
  },
  {
    id: "ap-2",
    title: "Export weekly transcript summary",
    detail: "Generate Word (.docx) bundle",
    status: "pending",
  },
  {
    id: "ap-3",
    title: "Sync local schedule backup",
    detail: "Update browser storage snapshot",
    status: "pending",
  },
];

export const DEFAULT_OPERATIONS: OperationItem[] = [
  {
    id: "op-archive",
    title: "Transcript archive ready",
    detail: "Local storage index synchronized",
    progress: 100,
    paused: false,
    system: true,
  },
  {
    id: "op-kit",
    title: "Offline Whisper kit",
    detail: "Bundle verified for download",
    progress: 100,
    paused: false,
    system: true,
  },
];

export const DEFAULT_SETTINGS: CommandSettings = {
  autoApprove: false,
  speakResponses: false,
  freeHand: false,
  manualOverride: false,
  weatherCity: "Dhaka",
};

export const DEFAULT_LOOK: LookSettings = {
  theme: "cyan",
  bgPattern: "grid",
  motion: "full",
  scanlines: false,
  centerStyle: "arc",
  panelStyle: "hud",
  guideLines: true,
  parallax: true,
};

export const DEFAULT_PROFILE: MemoryProfile = {
  assistantName: "AUDIO // CORE",
  userName: "Operator",
};

export const DEFAULT_MEMORIES: MemoryEntry[] = [
  {
    id: "mem-1",
    category: "preference",
    key: "Default Export",
    value: "Word (.docx) formatted transcript report",
    updatedAt: "2026-12-26T00:00:00.000Z",
  },
  {
    id: "mem-2",
    category: "fact",
    key: "Offline Engine",
    value: "Flask + OpenAI Whisper + python-docx bundle",
    updatedAt: "2026-12-26T00:00:00.000Z",
  },
];

export function loadCommandState(): PersistedCommandState {
  const defaults: PersistedCommandState = {
    devices: DEFAULT_DEVICES,
    schedule: DEFAULT_SCHEDULE,
    alerts: DEFAULT_ALERTS,
    tasks: DEFAULT_TASKS,
    approvals: DEFAULT_APPROVALS,
    operations: DEFAULT_OPERATIONS,
    settings: DEFAULT_SETTINGS,
    look: DEFAULT_LOOK,
    profile: DEFAULT_PROFILE,
    memories: DEFAULT_MEMORIES,
  };
  try {
    const raw = window.localStorage.getItem(COMMAND_STATE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedCommandState>;
    const validTheme =
      parsed.look?.theme && parsed.look.theme in LOOK_THEME_META
        ? parsed.look.theme
        : DEFAULT_LOOK.theme;
    const validPattern =
      parsed.look?.bgPattern &&
      ["grid", "hex", "stars", "plain"].includes(parsed.look.bgPattern)
        ? parsed.look.bgPattern
        : DEFAULT_LOOK.bgPattern;
    const validMotion =
      parsed.look?.motion && ["full", "calm", "still"].includes(parsed.look.motion)
        ? parsed.look.motion
        : DEFAULT_LOOK.motion;

    const validCenter =
      parsed.look?.centerStyle &&
      ["arc", "reactor", "compact"].includes(parsed.look.centerStyle)
        ? parsed.look.centerStyle
        : DEFAULT_LOOK.centerStyle;
    const validPanel =
      parsed.look?.panelStyle &&
      ["hud", "classic"].includes(parsed.look.panelStyle)
        ? parsed.look.panelStyle
        : DEFAULT_LOOK.panelStyle;

    return {
      devices:
        Array.isArray(parsed.devices) && parsed.devices.length > 0
          ? parsed.devices
          : DEFAULT_DEVICES,
      schedule: Array.isArray(parsed.schedule) ? parsed.schedule : DEFAULT_SCHEDULE,
      alerts: Array.isArray(parsed.alerts) ? parsed.alerts : DEFAULT_ALERTS,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : DEFAULT_TASKS,
      approvals: Array.isArray(parsed.approvals) ? parsed.approvals : DEFAULT_APPROVALS,
      operations:
        Array.isArray(parsed.operations) && parsed.operations.length > 0
          ? parsed.operations
          : DEFAULT_OPERATIONS,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
      },
      look: {
        theme: validTheme,
        bgPattern: validPattern,
        motion: validMotion,
        scanlines: Boolean(parsed.look?.scanlines),
        centerStyle: validCenter,
        panelStyle: validPanel,
        guideLines:
          typeof parsed.look?.guideLines === "boolean"
            ? parsed.look.guideLines
            : DEFAULT_LOOK.guideLines,
        parallax:
          typeof parsed.look?.parallax === "boolean"
            ? parsed.look.parallax
            : DEFAULT_LOOK.parallax,
      },
      profile: {
        assistantName:
          typeof parsed.profile?.assistantName === "string" &&
          parsed.profile.assistantName.trim()
            ? parsed.profile.assistantName.trim().slice(0, 28)
            : DEFAULT_PROFILE.assistantName,
        userName:
          typeof parsed.profile?.userName === "string" && parsed.profile.userName.trim()
            ? parsed.profile.userName.trim().slice(0, 28)
            : DEFAULT_PROFILE.userName,
      },
      memories: Array.isArray(parsed.memories) ? parsed.memories : DEFAULT_MEMORIES,
    };
  } catch {
    return defaults;
  }
}

export function saveCommandState(state: PersistedCommandState): void {
  try {
    window.localStorage.setItem(COMMAND_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function mapWmoCodeToLabel(code: number): string {
  if (code === 0) return "Clear";
  if (code <= 3) return "Partly cloudy";
  if (code <= 48) return "Foggy";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Showers";
  if (code <= 86) return "Snow showers";
  if (code >= 95) return "Thunderstorm";
  return "Cloudy";
}
