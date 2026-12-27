import { useEffect, useState } from "react";
import {
  Bell,
  Brain,
  Calendar,
  Check,
  CheckSquare,
  CloudSun,
  Copy,
  Download,
  FileAudio,
  FileText,
  Hand,
  Maximize2,
  Mic,
  Monitor,
  Palette,
  Plug,
  Plus,
  Power,
  Puzzle,
  Radar,
  RotateCcw,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { LOOK_THEME_META } from "../lib/commandData";
import {
  ALLOWED_AUDIO_EXTS,
  ALLOWED_TEXT_EXTS,
  formatBytes,
  MAX_TEXT_CHARS,
  TEXTAREA_DISPLAY_CAP,
} from "../lib/mediaLimits";
import type {
  CalendarEventInput,
  GoogleCalendarEvent,
  GoogleTask,
  GoogleTaskList,
  TaskInput,
} from "../lib/googleWorkspace";
import { GoogleCalendarPanel } from "./GoogleCalendarPanel";
import { GoogleTasksPanel } from "./GoogleTasksPanel";
import { VoiceCommandModule } from "./VoiceCommandModule";
import type {
  AlertItem,
  CommandSettings,
  ConfirmRequest,
  CustomVoiceRule,
  DeviceItem,
  HudStatus,
  LanguageCode,
  LookBgPattern,
  LookCenterStyle,
  LookMotion,
  LookPanelStyle,
  LookSettings,
  LookThemePreset,
  MemoryCategory,
  MemoryEntry,
  MemoryProfile,
  ModelSize,
  ScheduleEvent,
  ServerHealth,
  TaskItem,
  VoiceCommandLang,
  VoiceCommandLogEntry,
  WeatherState,
} from "../types";

export type ActiveModalId =
  | null
  | "calendar"
  | "alerts"
  | "tasks"
  | "devices"
  | "stt"
  | "tts"
  | "weather"
  | "look"
  | "memory"
  | "plugins"
  | "setup"
  | "controls"
  | "screen"
  | "voice";

const TTS_VOICES = [
  { id: "Kore", label: "Kore (Clear Female)" },
  { id: "Zephyr", label: "Zephyr (Bright Female)" },
  { id: "Puck", label: "Puck (Expressive Male)" },
  { id: "Charon", label: "Charon (Deep Male)" },
  { id: "Fenrir", label: "Fenrir (Bold Male)" },
] as const;

const TTS_LANGUAGES = [
  { code: "en-US", label: "English (US)" },
  { code: "bn-BD", label: "Bengali (BD)" },
  { code: "hi-IN", label: "Hindi (IN)" },
] as const;

const TTS_STYLES = [
  { value: "", label: "Neutral (Default)" },
  { value: "Clear, professional narrator", label: "Professional Narrator" },
  { value: "Warm, friendly conversational tone", label: "Warm & Friendly" },
  { value: "Calm, measured, and slow pace", label: "Calm & Slow" },
  { value: "Energetic and upbeat presenter", label: "Energetic" },
] as const;

interface ModalShellProps {
  title: string;
  icon: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
}

function ModalShell({ title, icon, onClose, wide = false, children }: ModalShellProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`hud-panel hud-modal-brackets w-full ${
          wide ? "max-w-3xl" : "max-w-xl"
        } max-h-[84vh] flex flex-col overflow-hidden border-[var(--hud-cyan)]/55`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="h-[2px] w-full shrink-0 bg-gradient-to-r from-transparent via-[var(--hud-cyan)] to-transparent opacity-90"
        />
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--hud-cyan)]/28 shrink-0">
          <h2 className="font-display text-sm font-bold tracking-[0.15em] text-white hud-text-glow uppercase flex items-center gap-2">
            <span className="inline-flex items-center text-[var(--hud-cyan)] shrink-0">{icon}</span>
            <span>{title}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 border border-[var(--hud-cyan)]/35 bg-[#00070d]/85 text-[#9be4f8] hover:text-white hover:border-[var(--hud-cyan)] flex items-center justify-center shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

interface CommandModalsProps {
  activeModal: ActiveModalId;
  onClose: () => void;

  // Calendar
  schedule: ScheduleEvent[];
  onAddEvent: (time: string, title: string, subtitle: string) => void;
  onToggleEvent: (id: string) => void;
  onDeleteEvent: (id: string) => void;

  // Alerts
  alerts: AlertItem[];
  onRunAlertAction: (alert: AlertItem) => void;
  onResolveAlert: (id: string) => void;
  onClearResolvedAlerts: () => void;

  // Tasks
  tasks: TaskItem[];
  onAddTask: (title: string, due: string) => void;
  onUpdateTaskProgress: (id: string, progress: number) => void;
  onDeleteTask: (id: string) => void;

  // Devices
  devices: DeviceItem[];
  onToggleDevice: (id: string) => void;
  onAddDevice: (name: string, category: string) => void;
  onDeleteDevice: (id: string) => void;

  // Weather
  weather: WeatherState;
  onSetWeatherCity: (city: string) => void;

  // Audio-to-Text Studio
  audioFile: File | null;
  audioUrl: string | null;
  modelSize: ModelSize;
  language: LanguageCode;
  includeTimestamps: boolean;
  status: HudStatus;
  decodeProgress: number;
  transcript: string;
  copied: boolean;
  exportingDocx: boolean;
  errorMsg: string | null;
  recording: boolean;
  onTriggerUpload: () => void;
  onClearAudio: () => void;
  onToggleRecording: () => void;
  onChangeModel: (m: ModelSize) => void;
  onChangeLanguage: (l: LanguageCode) => void;
  onChangeTimestamps: (checked: boolean) => void;
  onTranscribe: () => void;
  onChangeTranscript: (val: string) => void;
  onCopyTranscript: () => void;
  onExportTxt: () => void;
  onExportDocx: () => void;
  onDropAudioFile: (file: File) => void;

  // Text-to-Audio Studio
  ttsText: string;
  ttsFile: File | null;
  ttsCharCount: number;
  ttsIsLargePreview: boolean;
  ttsReadingFile: boolean;
  ttsVoice: string;
  ttsLanguage: string;
  ttsStyle: string;
  ttsGenerating: boolean;
  ttsProgress: string | null;
  ttsAudioUrl: string | null;
  ttsError: string | null;
  onChangeTtsText: (val: string) => void;
  onTriggerTtsUpload: () => void;
  onDropTtsFile: (file: File) => void;
  onClearTtsFile: () => void;
  onChangeTtsVoice: (val: string) => void;
  onChangeTtsLanguage: (val: string) => void;
  onChangeTtsStyle: (val: string) => void;
  onUseTranscriptForTts: () => void;
  onGenerateTts: () => void;
  onCancelTts: () => void;
  onDownloadTtsWav: () => void;
  onClearTts: () => void;

  // Look / Appearance (Mark LVIII)
  look: LookSettings;
  onChangeLook: (next: LookSettings) => void;
  onResetLook: () => void;

  // Memory & Identity (Mark LVIII)
  profile: MemoryProfile;
  memories: MemoryEntry[];
  onChangeProfile: (next: MemoryProfile) => void;
  onAddMemory: (category: MemoryCategory, key: string, value: string) => void;
  onDeleteMemory: (id: string) => void;
  onClearAllMemories: () => void;

  // Mark LVIII Dock Panels (Plugins / Setup / Controls / Screen)
  health: ServerHealth | null;
  apiMode: "checking" | "live" | "static" | "auth";
  settings: CommandSettings;
  onToggleSetting: (key: "autoApprove" | "speakResponses" | "freeHand") => void;
  onOpenModal: (id: ActiveModalId) => void;
  onOpenTab: (tab: "command" | "python" | "guide" | "history") => void;
  onDownloadPythonZip: () => void;
  downloadingZip: boolean;
  onSystemScan: () => void;
  scanning: boolean;
  onEmergencyStop: () => void;
  onTakeControl: () => void;
  onToggleVoiceCommand: () => void;
  voiceActive: boolean;
  historyCount: number;

  // Voice Command Module
  speechSupported: boolean;
  voiceInterim: string;
  voiceLang: VoiceCommandLang;
  voiceLog: VoiceCommandLogEntry[];
  customVoiceRules: CustomVoiceRule[];
  onChangeVoiceLang: (lang: VoiceCommandLang) => void;
  onExecuteVoiceCommand: (rawText: string, source: "mic" | "text" | "preset") => void;
  onClearVoiceLog: () => void;
  onAddCustomVoiceRule: (phrase: string, actionId: CustomVoiceRule["actionId"]) => void;
  onDeleteCustomVoiceRule: (id: string) => void;

  // Google Workspace (Calendar & Tasks)
  googleCheckingAuth: boolean;
  googleNeedsAuth: boolean;
  googleUserEmail: string | null;
  googleIsSigningIn: boolean;
  googleAuthNotice: string | null;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  googleEvents: GoogleCalendarEvent[];
  googleCalendarTitle: string | null;
  googleCalendarTimeZone: string | null;
  googleEventsLastSyncedAt: string | null;
  googleEventsLoading: boolean;
  googleEventsError: string | null;
  onRefreshGoogleEvents: () => void;
  onCreateGoogleEvent: (input: CalendarEventInput) => Promise<void>;
  onUpdateGoogleEvent: (eventId: string, input: CalendarEventInput) => Promise<void>;
  onDeleteGoogleEvent: (eventId: string) => Promise<void>;
  googleTaskLists: GoogleTaskList[];
  googleSelectedListId: string;
  onSelectGoogleTaskList: (listId: string) => void;
  onCreateGoogleTaskList: (title: string) => Promise<void>;
  googleTasks: GoogleTask[];
  googleTasksLoading: boolean;
  googleTasksError: string | null;
  onRefreshGoogleTasks: () => void;
  onCreateGoogleTask: (input: TaskInput) => Promise<void>;
  onUpdateGoogleTask: (taskId: string, patch: Partial<TaskInput>) => Promise<void>;
  onDeleteGoogleTask: (taskId: string) => Promise<void>;
  onRequestConfirm: (req: ConfirmRequest) => void;
}

export function CommandModals(props: CommandModalsProps) {
  const [evTime, setEvTime] = useState("15:00");
  const [evTitle, setEvTitle] = useState("");
  const [evSub, setEvSub] = useState("");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState("Today");

  const [devName, setDevName] = useState("");
  const [devCat, setDevCat] = useState("Workspace");

  const [cityInput, setCityInput] = useState(props.weather.city);

  const [memCat, setMemCat] = useState<MemoryCategory>("note");
  const [memKey, setMemKey] = useState("");
  const [memValue, setMemValue] = useState("");
  const [memSearch, setMemSearch] = useState("");
  const [calendarSource, setCalendarSource] = useState<"google" | "local">("google");
  const [tasksSource, setTasksSource] = useState<"google" | "local">("google");

  useEffect(() => {
    setCityInput(props.weather.city);
  }, [props.weather.city]);

  if (!props.activeModal) return null;

  if (props.activeModal === "calendar") {
    return (
      <ModalShell
        title="Google Calendar & Schedule"
        icon={<Calendar className="w-4 h-4" />}
        onClose={props.onClose}
        wide
      >
        <div className="flex items-center gap-1.5 mb-3 pb-2 border-b border-[var(--hud-cyan)]/22">
          <button
            type="button"
            onClick={() => setCalendarSource("google")}
            className={`px-3 py-1 border font-display text-[10px] font-bold tracking-[0.12em] uppercase whitespace-nowrap ${
              calendarSource === "google"
                ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/16 text-white"
                : "border-[var(--hud-cyan)]/22 bg-[#00070d]/70 text-[#8bc8db] hover:text-white"
            }`}
          >
            Google Calendar
          </button>
          <button
            type="button"
            onClick={() => setCalendarSource("local")}
            className={`px-3 py-1 border font-display text-[10px] font-bold tracking-[0.12em] uppercase whitespace-nowrap ${
              calendarSource === "local"
                ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/16 text-white"
                : "border-[var(--hud-cyan)]/22 bg-[#00070d]/70 text-[#8bc8db] hover:text-white"
            }`}
          >
            {`Local (${props.schedule.length})`}
          </button>
        </div>

        {calendarSource === "google" ? (
          <GoogleCalendarPanel
            isCheckingAuth={props.googleCheckingAuth}
            needsAuth={props.googleNeedsAuth}
            userEmail={props.googleUserEmail}
            isSigningIn={props.googleIsSigningIn}
            authNotice={props.googleAuthNotice}
            onSignIn={props.onGoogleSignIn}
            onSignOut={props.onGoogleSignOut}
            events={props.googleEvents}
            calendarTitle={props.googleCalendarTitle}
            calendarTimeZone={props.googleCalendarTimeZone}
            lastSyncedAt={props.googleEventsLastSyncedAt}
            loading={props.googleEventsLoading}
            error={props.googleEventsError}
            onRefresh={props.onRefreshGoogleEvents}
            onCreateEvent={props.onCreateGoogleEvent}
            onUpdateEvent={props.onUpdateGoogleEvent}
            onDeleteEvent={props.onDeleteGoogleEvent}
            onRequestConfirm={props.onRequestConfirm}
          />
        ) : (
        <>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!evTitle.trim()) return;
            props.onAddEvent(evTime || "09:00", evTitle.trim(), evSub.trim() || "Scheduled event");
            setEvTitle("");
            setEvSub("");
          }}
          className="grid grid-cols-1 sm:grid-cols-[90px_1fr_1fr_auto] gap-2 mb-4 pb-4 border-b border-[#00f0ff]/20"
        >
          <input
            type="time"
            value={evTime}
            onChange={(e) => setEvTime(e.target.value)}
            className="bg-[#020814] border border-[#00f0ff]/35 px-2 py-1.5 font-hud-mono text-xs text-white focus:outline-none focus:border-[#00f0ff]"
            required
          />
          <input
            type="text"
            value={evTitle}
            onChange={(e) => setEvTitle(e.target.value)}
            placeholder="Event title..."
            className="bg-[#020814] border border-[#00f0ff]/35 px-2.5 py-1.5 font-hud-mono text-xs text-white placeholder:text-[#558da3] focus:outline-none focus:border-[#00f0ff]"
            required
          />
          <input
            type="text"
            value={evSub}
            onChange={(e) => setEvSub(e.target.value)}
            placeholder="Notes (optional)"
            className="bg-[#020814] border border-[#00f0ff]/35 px-2.5 py-1.5 font-hud-mono text-xs text-white placeholder:text-[#558da3] focus:outline-none focus:border-[#00f0ff]"
          />
          <button
            type="submit"
            className="hud-btn-cut px-3 py-1.5 bg-[#00e8ff] text-[#021020] font-display text-[10px] font-bold tracking-[0.1em] uppercase flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>

        <div className="space-y-2">
          {props.schedule.length === 0 ? (
            <p className="font-hud-mono text-xs text-[#6faec4] py-6 text-center">
              No scheduled items yet. Add one above.
            </p>
          ) : (
            props.schedule.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-3 px-3 py-2 border border-[#00f0ff]/25 bg-[#020814]/75"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => props.onToggleEvent(ev.id)}
                    className={`px-2 py-1 border font-hud-mono text-xs tabular-nums shrink-0 ${
                      ev.done
                        ? "border-emerald-400/60 bg-emerald-950/40 text-emerald-300 line-through"
                        : "border-[#00f0ff]/35 bg-[#04142b] text-[#00f0ff]"
                    }`}
                    title="Toggle completed"
                  >
                    {ev.time}
                  </button>
                  <div className="min-w-0">
                    <div
                      className={`font-hud-mono text-xs truncate ${
                        ev.done ? "text-[#7ab6cc] line-through" : "text-white"
                      }`}
                    >
                      {ev.title}
                    </div>
                    <div className="font-hud-mono text-[10.5px] text-[#7ab6cc] truncate">
                      {ev.subtitle}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => props.onDeleteEvent(ev.id)}
                  className="text-[#6faec4] hover:text-red-300 shrink-0 p-1"
                  aria-label="Delete event"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
        </>
        )}
      </ModalShell>
    );
  }

  if (props.activeModal === "alerts") {
    const unresolved = props.alerts.filter((a) => !a.resolved);
    return (
      <ModalShell
        title="Important Alerts"
        icon={<Bell className="w-4 h-4" />}
        onClose={props.onClose}
      >
        <div className="flex items-center justify-between mb-3 pb-2 border-b border-[#00f0ff]/20 font-hud-mono text-xs text-[#7ab6cc]">
          <span>{unresolved.length} active alert(s)</span>
          <button
            type="button"
            onClick={props.onClearResolvedAlerts}
            className="text-[#00f0ff] hover:text-white"
          >
            Clear resolved
          </button>
        </div>

        <div className="space-y-2">
          {props.alerts.length === 0 ? (
            <p className="font-hud-mono text-xs text-[#6faec4] py-6 text-center">
              All clear. No alerts in queue.
            </p>
          ) : (
            props.alerts.map((al) => (
              <div
                key={al.id}
                className={`p-3 border flex items-center justify-between gap-3 ${
                  al.resolved
                    ? "border-emerald-400/30 bg-emerald-950/20 text-[#9ad5e8]"
                    : al.severity === "amber"
                    ? "border-amber-400/45 bg-amber-950/25 text-amber-100"
                    : "border-[#00f0ff]/35 bg-[#020814]/80 text-white"
                }`}
              >
                <div className="min-w-0">
                  <div className="font-hud-mono text-xs font-medium truncate">{al.title}</div>
                  <div className="font-hud-mono text-[10.5px] text-[#7ab6cc] truncate">
                    {al.resolved ? "Resolved" : al.detail}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!al.resolved && (
                    <button
                      type="button"
                      onClick={() => props.onRunAlertAction(al)}
                      className="px-2.5 py-1 border border-[#00f0ff]/45 bg-[#00f0ff]/12 text-[#8ef7ff] font-hud-mono text-[10.5px] hover:bg-[#00f0ff]/24"
                    >
                      {al.actionLabel}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => props.onResolveAlert(al.id)}
                    className="px-2.5 py-1 border border-emerald-400/40 bg-emerald-950/30 text-emerald-200 font-hud-mono text-[10.5px] hover:bg-emerald-900/40"
                  >
                    {al.resolved ? "Done" : "Dismiss"}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </ModalShell>
    );
  }

  if (props.activeModal === "tasks") {
    return (
      <ModalShell
        title="Google Tasks & Task Manager"
        icon={<CheckSquare className="w-4 h-4" />}
        onClose={props.onClose}
        wide
      >
        <div className="flex items-center gap-1.5 mb-3 pb-2 border-b border-[var(--hud-cyan)]/22">
          <button
            type="button"
            onClick={() => setTasksSource("google")}
            className={`px-3 py-1 border font-display text-[10px] font-bold tracking-[0.12em] uppercase whitespace-nowrap ${
              tasksSource === "google"
                ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/16 text-white"
                : "border-[var(--hud-cyan)]/22 bg-[#00070d]/70 text-[#8bc8db] hover:text-white"
            }`}
          >
            Google Tasks
          </button>
          <button
            type="button"
            onClick={() => setTasksSource("local")}
            className={`px-3 py-1 border font-display text-[10px] font-bold tracking-[0.12em] uppercase whitespace-nowrap ${
              tasksSource === "local"
                ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/16 text-white"
                : "border-[var(--hud-cyan)]/22 bg-[#00070d]/70 text-[#8bc8db] hover:text-white"
            }`}
          >
            {`Local (${props.tasks.length})`}
          </button>
        </div>

        {tasksSource === "google" ? (
          <GoogleTasksPanel
            isCheckingAuth={props.googleCheckingAuth}
            needsAuth={props.googleNeedsAuth}
            userEmail={props.googleUserEmail}
            isSigningIn={props.googleIsSigningIn}
            authNotice={props.googleAuthNotice}
            onSignIn={props.onGoogleSignIn}
            onSignOut={props.onGoogleSignOut}
            taskLists={props.googleTaskLists}
            selectedListId={props.googleSelectedListId}
            onSelectList={props.onSelectGoogleTaskList}
            onCreateList={props.onCreateGoogleTaskList}
            tasks={props.googleTasks}
            loading={props.googleTasksLoading}
            error={props.googleTasksError}
            onRefresh={props.onRefreshGoogleTasks}
            onCreateTask={props.onCreateGoogleTask}
            onUpdateTask={props.onUpdateGoogleTask}
            onDeleteTask={props.onDeleteGoogleTask}
            onRequestConfirm={props.onRequestConfirm}
          />
        ) : (
        <>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!taskTitle.trim()) return;
            props.onAddTask(taskTitle.trim(), taskDue.trim() || "Today");
            setTaskTitle("");
          }}
          className="grid grid-cols-1 sm:grid-cols-[1fr_140px_auto] gap-2 mb-4 pb-4 border-b border-[#00f0ff]/20"
        >
          <input
            type="text"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="New task title..."
            className="bg-[#020814] border border-[#00f0ff]/35 px-2.5 py-1.5 font-hud-mono text-xs text-white placeholder:text-[#558da3] focus:outline-none focus:border-[#00f0ff]"
            required
          />
          <input
            type="text"
            value={taskDue}
            onChange={(e) => setTaskDue(e.target.value)}
            placeholder="Due label"
            className="bg-[#020814] border border-[#00f0ff]/35 px-2.5 py-1.5 font-hud-mono text-xs text-white placeholder:text-[#558da3] focus:outline-none focus:border-[#00f0ff]"
          />
          <button
            type="submit"
            className="hud-btn-cut px-3 py-1.5 bg-[#00e8ff] text-[#021020] font-display text-[10px] font-bold tracking-[0.1em] uppercase flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>

        <div className="space-y-2.5">
          {props.tasks.map((tk) => (
            <div
              key={tk.id}
              className="p-3 border border-[#00f0ff]/25 bg-[#020814]/80 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-hud-mono text-xs text-white truncate">{tk.title}</div>
                  <div className="font-hud-mono text-[10px] text-[#7ab6cc]">{tk.due}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-hud-mono text-xs text-[#00f0ff] tabular-nums">
                    {tk.progress}%
                  </span>
                  <button
                    type="button"
                    onClick={() => props.onDeleteTask(tk.id)}
                    className="text-[#6faec4] hover:text-red-300 p-1"
                    aria-label="Delete task"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={tk.progress}
                onChange={(e) => props.onUpdateTaskProgress(tk.id, Number(e.target.value))}
                className="w-full accent-[#00f0ff]"
                aria-label={`Progress for ${tk.title}`}
              />
            </div>
          ))}
        </div>
        </>
        )}
      </ModalShell>
    );
  }

  if (props.activeModal === "devices") {
    return (
      <ModalShell
        title="Connected Apps & Devices"
        icon={<Plug className="w-4 h-4" />}
        onClose={props.onClose}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!devName.trim()) return;
            props.onAddDevice(devName.trim(), devCat.trim() || "Integration");
            setDevName("");
          }}
          className="grid grid-cols-1 sm:grid-cols-[1fr_140px_auto] gap-2 mb-4 pb-4 border-b border-[#00f0ff]/20"
        >
          <input
            type="text"
            value={devName}
            onChange={(e) => setDevName(e.target.value)}
            placeholder="App or device name..."
            className="bg-[#020814] border border-[#00f0ff]/35 px-2.5 py-1.5 font-hud-mono text-xs text-white placeholder:text-[#558da3] focus:outline-none focus:border-[#00f0ff]"
            required
          />
          <input
            type="text"
            value={devCat}
            onChange={(e) => setDevCat(e.target.value)}
            placeholder="Category"
            className="bg-[#020814] border border-[#00f0ff]/35 px-2.5 py-1.5 font-hud-mono text-xs text-white placeholder:text-[#558da3] focus:outline-none focus:border-[#00f0ff]"
          />
          <button
            type="submit"
            className="hud-btn-cut px-3 py-1.5 bg-[#00e8ff] text-[#021020] font-display text-[10px] font-bold tracking-[0.1em] uppercase flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>

        <div className="space-y-2">
          {props.devices.map((dev) => (
            <div
              key={dev.id}
              className="flex items-center justify-between gap-3 px-3 py-2 border border-[#00f0ff]/25 bg-[#020814]/80"
            >
              <div className="min-w-0">
                <div className="font-hud-mono text-xs text-white truncate">{dev.name}</div>
                <div className="font-hud-mono text-[10px] text-[#7ab6cc]">{dev.category}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => props.onToggleDevice(dev.id)}
                  className={`px-3 py-1 border font-hud-mono text-[10.5px] ${
                    dev.online
                      ? "border-emerald-400/60 bg-emerald-950/35 text-emerald-300"
                      : "border-[#00f0ff]/25 bg-[#04142b] text-[#7ab6cc]"
                  }`}
                >
                  {dev.online ? "Online" : "Offline"}
                </button>
                <button
                  type="button"
                  onClick={() => props.onDeleteDevice(dev.id)}
                  className="text-[#6faec4] hover:text-red-300 p-1"
                  aria-label={`Remove ${dev.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </ModalShell>
    );
  }

  if (props.activeModal === "weather") {
    return (
      <ModalShell
        title="Weather Location"
        icon={<CloudSun className="w-4 h-4" />}
        onClose={props.onClose}
      >
        <p className="font-hud-mono text-xs text-[#7ab6cc] mb-3">
          Enter any city to load live weather conditions directly from Open-Meteo (no API key required).
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!cityInput.trim()) return;
            props.onSetWeatherCity(cityInput.trim());
            props.onClose();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={cityInput}
            onChange={(e) => setCityInput(e.target.value)}
            placeholder="e.g. Dhaka, London, Tokyo..."
            className="flex-1 bg-[#020814] border border-[#00f0ff]/40 px-3 py-2 font-hud-mono text-sm text-white focus:outline-none focus:border-[#00f0ff]"
            required
          />
          <button
            type="submit"
            className="hud-btn-cut px-4 py-2 bg-[#00e8ff] text-[#021020] font-display text-xs font-bold tracking-[0.12em] uppercase whitespace-nowrap"
          >
            Update
          </button>
        </form>
        {props.weather.error && (
          <p className="mt-3 font-hud-mono text-xs text-amber-300">{props.weather.error}</p>
        )}
      </ModalShell>
    );
  }

  if (props.activeModal === "look") {
    const themeKeys = Object.keys(LOOK_THEME_META) as LookThemePreset[];
    const patterns: Array<{ id: LookBgPattern; label: string; desc: string }> = [
      { id: "grid", label: "Grid", desc: "Classic HUD matrix" },
      { id: "hex", label: "Dots", desc: "Precision lattice" },
      { id: "stars", label: "Stars", desc: "Orbital deep field" },
      { id: "plain", label: "Plain", desc: "Clean focus glow" },
    ];
    const motions: Array<{ id: LookMotion; label: string }> = [
      { id: "full", label: "Full" },
      { id: "calm", label: "Calm" },
      { id: "still", label: "Still" },
    ];
    return (
      <ModalShell
        title="Appearance & Look"
        icon={<Palette className="w-4 h-4" />}
        onClose={props.onClose}
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="font-display text-[10px] font-bold tracking-[0.14em] text-[#00f0ff] uppercase">
              Theme Palette
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {themeKeys.map((key) => {
                const meta = LOOK_THEME_META[key];
                const active = props.look.theme === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => props.onChangeLook({ ...props.look, theme: key })}
                    className={`p-2 border text-left transition-colors ${
                      active
                        ? "border-white bg-[#0a2342] text-white"
                        : "border-[#00f0ff]/25 bg-[#020814]/80 text-[#9ad5e8] hover:border-[#00f0ff]/60"
                    }`}
                  >
                    <span
                      className="block w-full h-3 mb-1.5 border border-white/25"
                      style={{ backgroundColor: meta.swatch }}
                    />
                    <span className="block font-hud-mono text-[10px] truncate">{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-display text-[10px] font-bold tracking-[0.14em] text-[#00f0ff] uppercase">
              Background Pattern
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {patterns.map((p) => {
                const active = props.look.bgPattern === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => props.onChangeLook({ ...props.look, bgPattern: p.id })}
                    className={`px-2.5 py-2 border text-left transition-colors ${
                      active
                        ? "border-[#00f0ff] bg-[#00f0ff]/16 text-white"
                        : "border-[#00f0ff]/25 bg-[#020814]/80 text-[#9ad5e8] hover:border-[#00f0ff]/60"
                    }`}
                  >
                    <span className="block font-hud-mono text-xs">{p.label}</span>
                    <span className="block font-hud-mono text-[9.5px] text-[#7ab6cc]">
                      {p.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <div className="font-display text-[10px] font-bold tracking-[0.14em] text-[var(--hud-cyan)] uppercase">
                Centerpiece
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "arc", label: "Arc Core" },
                    { id: "reactor", label: "Reactor" },
                    { id: "compact", label: "Compact" },
                  ] as Array<{ id: LookCenterStyle; label: string }>
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => props.onChangeLook({ ...props.look, centerStyle: c.id })}
                    className={`py-1.5 px-1 border font-hud-mono text-[11px] whitespace-nowrap ${
                      props.look.centerStyle === c.id
                        ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/18 text-white"
                        : "border-[var(--hud-cyan)]/25 bg-[#00070d]/85 text-[#9ad5e8]"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-display text-[10px] font-bold tracking-[0.14em] text-[var(--hud-cyan)] uppercase">
                Panel Chrome
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "hud", label: "HUD Modules" },
                    { id: "classic", label: "Classic" },
                  ] as Array<{ id: LookPanelStyle; label: string }>
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => props.onChangeLook({ ...props.look, panelStyle: p.id })}
                    className={`py-1.5 px-2 border font-hud-mono text-[11px] whitespace-nowrap ${
                      props.look.panelStyle === p.id
                        ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/18 text-white"
                        : "border-[var(--hud-cyan)]/25 bg-[#00070d]/85 text-[#9ad5e8]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <div className="font-display text-[10px] font-bold tracking-[0.14em] text-[var(--hud-cyan)] uppercase">
                Motion Level
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {motions.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => props.onChangeLook({ ...props.look, motion: m.id })}
                    className={`py-1.5 border font-hud-mono text-xs ${
                      props.look.motion === m.id
                        ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/18 text-white"
                        : "border-[var(--hud-cyan)]/25 bg-[#00070d]/85 text-[#9ad5e8]"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-display text-[10px] font-bold tracking-[0.14em] text-[var(--hud-cyan)] uppercase">
                HUD Overlays
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    props.onChangeLook({ ...props.look, scanlines: !props.look.scanlines })
                  }
                  className={`py-1.5 border font-hud-mono text-[10.5px] ${
                    props.look.scanlines
                      ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/18 text-white"
                      : "border-[var(--hud-cyan)]/25 bg-[#00070d]/85 text-[#9ad5e8]"
                  }`}
                >
                  {`Lines ${props.look.scanlines ? "ON" : "OFF"}`}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    props.onChangeLook({ ...props.look, guideLines: !props.look.guideLines })
                  }
                  className={`py-1.5 border font-hud-mono text-[10.5px] ${
                    props.look.guideLines
                      ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/18 text-white"
                      : "border-[var(--hud-cyan)]/25 bg-[#00070d]/85 text-[#9ad5e8]"
                  }`}
                >
                  {`Guides ${props.look.guideLines ? "ON" : "OFF"}`}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    props.onChangeLook({ ...props.look, parallax: !props.look.parallax })
                  }
                  className={`py-1.5 border font-hud-mono text-[10.5px] ${
                    props.look.parallax
                      ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/18 text-white"
                      : "border-[var(--hud-cyan)]/25 bg-[#00070d]/85 text-[#9ad5e8]"
                  }`}
                >
                  {`Depth ${props.look.parallax ? "ON" : "OFF"}`}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[var(--hud-cyan)]/20">
            <span className="font-hud-mono text-[10.5px] text-[#7ab6cc]">
              Changes apply live and save automatically in this browser.
            </span>
            <button
              type="button"
              onClick={props.onResetLook}
              className="px-3 py-1.5 border border-[var(--hud-cyan)]/35 text-[#8ef7ff] hover:text-white font-hud-mono text-[11px] flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </ModalShell>
    );
  }

  if (props.activeModal === "plugins") {
    const pluginsList = [
      {
        id: "audio_to_text",
        file: "plugins/audio_to_text.py",
        desc: "Whisper transcription with timestamps, language detection, and formatted .docx export.",
        actionLabel: "Open Studio",
        onAction: () => props.onOpenModal("stt"),
      },
      {
        id: "text_to_audio",
        file: "plugins/text_to_audio.py",
        desc: "Gemini TTS speech synthesis with local Edge-TTS fallback and downloadable WAV output.",
        actionLabel: "Open Voice",
        onAction: () => props.onOpenModal("tts"),
      },
      {
        id: "audio_core_history",
        file: "plugins/audio_core_history.py",
        desc: "Persistent transcript archive with Undo stack and Confirm Gate wipe protection.",
        actionLabel: `History (${props.historyCount})`,
        onAction: () => {
          props.onClose();
          props.onOpenTab("history");
        },
      },
      {
        id: "audio_core_studio",
        file: "plugins/audio_core_studio.py",
        desc: "Runtime diagnostics and optional local Flask web studio launcher for offline use.",
        actionLabel: "Inspect Code",
        onAction: () => {
          props.onClose();
          props.onOpenTab("python");
        },
      },
    ];

    return (
      <ModalShell
        title="Mark LVIII Plugins"
        icon={<Puzzle className="w-4 h-4" />}
        onClose={props.onClose}
        wide
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--hud-cyan)]/20 font-hud-mono text-xs text-[#7ab6cc]">
            <span>4 active plugins inside Mark-LVIII-main/plugins/</span>
            <button
              type="button"
              onClick={props.onDownloadPythonZip}
              disabled={props.downloadingZip}
              className="px-2.5 py-1 border border-[var(--hud-cyan)]/45 bg-[var(--hud-cyan)]/14 text-white text-[11px] flex items-center gap-1 hover:bg-[var(--hud-cyan)]/24 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{props.downloadingZip ? "Packing..." : "Download Kit .ZIP"}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {pluginsList.map((pl) => (
              <div
                key={pl.id}
                className="p-3 border border-[var(--hud-cyan)]/28 bg-[#00070d]/85 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-[11px] font-bold tracking-[0.08em] text-white">
                      {pl.id}
                    </span>
                    <span className="font-hud-mono text-[9px] text-[#00ff88] tracking-[0.12em]">
                      ACTIVE
                    </span>
                  </div>
                  <div className="mt-0.5 font-hud-mono text-[10px] text-[var(--hud-cyan)]">
                    {pl.file}
                  </div>
                  <p className="mt-1.5 font-hud-mono text-[10.5px] leading-relaxed text-[#9ad5e8]">
                    {pl.desc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={pl.onAction}
                  className="hud-btn-cut px-3 py-1.5 border border-[var(--hud-cyan)]/45 bg-[var(--hud-cyan)]/12 text-white font-display text-[9.5px] font-bold tracking-[0.12em] uppercase hover:bg-[var(--hud-cyan)]/24 self-start"
                >
                  {pl.actionLabel}
                </button>
              </div>
            ))}
          </div>
        </div>
      </ModalShell>
    );
  }

  if (props.activeModal === "setup") {
    return (
      <ModalShell
        title="System Setup & Status"
        icon={<Settings className="w-4 h-4" />}
        onClose={props.onClose}
      >
        <div className="space-y-3 font-hud-mono text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 border border-[var(--hud-cyan)]/25 bg-[#00070d]/85">
              <div className="text-[9.5px] text-[#6aa7bd] uppercase">Backend API</div>
              <div className="mt-0.5 text-white font-bold uppercase">{props.apiMode}</div>
            </div>
            <div className="p-2.5 border border-[var(--hud-cyan)]/25 bg-[#00070d]/85">
              <div className="text-[9.5px] text-[#6aa7bd] uppercase">Gemini Engine</div>
              <div className="mt-0.5 text-white font-bold">
                {props.health?.hasApiKey ? "Configured (Server)" : "Offline / Checking"}
              </div>
            </div>
            <div className="p-2.5 border border-[var(--hud-cyan)]/25 bg-[#00070d]/85">
              <div className="text-[9.5px] text-[#6aa7bd] uppercase">Max Upload</div>
              <div className="mt-0.5 text-white font-bold">
                {props.health?.maxUploadMb ? `${props.health.maxUploadMb} MB` : "25 MB"}
              </div>
            </div>
            <div className="p-2.5 border border-[var(--hud-cyan)]/25 bg-[#00070d]/85">
              <div className="text-[9.5px] text-[#6aa7bd] uppercase">Offline Bundle</div>
              <div className="mt-0.5 text-white font-bold">Flask + Whisper + Mark LVIII</div>
            </div>
          </div>

          <div className="p-3 border border-[var(--hud-cyan)]/25 bg-[#00070d]/85 space-y-1.5">
            <div className="font-display text-[10px] font-bold tracking-[0.14em] text-[var(--hud-cyan)] uppercase">
              Local Desktop Launch (Mark-LVIII-main)
            </div>
            <p className="text-[11px] text-[#9ad5e8]">
              Run the native PyQt6 desktop assistant locally from the included repository:
            </p>
            <div className="p-2 bg-black/60 border border-[var(--hud-cyan)]/20 text-[#8ffcff] text-[11px] select-all">
              cd Mark-LVIII-main &amp;&amp; python setup.py &amp;&amp; python main.py
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={props.onDownloadPythonZip}
              disabled={props.downloadingZip}
              className="hud-btn-cut px-4 py-2 bg-[var(--hud-cyan)] text-[#000810] font-display text-[10px] font-extrabold tracking-[0.12em] uppercase flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{props.downloadingZip ? "Packing..." : "Download Python .ZIP"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                props.onClose();
                props.onOpenTab("guide");
              }}
              className="px-3.5 py-2 border border-[var(--hud-cyan)]/40 text-white hover:border-[var(--hud-cyan)] text-[11px]"
            >
              Open Install Guide
            </button>
          </div>
        </div>
      </ModalShell>
    );
  }

  if (props.activeModal === "controls") {
    return (
      <ModalShell
        title="HUD Controls & Safety"
        icon={<SlidersHorizontal className="w-4 h-4" />}
        onClose={props.onClose}
      >
        <div className="space-y-3 font-hud-mono text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => props.onToggleSetting("autoApprove")}
              className={`p-3 border text-left ${
                props.settings.autoApprove
                  ? "border-[#00ff88]/70 bg-emerald-950/35 text-emerald-100"
                  : "border-[var(--hud-cyan)]/28 bg-[#00070d]/85 text-[#9ad5e8]"
              }`}
            >
              <div className="font-bold text-white">Auto-approve</div>
              <div className="mt-0.5 text-[10.5px]">
                {props.settings.autoApprove ? "Active" : "Manual review"}
              </div>
            </button>

            <button
              type="button"
              onClick={() => props.onToggleSetting("speakResponses")}
              className={`p-3 border text-left ${
                props.settings.speakResponses
                  ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/16 text-white"
                  : "border-[var(--hud-cyan)]/28 bg-[#00070d]/85 text-[#9ad5e8]"
              }`}
            >
              <div className="font-bold text-white flex items-center gap-1.5">
                {props.settings.speakResponses ? (
                  <Volume2 className="w-3.5 h-3.5 text-[var(--hud-cyan)]" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span>Speak</span>
              </div>
              <div className="mt-0.5 text-[10.5px]">
                {props.settings.speakResponses ? "Voice feedback ON" : "Silent mode"}
              </div>
            </button>

            <button
              type="button"
              onClick={() => props.onToggleSetting("freeHand")}
              className={`p-3 border text-left ${
                props.settings.freeHand
                  ? "border-[#00ff88]/70 bg-emerald-950/35 text-emerald-100"
                  : "border-[var(--hud-cyan)]/28 bg-[#00070d]/85 text-[#9ad5e8]"
              }`}
            >
              <div className="font-bold text-white flex items-center gap-1.5">
                <Hand className="w-3.5 h-3.5" />
                <span>Free Hand</span>
              </div>
              <div className="mt-0.5 text-[10.5px]">
                {props.settings.freeHand ? "Continuous mic" : "Single command"}
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
            <button
              type="button"
              onClick={() => props.onOpenModal("voice")}
              className="px-3 py-2 border border-[var(--hud-cyan)]/40 bg-[#00070d]/85 text-white hover:border-[var(--hud-cyan)] flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5 text-[var(--hud-cyan)]" />
              <span>Voice Module</span>
            </button>
            <button
              type="button"
              onClick={() => {
                props.onClose();
                props.onToggleVoiceCommand();
              }}
              className="px-3 py-2 border border-[var(--hud-cyan)]/40 bg-[#00070d]/85 text-white hover:border-[var(--hud-cyan)] flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5 text-[var(--hud-cyan)]" />
              <span>{props.voiceActive ? "Stop Voice" : "Quick Mic"}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenModal("calendar")}
              className="px-3 py-2 border border-[var(--hud-cyan)]/40 bg-[#00070d]/85 text-white hover:border-[var(--hud-cyan)] flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Calendar className="w-3.5 h-3.5 text-[var(--hud-cyan)]" />
              <span>Open Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                props.onClose();
                props.onSystemScan();
              }}
              className="px-3 py-2 border border-[var(--hud-cyan)]/40 bg-[#00070d]/85 text-white hover:border-[var(--hud-cyan)] flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Radar className={`w-3.5 h-3.5 text-[var(--hud-cyan)] ${props.scanning ? "animate-spin" : ""}`} />
              <span>System Scan</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--hud-cyan)]/20">
            <button
              type="button"
              onClick={() => {
                props.onEmergencyStop();
                props.onClose();
              }}
              className="hud-btn-cut py-2.5 px-3 bg-gradient-to-r from-red-800 via-red-600 to-red-800 text-white font-display text-[10px] font-extrabold tracking-[0.12em] uppercase flex items-center justify-center gap-1.5"
            >
              <Power className="w-3.5 h-3.5" />
              <span>Emergency Stop</span>
            </button>
            <button
              type="button"
              onClick={() => {
                props.onTakeControl();
                props.onClose();
              }}
              className="hud-btn-cut py-2.5 px-3 bg-gradient-to-r from-[#064e7c] via-[#0284c7] to-[#064e7c] text-white font-display text-[10px] font-bold tracking-[0.12em] uppercase flex items-center justify-center gap-1.5"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Take Control</span>
            </button>
          </div>
        </div>
      </ModalShell>
    );
  }

  if (props.activeModal === "screen") {
    const toggleFullscreen = () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    };

    return (
      <ModalShell
        title="Screen & Workspace"
        icon={<Monitor className="w-4 h-4" />}
        onClose={props.onClose}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 font-hud-mono text-xs">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-3 border border-[var(--hud-cyan)]/40 bg-[#00070d]/85 text-left hover:border-[var(--hud-cyan)] flex items-center justify-between gap-2"
          >
            <div>
              <div className="text-white font-bold">Fullscreen HUD</div>
              <div className="text-[10.5px] text-[#7ab6cc]">Toggle immersion mode</div>
            </div>
            <Maximize2 className="w-4 h-4 text-[var(--hud-cyan)]" />
          </button>

          <button
            type="button"
            onClick={() => props.onOpenModal("stt")}
            className="p-3 border border-[var(--hud-cyan)]/40 bg-[#00070d]/85 text-left hover:border-[var(--hud-cyan)] flex items-center justify-between gap-2"
          >
            <div>
              <div className="text-white font-bold">Audio-to-Text Studio</div>
              <div className="text-[10.5px] text-[#7ab6cc]">Expanded editor &amp; .DOCX</div>
            </div>
            <Mic className="w-4 h-4 text-[var(--hud-cyan)]" />
          </button>

          <button
            type="button"
            onClick={() => props.onOpenModal("tts")}
            className="p-3 border border-[var(--hud-cyan)]/40 bg-[#00070d]/85 text-left hover:border-[var(--hud-cyan)] flex items-center justify-between gap-2"
          >
            <div>
              <div className="text-white font-bold">Text-to-Audio Studio</div>
              <div className="text-[10.5px] text-[#7ab6cc]">Speech synthesis &amp; .WAV</div>
            </div>
            <Volume2 className="w-4 h-4 text-[var(--hud-cyan)]" />
          </button>

          <button
            type="button"
            onClick={() => {
              props.onClose();
              props.onOpenTab("python");
            }}
            className="p-3 border border-[var(--hud-cyan)]/40 bg-[#00070d]/85 text-left hover:border-[var(--hud-cyan)] flex items-center justify-between gap-2"
          >
            <div>
              <div className="text-white font-bold">Python &amp; Plugin Viewer</div>
              <div className="text-[10.5px] text-[#7ab6cc]">Browse all 11 bundle files</div>
            </div>
            <FileText className="w-4 h-4 text-[var(--hud-cyan)]" />
          </button>
        </div>
      </ModalShell>
    );
  }

  if (props.activeModal === "memory") {
    const q = memSearch.trim().toLowerCase();
    const filtered = q
      ? props.memories.filter(
          (m) =>
            m.key.toLowerCase().includes(q) ||
            m.value.toLowerCase().includes(q) ||
            m.category.toLowerCase().includes(q)
        )
      : props.memories;

    return (
      <ModalShell
        title="Memory & Identity"
        icon={<Brain className="w-4 h-4" />}
        onClose={props.onClose}
        wide
      >
        <div className="space-y-4">
          {/* Identity Profile */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 border border-[#00f0ff]/25 bg-[#020814]/75">
            <label className="space-y-1">
              <span className="block font-display text-[9.5px] tracking-[0.14em] text-[#00f0ff] uppercase">
                Assistant Name
              </span>
              <input
                type="text"
                value={props.profile.assistantName}
                maxLength={28}
                onChange={(e) =>
                  props.onChangeProfile({ ...props.profile, assistantName: e.target.value })
                }
                className="w-full bg-[#041022] border border-[#00f0ff]/35 px-2.5 py-1.5 font-hud-mono text-xs text-white focus:outline-none focus:border-[#00f0ff]"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-display text-[9.5px] tracking-[0.14em] text-[#00f0ff] uppercase">
                Your Name
              </span>
              <input
                type="text"
                value={props.profile.userName}
                maxLength={28}
                onChange={(e) =>
                  props.onChangeProfile({ ...props.profile, userName: e.target.value })
                }
                className="w-full bg-[#041022] border border-[#00f0ff]/35 px-2.5 py-1.5 font-hud-mono text-xs text-white focus:outline-none focus:border-[#00f0ff]"
              />
            </label>
          </div>

          {/* Add Memory Entry */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!memKey.trim() || !memValue.trim()) return;
              props.onAddMemory(memCat, memKey.trim(), memValue.trim());
              setMemKey("");
              setMemValue("");
            }}
            className="grid grid-cols-1 sm:grid-cols-[120px_1fr_1.4fr_auto] gap-2 pb-3 border-b border-[#00f0ff]/20"
          >
            <select
              value={memCat}
              onChange={(e) => setMemCat(e.target.value as MemoryCategory)}
              className="bg-[#020814] border border-[#00f0ff]/35 px-2 py-1.5 font-hud-mono text-xs text-white focus:outline-none focus:border-[#00f0ff]"
            >
              <option value="note">Note</option>
              <option value="preference">Preference</option>
              <option value="fact">Fact</option>
              <option value="contact">Contact</option>
            </select>
            <input
              type="text"
              value={memKey}
              onChange={(e) => setMemKey(e.target.value)}
              placeholder="Label (e.g. Client)"
              className="bg-[#020814] border border-[#00f0ff]/35 px-2.5 py-1.5 font-hud-mono text-xs text-white placeholder:text-[#558da3] focus:outline-none focus:border-[#00f0ff]"
              required
            />
            <input
              type="text"
              value={memValue}
              onChange={(e) => setMemValue(e.target.value)}
              placeholder="Value to remember..."
              className="bg-[#020814] border border-[#00f0ff]/35 px-2.5 py-1.5 font-hud-mono text-xs text-white placeholder:text-[#558da3] focus:outline-none focus:border-[#00f0ff]"
              required
            />
            <button
              type="submit"
              className="hud-btn-cut px-3 py-1.5 bg-[#00e8ff] text-[#021020] font-display text-[10px] font-bold tracking-[0.1em] uppercase flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
          </form>

          {/* Search & Wipe */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-[#6faec4] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={memSearch}
                onChange={(e) => setMemSearch(e.target.value)}
                placeholder="Search saved memories..."
                className="w-full bg-[#020814] border border-[#00f0ff]/30 pl-8 pr-2.5 py-1 font-hud-mono text-xs text-white placeholder:text-[#558da3] focus:outline-none focus:border-[#00f0ff]"
              />
            </div>
            <button
              type="button"
              onClick={props.onClearAllMemories}
              disabled={props.memories.length === 0}
              className="px-2.5 py-1 border border-red-400/45 text-red-200 hover:bg-red-950/40 font-hud-mono text-[11px] disabled:opacity-40"
            >
              Wipe all ({props.memories.length})
            </button>
          </div>

          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {filtered.length === 0 ? (
              <p className="font-hud-mono text-xs text-[#6faec4] py-6 text-center">
                No matching memories saved locally.
              </p>
            ) : (
              filtered.map((m) => (
                <div
                  key={m.id}
                  className="px-3 py-2 border border-[#00f0ff]/25 bg-[#020814]/80 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-hud-mono text-[9.5px] uppercase px-1.5 py-0.2 border border-[#00f0ff]/35 text-[#8ef7ff]">
                        {m.category}
                      </span>
                      <span className="font-hud-mono text-xs text-white font-medium truncate">
                        {m.key}
                      </span>
                    </div>
                    <div className="mt-0.5 font-hud-mono text-[11px] text-[#9ad5e8] break-words">
                      {m.value}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => props.onDeleteMemory(m.id)}
                    className="text-[#6faec4] hover:text-red-300 shrink-0 p-1"
                    aria-label={`Delete memory ${m.key}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </ModalShell>
    );
  }

  if (props.activeModal === "stt") {
    return (
      <SttStudioModal
        audioFile={props.audioFile}
        audioUrl={props.audioUrl}
        modelSize={props.modelSize}
        language={props.language}
        includeTimestamps={props.includeTimestamps}
        status={props.status}
        decodeProgress={props.decodeProgress}
        transcript={props.transcript}
        copied={props.copied}
        exportingDocx={props.exportingDocx}
        errorMsg={props.errorMsg}
        recording={props.recording}
        onClose={props.onClose}
        onTriggerUpload={props.onTriggerUpload}
        onDropAudioFile={props.onDropAudioFile}
        onClearAudio={props.onClearAudio}
        onToggleRecording={props.onToggleRecording}
        onChangeModel={props.onChangeModel}
        onChangeLanguage={props.onChangeLanguage}
        onChangeTimestamps={props.onChangeTimestamps}
        onTranscribe={props.onTranscribe}
        onChangeTranscript={props.onChangeTranscript}
        onCopyTranscript={props.onCopyTranscript}
        onExportTxt={props.onExportTxt}
        onExportDocx={props.onExportDocx}
      />
    );
  }

  if (props.activeModal === "tts") {
    return (
      <TtsStudioModal
        transcript={props.transcript}
        ttsText={props.ttsText}
        ttsFile={props.ttsFile}
        ttsCharCount={props.ttsCharCount}
        ttsIsLargePreview={props.ttsIsLargePreview}
        ttsReadingFile={props.ttsReadingFile}
        ttsVoice={props.ttsVoice}
        ttsLanguage={props.ttsLanguage}
        ttsStyle={props.ttsStyle}
        ttsGenerating={props.ttsGenerating}
        ttsProgress={props.ttsProgress}
        ttsAudioUrl={props.ttsAudioUrl}
        ttsError={props.ttsError}
        onClose={props.onClose}
        onChangeTtsText={props.onChangeTtsText}
        onTriggerTtsUpload={props.onTriggerTtsUpload}
        onDropTtsFile={props.onDropTtsFile}
        onClearTtsFile={props.onClearTtsFile}
        onChangeTtsVoice={props.onChangeTtsVoice}
        onChangeTtsLanguage={props.onChangeTtsLanguage}
        onChangeTtsStyle={props.onChangeTtsStyle}
        onUseTranscriptForTts={props.onUseTranscriptForTts}
        onGenerateTts={props.onGenerateTts}
        onCancelTts={props.onCancelTts}
        onDownloadTtsWav={props.onDownloadTtsWav}
        onClearTts={props.onClearTts}
      />
    );
  }

  if (props.activeModal === "voice") {
    return (
      <ModalShell
        title="Voice Command Module"
        icon={<Mic className="w-4 h-4" />}
        onClose={props.onClose}
        wide
      >
        <VoiceCommandModule
          speechSupported={props.speechSupported}
          voiceActive={props.voiceActive}
          voiceInterim={props.voiceInterim}
          voiceLang={props.voiceLang}
          freeHand={props.settings.freeHand}
          speakResponses={props.settings.speakResponses}
          stopped={props.status === "stopped"}
          voiceLog={props.voiceLog}
          customRules={props.customVoiceRules}
          onToggleVoice={props.onToggleVoiceCommand}
          onChangeLang={props.onChangeVoiceLang}
          onToggleFreeHand={() => props.onToggleSetting("freeHand")}
          onToggleSpeak={() => props.onToggleSetting("speakResponses")}
          onExecuteCommand={props.onExecuteVoiceCommand}
          onClearLog={props.onClearVoiceLog}
          onAddCustomRule={props.onAddCustomVoiceRule}
          onDeleteCustomRule={props.onDeleteCustomVoiceRule}
        />
      </ModalShell>
    );
  }

  return null;
}

interface SttStudioModalProps {
  audioFile: File | null;
  audioUrl: string | null;
  modelSize: ModelSize;
  language: LanguageCode;
  includeTimestamps: boolean;
  status: HudStatus;
  decodeProgress: number;
  transcript: string;
  copied: boolean;
  exportingDocx: boolean;
  errorMsg: string | null;
  recording: boolean;
  onClose: () => void;
  onTriggerUpload: () => void;
  onDropAudioFile: (file: File) => void;
  onClearAudio: () => void;
  onToggleRecording: () => void;
  onChangeModel: (m: ModelSize) => void;
  onChangeLanguage: (l: LanguageCode) => void;
  onChangeTimestamps: (checked: boolean) => void;
  onTranscribe: () => void;
  onChangeTranscript: (val: string) => void;
  onCopyTranscript: () => void;
  onExportTxt: () => void;
  onExportDocx: () => void;
}

function SttStudioModal(props: SttStudioModalProps) {
  const [dragOver, setDragOver] = useState(false);
  const busy = props.status === "transcribing";
  const wordCount = props.transcript.trim() ? props.transcript.trim().split(/\s+/).length : 0;

  return (
    <ModalShell
      title="Audio-to-Text Studio"
      icon={<Mic className="w-4 h-4" />}
      onClose={props.onClose}
      wide
    >
      <div className="space-y-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) props.onDropAudioFile(file);
          }}
          className={`flex flex-col gap-2 border p-3 transition-colors ${
            dragOver
              ? "border-[#00f0ff] bg-[#00f0ff]/12"
              : "border-[#00f0ff]/25 border-dashed bg-[#020814]/80"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileAudio className="w-4 h-4 text-[#00f0ff] shrink-0" />
              <div className="min-w-0">
                <div className="font-hud-mono text-xs text-white truncate">
                  {props.audioFile
                    ? props.audioFile.name
                    : "Drop an audio file here or click Upload Audio"}
                </div>
                <div className="font-hud-mono text-[10px] text-[#7ab6cc]">
                  {props.audioFile
                    ? `${formatBytes(props.audioFile.size)} · Max 5 GB`
                    : `${ALLOWED_AUDIO_EXTS.map((e) => `.${e}`).join(" ")} · Max 5 GB`}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={props.onTriggerUpload}
                className="px-2.5 py-1 border border-[#00f0ff]/45 bg-[#00f0ff]/12 text-[#8ef7ff] font-hud-mono text-[11px] flex items-center gap-1 hover:bg-[#00f0ff]/22"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Audio</span>
              </button>
              <button
                type="button"
                onClick={props.onToggleRecording}
                className={`px-2.5 py-1 border font-hud-mono text-[11px] flex items-center gap-1 ${
                  props.recording
                    ? "border-red-400 bg-red-950/60 text-red-100"
                    : "border-[#00f0ff]/35 bg-[#020814] text-white hover:border-[#00f0ff]"
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>{props.recording ? "Stop Mic" : "Record"}</span>
              </button>
              {props.audioFile && (
                <button
                  type="button"
                  onClick={props.onClearAudio}
                  className="px-2 py-1 border border-[#00f0ff]/25 text-[#7ab6cc] hover:text-white font-hud-mono text-[11px]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>

        {props.audioUrl && (
          <audio src={props.audioUrl} controls className="w-full h-9 accent-[#00f0ff]" />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={props.modelSize}
            onChange={(e) => props.onChangeModel(e.target.value as ModelSize)}
            className="bg-[#020814] border border-[#00f0ff]/35 px-2.5 py-2 font-hud-mono text-xs text-white focus:outline-none focus:border-[#00f0ff]"
          >
            <option value="tiny">tiny (Fastest)</option>
            <option value="base">base (Default)</option>
            <option value="small">small (Best Accuracy)</option>
          </select>
          <select
            value={props.language}
            onChange={(e) => props.onChangeLanguage(e.target.value as LanguageCode)}
            className="bg-[#020814] border border-[#00f0ff]/35 px-2.5 py-2 font-hud-mono text-xs text-white focus:outline-none focus:border-[#00f0ff]"
          >
            <option value="auto">Auto-Detect</option>
            <option value="en">English</option>
            <option value="bn">Bengali</option>
            <option value="hi">Hindi</option>
          </select>
          <label className="flex items-center gap-2 px-2.5 py-2 bg-[#020814] border border-[#00f0ff]/35 font-hud-mono text-xs text-white cursor-pointer">
            <input
              type="checkbox"
              checked={props.includeTimestamps}
              onChange={(e) => props.onChangeTimestamps(e.target.checked)}
              className="accent-[#00f0ff]"
            />
            <span>Include Timestamps</span>
          </label>
        </div>

        <button
          type="button"
          onClick={props.onTranscribe}
          disabled={!props.audioFile || busy || props.recording}
          className="hud-btn-cut relative overflow-hidden w-full py-2.5 px-4 bg-gradient-to-r from-[#008ea8] via-[#00f0ff] to-[#008ea8] text-[#021020] font-display text-xs font-extrabold tracking-[0.14em] uppercase disabled:opacity-60"
        >
          {busy && (
            <span
              aria-hidden="true"
              className="absolute inset-0 bg-white/30 origin-left transition-transform duration-150"
              style={{ transform: `scaleX(${props.decodeProgress / 100})` }}
            />
          )}
          <span className="relative tabular-nums">
            {busy ? `DECODING ${props.decodeProgress}%` : "INITIALIZE TRANSCRIPTION"}
          </span>
        </button>

        {props.errorMsg && (
          <div className="border border-red-400/60 bg-red-950/45 px-3 py-2 font-hud-mono text-xs text-red-200">
            {props.errorMsg}
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 font-hud-mono text-[11px] text-[#7ab6cc]">
            <span>Transcript Terminal</span>
            <span>
              {wordCount.toLocaleString()} words · {props.transcript.length.toLocaleString()} /{" "}
              {MAX_TEXT_CHARS.toLocaleString()} chars
            </span>
          </div>
          <textarea
            value={props.transcript}
            onChange={(e) => props.onChangeTranscript(e.target.value)}
            maxLength={MAX_TEXT_CHARS}
            placeholder="Transcribed text appears here..."
            className="w-full min-h-[210px] bg-[#020814] border border-[#00f0ff]/35 p-3 font-hud-mono text-xs leading-relaxed text-[#e6f9ff] focus:outline-none focus:border-[#00f0ff] resize-y"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={props.onCopyTranscript}
            disabled={!props.transcript.trim()}
            className="hud-btn-cut px-3.5 py-2 border border-[#00f0ff]/45 bg-[#00f0ff]/10 text-[#00f0ff] font-display text-[10.5px] font-bold uppercase flex items-center gap-1.5 disabled:opacity-40"
          >
            {props.copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{props.copied ? "Copied" : "Copy Text"}</span>
          </button>
          <button
            type="button"
            onClick={props.onExportTxt}
            disabled={!props.transcript.trim()}
            className="hud-btn-cut px-3.5 py-2 border border-[#00f0ff]/35 bg-[#020814] text-white font-display text-[10.5px] font-bold uppercase flex items-center gap-1.5 disabled:opacity-40"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>.TXT</span>
          </button>
          <button
            type="button"
            onClick={props.onExportDocx}
            disabled={!props.transcript.trim() || props.exportingDocx}
            className="hud-btn-cut px-4 py-2 bg-[#00e8ff] text-[#021020] font-display text-[10.5px] font-extrabold uppercase flex items-center gap-1.5 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{props.exportingDocx ? "Building..." : "Download .DOCX"}</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

interface TtsStudioModalProps {
  transcript: string;
  ttsText: string;
  ttsFile: File | null;
  ttsCharCount: number;
  ttsIsLargePreview: boolean;
  ttsReadingFile: boolean;
  ttsVoice: string;
  ttsLanguage: string;
  ttsStyle: string;
  ttsGenerating: boolean;
  ttsProgress: string | null;
  ttsAudioUrl: string | null;
  ttsError: string | null;
  onClose: () => void;
  onChangeTtsText: (val: string) => void;
  onTriggerTtsUpload: () => void;
  onDropTtsFile: (file: File) => void;
  onClearTtsFile: () => void;
  onChangeTtsVoice: (val: string) => void;
  onChangeTtsLanguage: (val: string) => void;
  onChangeTtsStyle: (val: string) => void;
  onUseTranscriptForTts: () => void;
  onGenerateTts: () => void;
  onCancelTts: () => void;
  onDownloadTtsWav: () => void;
  onClearTts: () => void;
}

function TtsStudioModal(props: TtsStudioModalProps) {
  const [dragOver, setDragOver] = useState(false);
  const canGenerate =
    (Boolean(props.ttsText.trim()) || Boolean(props.ttsFile && props.ttsIsLargePreview)) &&
    !props.ttsReadingFile;

  return (
    <ModalShell
      title="Text-to-Audio Studio"
      icon={<Volume2 className="w-4 h-4" />}
      onClose={props.onClose}
      wide
    >
      <div className="space-y-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) props.onDropTtsFile(file);
          }}
          className={`flex flex-wrap items-center justify-between gap-2 border p-3 transition-colors ${
            dragOver
              ? "border-[#00f0ff] bg-[#00f0ff]/12"
              : "border-[#00f0ff]/25 border-dashed bg-[#020814]/80"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-4 h-4 text-[#00f0ff] shrink-0" />
            <div className="min-w-0">
              <div className="font-hud-mono text-xs text-white truncate">
                {props.ttsReadingFile
                  ? "Scanning uploaded text file..."
                  : props.ttsFile
                  ? props.ttsFile.name
                  : "Drop a text file here or click Upload Text File"}
              </div>
              <div className="font-hud-mono text-[10px] text-[#7ab6cc]">
                {props.ttsFile
                  ? `${formatBytes(props.ttsFile.size)} · ${props.ttsCharCount.toLocaleString()} chars`
                  : `${ALLOWED_TEXT_EXTS.map((e) => `.${e}`).join(" ")} · Max 50,000,000 chars or 5 GB`}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={props.onTriggerTtsUpload}
              disabled={props.ttsReadingFile || props.ttsGenerating}
              className="px-2.5 py-1 border border-[#00f0ff]/45 bg-[#00f0ff]/12 text-[#8ef7ff] font-hud-mono text-[11px] flex items-center gap-1 hover:bg-[#00f0ff]/22 disabled:opacity-40"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Text File</span>
            </button>
            {props.ttsFile && (
              <button
                type="button"
                onClick={props.onClearTtsFile}
                className="px-2 py-1 border border-[#00f0ff]/25 text-[#7ab6cc] hover:text-white font-hud-mono text-[11px]"
              >
                Clear File
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-hud-mono text-xs text-[#7ab6cc]">
            {props.ttsCharCount.toLocaleString()} / {MAX_TEXT_CHARS.toLocaleString()} characters · 5
            GB max
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={props.onUseTranscriptForTts}
              disabled={!props.transcript.trim()}
              className="px-2.5 py-1 border border-[#00f0ff]/40 bg-[#00f0ff]/10 text-[#8ef7ff] font-hud-mono text-[11px] flex items-center gap-1 disabled:opacity-40"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Use Transcript</span>
            </button>
            <button
              type="button"
              onClick={props.onClearTts}
              className="px-2.5 py-1 border border-[#00f0ff]/30 text-[#7ab6cc] hover:text-white font-hud-mono text-[11px] flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {props.ttsIsLargePreview && props.ttsFile && (
          <div className="border border-amber-400/45 bg-amber-950/35 px-3 py-1.5 font-hud-mono text-[11px] text-amber-100">
            Showing first {TEXTAREA_DISPLAY_CAP.toLocaleString()} characters for responsiveness. All{" "}
            {props.ttsCharCount.toLocaleString()} characters from{" "}
            <span className="font-bold">{props.ttsFile.name}</span> will be synthesized in chunks.
          </div>
        )}

        <textarea
          value={props.ttsText}
          onChange={(e) => props.onChangeTtsText(e.target.value)}
          placeholder="Type, paste, or upload a text file (.txt, .docx, .md, .csv, .srt, .vtt, .json, .log) to synthesize into downloadable WAV speech..."
          className="w-full min-h-[180px] bg-[#020814] border border-[#00f0ff]/35 p-3 font-hud-mono text-xs leading-relaxed text-[#e6f9ff] focus:outline-none focus:border-[#00f0ff] resize-y"
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={props.ttsVoice}
            onChange={(e) => props.onChangeTtsVoice(e.target.value)}
            className="bg-[#020814] border border-[#00f0ff]/35 px-2.5 py-2 font-hud-mono text-xs text-white focus:outline-none focus:border-[#00f0ff]"
          >
            {TTS_VOICES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
          <select
            value={props.ttsLanguage}
            onChange={(e) => props.onChangeTtsLanguage(e.target.value)}
            className="bg-[#020814] border border-[#00f0ff]/35 px-2.5 py-2 font-hud-mono text-xs text-white focus:outline-none focus:border-[#00f0ff]"
          >
            {TTS_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
          <select
            value={props.ttsStyle}
            onChange={(e) => props.onChangeTtsStyle(e.target.value)}
            className="bg-[#020814] border border-[#00f0ff]/35 px-2.5 py-2 font-hud-mono text-xs text-white focus:outline-none focus:border-[#00f0ff]"
          >
            {TTS_STYLES.map((s) => (
              <option key={s.label} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={props.onGenerateTts}
            disabled={!canGenerate || props.ttsGenerating}
            className="hud-btn-cut flex-1 py-2.5 px-4 bg-gradient-to-r from-[#008ea8] via-[#00f0ff] to-[#008ea8] text-[#021020] font-display text-xs font-extrabold tracking-[0.14em] uppercase disabled:opacity-50"
          >
            {props.ttsGenerating
              ? props.ttsProgress || "GENERATING AUDIO..."
              : "GENERATE AUDIO"}
          </button>
          {props.ttsGenerating && (
            <button
              type="button"
              onClick={props.onCancelTts}
              className="hud-btn-cut px-4 py-2.5 border border-red-400/70 bg-red-950/60 text-red-100 font-display text-xs font-bold tracking-[0.1em] uppercase hover:bg-red-900/70"
            >
              Cancel
            </button>
          )}
        </div>

        {props.ttsError && (
          <div className="border border-red-400/60 bg-red-950/45 px-3 py-2 font-hud-mono text-xs text-red-200">
            {props.ttsError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border border-[#00f0ff]/25 bg-[#020814]/80 p-3">
          {props.ttsAudioUrl ? (
            <audio
              key={props.ttsAudioUrl}
              src={props.ttsAudioUrl}
              controls
              className="flex-1 min-w-[200px] h-9 accent-[#00f0ff]"
            />
          ) : (
            <span className="font-hud-mono text-xs text-[#6faec4]">
              Generated WAV audio will play here.
            </span>
          )}
          <button
            type="button"
            onClick={props.onDownloadTtsWav}
            disabled={!props.ttsAudioUrl}
            className="hud-btn-cut px-4 py-2 bg-[#00e8ff] text-[#021020] font-display text-[10.5px] font-extrabold uppercase flex items-center gap-1.5 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download .WAV</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
