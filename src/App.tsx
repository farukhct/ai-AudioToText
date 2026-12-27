import {
  type ChangeEvent,
  type DragEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  Bell,
  Calendar,
  ChevronRight,
  Download,
  Maximize2,
  Mic,
  Pause,
  Play,
  Plus,
  Power,
  Radar,
  Shield,
  Square,
  Undo2,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { ArcReactorCore } from "./components/ArcReactorCore";
import { type ActiveModalId, CommandModals } from "./components/CommandModals";
import { HistoryView } from "./components/HistoryView";
import { InstallGuideView } from "./components/InstallGuideView";
import { HudModule, MarkDock, SystemsRingGrid } from "./components/MarkDock";
import { PythonKitView } from "./components/PythonKitView";
import { WaveformBar } from "./components/WaveformBar";
import {
  DEFAULT_LOOK,
  loadCommandState,
  mapWmoCodeToLabel,
  saveCommandState,
} from "./lib/commandData";
import { buildDocxBlobClient } from "./lib/docxClient";
import {
  apiFetch,
  isBinaryResponse,
  isCookieCheckUrl,
  readJsonResponse,
  SessionAuthError,
} from "./lib/http";
import {
  clearGoogleAccessToken,
  getGoogleAuthErrorInfo,
  googleSignIn,
  googleSignOut,
  initGoogleAuth,
} from "./lib/googleAuth";
import {
  type CalendarEventInput,
  createCalendarEvent,
  createTask,
  createTaskList,
  deleteCalendarEvent,
  deleteTask,
  formatEventDateLabel,
  formatEventTimeShort,
  getEventEndMs,
  GoogleAuthExpiredError,
  type GoogleCalendarEvent,
  type GoogleTask,
  type GoogleTaskList,
  listTaskLists,
  listTasks,
  syncAllCalendarEvents,
  type TaskInput,
  updateCalendarEvent,
  updateTask,
} from "./lib/googleWorkspace";
import {
  ALLOWED_AUDIO_EXTS,
  ALLOWED_TEXT_EXTS,
  AUDIO_ACCEPT_ATTR,
  formatBytes,
  getFileExt,
  inspectTextFile,
  iterTextFileChunks,
  MAX_FILE_BYTES,
  MAX_TEXT_CHARS,
  normalizeTextSourceFile,
  splitTextIntoChunks,
  TEXT_ACCEPT_ATTR,
  TTS_CHUNK_CHARS,
} from "./lib/mediaLimits";
import { buildPythonKitZipBlob } from "./lib/pythonKitBundle";
import { concatWavBlobs } from "./lib/wavUtils";
import {
  loadVoiceState,
  parseVoiceCommand,
  saveVoiceState,
} from "./lib/voiceCommands";
import type {
  AlertItem,
  ApprovalItem,
  CommandSettings,
  ConfirmRequest,
  CoreStage,
  CustomVoiceRule,
  DeviceItem,
  HudStatus,
  LanguageCode,
  LookSettings,
  MemoryCategory,
  MemoryEntry,
  MemoryProfile,
  ModelSize,
  OperationItem,
  ScheduleEvent,
  ServerHealth,
  TabId,
  TaskItem,
  TranscriptRecord,
  UndoEntry,
  VoiceCommandLang,
  VoiceCommandLogEntry,
  WeatherState,
} from "./types";

const APP_VERSION = "v1.0.68";
const HISTORY_STORAGE_KEY = "audio_core_transcript_history_v1";

const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  auto: "Auto-Detect",
  en: "English",
  bn: "Bengali",
  hi: "Hindi",
};

interface BrowserSpeechRecognitionEvent {
  resultIndex?: number;
  results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }>;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface NavigatorWithExtras extends Navigator {
  connection?: {
    downlink?: number;
    effectiveType?: string;
    addEventListener?: (name: string, cb: () => void) => void;
    removeEventListener?: (name: string, cb: () => void) => void;
  };
  getBattery?: () => Promise<{ level: number; charging: boolean }>;
}

interface PerformanceWithMemory extends Performance {
  memory?: {
    usedJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return "—";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86400);
  const hrs = Math.floor((totalSeconds % 86400) / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (days > 0) return `${days}d ${hrs}h`;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

function loadHistory(): TranscriptRecord[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const initialCmd = useMemo(() => loadCommandState(), []);

  const [activeTab, setActiveTab] = useState<TabId>("command");
  const [activeModal, setActiveModal] = useState<ActiveModalId>(null);
  const [clock, setClock] = useState(() => new Date());
  const [uptimeSeconds, setUptimeSeconds] = useState(0);
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [apiMode, setApiMode] = useState<"checking" | "live" | "static" | "auth">("checking");

  // Command Center persisted workspace state
  const [devices, setDevices] = useState<DeviceItem[]>(initialCmd.devices);
  const [schedule, setSchedule] = useState<ScheduleEvent[]>(initialCmd.schedule);
  const [alerts, setAlerts] = useState<AlertItem[]>(initialCmd.alerts);
  const [tasks, setTasks] = useState<TaskItem[]>(initialCmd.tasks);
  const [approvals, setApprovals] = useState<ApprovalItem[]>(initialCmd.approvals);
  const [operations, setOperations] = useState<OperationItem[]>(initialCmd.operations);
  const [settings, setSettings] = useState<CommandSettings>(initialCmd.settings);
  const [look, setLook] = useState<LookSettings>(initialCmd.look);
  const [profile, setProfile] = useState<MemoryProfile>(initialCmd.profile);
  const [memories, setMemories] = useState<MemoryEntry[]>(initialCmd.memories);

  // Mark LVIII safety & recovery layers: Undo Stack + Confirmation Gate
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);

  // Quick-add inline task input
  const [addingTask, setAddingTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");

  // System Scan state
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);

  // Live Browser Telemetry (real APIs where supported)
  const [storagePct, setStoragePct] = useState<number | null>(null);
  const [memoryPct, setMemoryPct] = useState<number | null>(null);
  const [batteryPct, setBatteryPct] = useState<number | null>(null);
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [downlinkMbps, setDownlinkMbps] = useState<number | null>(null);

  // Weather (live Open-Meteo, no API key needed)
  const [weather, setWeather] = useState<WeatherState>({
    city: initialCmd.settings.weatherCity,
    tempC: null,
    condition: "Loading",
    loading: false,
    error: null,
  });

  // Audio-to-Text state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioDuration, setAudioDuration] = useState<number | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [modelSize, setModelSize] = useState<ModelSize>("base");
  const [language, setLanguage] = useState<LanguageCode>("auto");
  const [includeTimestamps, setIncludeTimestamps] = useState(false);
  const [status, setStatus] = useState<HudStatus>("ready");
  const [decodeProgress, setDecodeProgress] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [detectedLanguage, setDetectedLanguage] = useState("Auto-Detect");
  const [activeSourceName, setActiveSourceName] = useState<string>("");
  const [processingSeconds, setProcessingSeconds] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  // Text-to-Audio state (shared between compact card & full studio modal)
  const [ttsText, setTtsText] = useState("");
  const [ttsFile, setTtsFile] = useState<File | null>(null);
  const [ttsCharCount, setTtsCharCount] = useState(0);
  const [ttsIsLargePreview, setTtsIsLargePreview] = useState(false);
  const [ttsReadingFile, setTtsReadingFile] = useState(false);
  const [ttsIsDragOver, setTtsIsDragOver] = useState(false);
  const [ttsVoice, setTtsVoice] = useState("Kore");
  const [ttsLanguage, setTtsLanguage] = useState("en-US");
  const [ttsStyle, setTtsStyle] = useState("");
  const [ttsGenerating, setTtsGenerating] = useState(false);
  const [ttsProgress, setTtsProgress] = useState<string | null>(null);
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);
  const [ttsError, setTtsError] = useState<string | null>(null);

  // Voice & Mic recording
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceInterim, setVoiceInterim] = useState("");
  const [initialVoice] = useState(() => loadVoiceState());
  const [voiceLang, setVoiceLang] = useState<VoiceCommandLang>(initialVoice.lang);
  const [voiceLog, setVoiceLog] = useState<VoiceCommandLogEntry[]>(initialVoice.log);
  const [customVoiceRules, setCustomVoiceRules] = useState<CustomVoiceRule[]>(
    initialVoice.customRules
  );

  const speechSupported = useMemo(() => {
    if (typeof window === "undefined") return false;
    const win = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  }, []);

  useEffect(() => {
    saveVoiceState({
      lang: voiceLang,
      log: voiceLog,
      customRules: customVoiceRules,
    });
  }, [voiceLang, voiceLog, customVoiceRules]);

  // Google Workspace Auth + Calendar & Tasks (real APIs, in-memory token only)
  const [googleCheckingAuth, setGoogleCheckingAuth] = useState(true);
  const [googleNeedsAuth, setGoogleNeedsAuth] = useState(true);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(null);
  const [googleIsSigningIn, setGoogleIsSigningIn] = useState(false);
  const [googleAuthNotice, setGoogleAuthNotice] = useState<string | null>(null);

  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEvent[]>([]);
  const [googleCalendarTitle, setGoogleCalendarTitle] = useState<string | null>(null);
  const [googleCalendarTimeZone, setGoogleCalendarTimeZone] = useState<string | null>(null);
  const [googleEventsLastSyncedAt, setGoogleEventsLastSyncedAt] = useState<string | null>(null);
  const [googleEventsLoading, setGoogleEventsLoading] = useState(false);
  const [googleEventsError, setGoogleEventsError] = useState<string | null>(null);

  const [googleTaskLists, setGoogleTaskLists] = useState<GoogleTaskList[]>([]);
  const [googleSelectedListId, setGoogleSelectedListId] = useState("");
  const [googleTasks, setGoogleTasks] = useState<GoogleTask[]>([]);
  const [googleTasksLoading, setGoogleTasksLoading] = useState(false);
  const [googleTasksError, setGoogleTasksError] = useState<string | null>(null);

  // History
  const [history, setHistory] = useState<TranscriptRecord[]>(() => loadHistory());

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ttsFileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const abortRef = useRef<(() => void) | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const emergencyStopRef = useRef<() => void>(() => {});
  const takeControlRef = useRef<() => void>(() => {});
  const mountedAtRef = useRef(Date.now());

  const speakIfEnabled = useCallback(
    (message: string) => {
      if (!settings.speakResponses || typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(message);
        utter.rate = 1.02;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore blocked speech synthesis
      }
    },
    [settings.speakResponses]
  );

  const handleGoogleExpired = useCallback(() => {
    clearGoogleAccessToken();
    setGoogleToken(null);
    setGoogleNeedsAuth(true);
    setGoogleEvents([]);
    setGoogleCalendarTitle(null);
    setGoogleCalendarTimeZone(null);
    setGoogleEventsLastSyncedAt(null);
    setGoogleTaskLists([]);
    setGoogleTasks([]);
    setGoogleSelectedListId("");
    setGoogleAuthNotice("Your Google session expired. Please sign in again to sync.");
  }, []);

  const refreshGoogleEvents = useCallback(
    async (tokenOverride?: string) => {
      const tk = tokenOverride || googleToken;
      if (!tk) return;
      setGoogleEventsLoading(true);
      setGoogleEventsError(null);
      try {
        const result = await syncAllCalendarEvents(tk);
        setGoogleEvents(result.events);
        setGoogleCalendarTitle(result.calendarTitle);
        setGoogleCalendarTimeZone(result.timeZone);
        setGoogleEventsLastSyncedAt(result.syncedAt);
      } catch (err) {
        if (err instanceof GoogleAuthExpiredError) {
          handleGoogleExpired();
        } else {
          setGoogleEventsError(err instanceof Error ? err.message : "Failed to load Google Calendar.");
        }
      } finally {
        setGoogleEventsLoading(false);
      }
    },
    [googleToken, handleGoogleExpired]
  );

  // Auto-sync all Google Calendar info whenever the Open Calendar modal is opened while connected
  useEffect(() => {
    if (activeModal === "calendar" && googleToken && !googleNeedsAuth) {
      void refreshGoogleEvents(googleToken);
    }
  }, [activeModal, googleToken, googleNeedsAuth, refreshGoogleEvents]);

  const refreshGoogleTasks = useCallback(
    async (tokenOverride?: string, listIdOverride?: string) => {
      const tk = tokenOverride || googleToken;
      if (!tk) return;
      setGoogleTasksLoading(true);
      setGoogleTasksError(null);
      try {
        let lists = googleTaskLists;
        if (tokenOverride || lists.length === 0) {
          lists = await listTaskLists(tk);
          setGoogleTaskLists(lists);
        }
        const targetId = listIdOverride || googleSelectedListId || lists[0]?.id || "";
        if (!targetId) {
          setGoogleSelectedListId("");
          setGoogleTasks([]);
          return;
        }
        setGoogleSelectedListId(targetId);
        const items = await listTasks(tk, targetId);
        setGoogleTasks(items);
      } catch (err) {
        if (err instanceof GoogleAuthExpiredError) {
          handleGoogleExpired();
        } else {
          setGoogleTasksError(err instanceof Error ? err.message : "Failed to load Google Tasks.");
        }
      } finally {
        setGoogleTasksLoading(false);
      }
    },
    [googleToken, googleTaskLists, googleSelectedListId, handleGoogleExpired]
  );

  useEffect(() => {
    const unsub = initGoogleAuth(
      (signedInUser, accessToken) => {
        setGoogleUserEmail(signedInUser.email || signedInUser.displayName || null);
        setGoogleToken(accessToken);
        setGoogleNeedsAuth(false);
        setGoogleCheckingAuth(false);
      },
      () => {
        setGoogleUserEmail(null);
        setGoogleToken(null);
        setGoogleNeedsAuth(true);
        setGoogleCheckingAuth(false);
      }
    );
    return unsub;
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setGoogleIsSigningIn(true);
    setGoogleAuthNotice(null);
    try {
      const res = await googleSignIn();
      if (!res) return;
      setGoogleUserEmail(res.user.email || res.user.displayName || null);
      setGoogleToken(res.accessToken);
      setGoogleNeedsAuth(false);
      setGoogleCheckingAuth(false);
      void refreshGoogleEvents(res.accessToken);
      void refreshGoogleTasks(res.accessToken);
    } catch (err) {
      const info = getGoogleAuthErrorInfo(err);
      if (!info.cancelled) {
        console.error("Google sign-in failed:", err);
      }
      setGoogleAuthNotice(info.message);
    } finally {
      setGoogleIsSigningIn(false);
    }
  }, [refreshGoogleEvents, refreshGoogleTasks]);

  const handleGoogleSignOut = useCallback(async () => {
    try {
      await googleSignOut();
    } finally {
      setGoogleUserEmail(null);
      setGoogleToken(null);
      setGoogleNeedsAuth(true);
      setGoogleEvents([]);
      setGoogleCalendarTitle(null);
      setGoogleCalendarTimeZone(null);
      setGoogleEventsLastSyncedAt(null);
      setGoogleTaskLists([]);
      setGoogleTasks([]);
      setGoogleSelectedListId("");
      setGoogleEventsError(null);
      setGoogleTasksError(null);
    }
  }, []);

  const showNotice = useCallback(
    (msg: string, speak = false) => {
      setNoticeMsg(msg);
      if (speak) speakIfEnabled(msg);
      window.setTimeout(() => {
        setNoticeMsg((cur) => (cur === msg ? null : cur));
      }, 3200);
    },
    [speakIfEnabled]
  );

  const clearProgressTimer = useCallback(() => {
    if (progressTimerRef.current !== null) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
  }, []);

  // Undo stack helper (keeps last 20 reversible actions)
  const pushUndo = useCallback((label: string, restore: () => void) => {
    const entry: UndoEntry = {
      id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      restore,
    };
    setUndoStack((prev) => [entry, ...prev].slice(0, 20));
  }, []);

  const handleUndoLast = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const [latest, ...rest] = prev;
      try {
        latest.restore();
        showNotice(`Undid: ${latest.label}`);
      } catch {
        showNotice("Could not undo last action.");
      }
      return rest;
    });
  }, [showNotice]);

  // Ctrl+Z / Cmd+Z shortcut when not typing inside a form control
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select") return;
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndoLast();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undoStack.length, handleUndoLast]);

  // Apply live Look theme & background pattern to <html> so fixed modals keep true positions
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-hud-theme", look.theme);
    root.classList.remove("hud-bg-grid", "hud-bg-hex", "hud-bg-stars", "hud-bg-plain");
    root.classList.add(`hud-bg-${look.bgPattern}`);
  }, [look.theme, look.bgPattern]);

  // Persist Command Center state
  useEffect(() => {
    saveCommandState({
      devices,
      schedule,
      alerts,
      tasks,
      approvals,
      operations,
      settings,
      look,
      profile,
      memories,
    });
  }, [devices, schedule, alerts, tasks, approvals, operations, settings, look, profile, memories]);

  // Persist transcript history
  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 30)));
    } catch {
      // Ignore quota errors
    }
  }, [history]);

  // Clock & Uptime ticker
  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(new Date());
      setUptimeSeconds(Math.floor((Date.now() - mountedAtRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Recording elapsed timer
  useEffect(() => {
    if (!recording) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => setRecordingSeconds((p) => p + 1), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  // Cleanup timers / object URLs / streams
  useEffect(() => {
    return () => {
      clearProgressTimer();
      if (scanTimerRef.current !== null) window.clearInterval(scanTimerRef.current);
      recognitionRef.current?.stop();
    };
  }, [clearProgressTimer]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    return () => {
      if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl);
    };
  }, [ttsAudioUrl]);

  useEffect(() => {
    return () => {
      if (micStream) micStream.getTracks().forEach((t) => t.stop());
    };
  }, [micStream]);

  // Real browser telemetry (storage quota, heap memory, battery, network)
  const sampleBrowserTelemetry = useCallback(() => {
    const nav = navigator as NavigatorWithExtras;
    setOnline(navigator.onLine);
    if (typeof nav.connection?.downlink === "number") {
      setDownlinkMbps(nav.connection.downlink);
    }
    const perf = performance as PerformanceWithMemory;
    if (perf.memory && perf.memory.jsHeapSizeLimit > 0) {
      setMemoryPct(
        Math.min(100, Math.round((perf.memory.usedJSHeapSize / perf.memory.jsHeapSizeLimit) * 100))
      );
    }
    if (navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          if (est.quota && est.quota > 0) {
            setStoragePct(Math.max(1, Math.min(100, Math.round(((est.usage || 0) / est.quota) * 100))));
          }
        })
        .catch(() => {});
    }
    if (nav.getBattery) {
      nav
        .getBattery()
        .then((bat) => setBatteryPct(Math.round(bat.level * 100)))
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    sampleBrowserTelemetry();
    const onNetChange = () => sampleBrowserTelemetry();
    window.addEventListener("online", onNetChange);
    window.addEventListener("offline", onNetChange);
    const id = window.setInterval(sampleBrowserTelemetry, 15000);
    return () => {
      window.removeEventListener("online", onNetChange);
      window.removeEventListener("offline", onNetChange);
      window.clearInterval(id);
    };
  }, [sampleBrowserTelemetry]);

  // Fetch server health on mount
  const fetchHealth = useCallback(() => {
    apiFetch("/api/health")
      .then(async (r) => {
        const data = await readJsonResponse<ServerHealth>(r, "Health check failed.");
        if (!r.ok) return null;
        return data;
      })
      .then((data) => {
        if (data) {
          setHealth(data);
          setApiMode("live");
        } else {
          setApiMode("static");
        }
      })
      .catch((err) => {
        setHealth(null);
        setApiMode(err instanceof SessionAuthError ? "auth" : "static");
      });
  }, []);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  // Fetch real live weather from Open-Meteo (no API key needed)
  const fetchWeatherForCity = useCallback(async (cityName: string) => {
    const cleanCity = cityName.trim();
    if (!cleanCity) return;
    setWeather((prev) => ({ ...prev, city: cleanCity, loading: true, error: null }));
    try {
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&format=json`
      );
      if (!geoRes.ok) throw new Error("Weather lookup unavailable.");
      const geoData = (await geoRes.json()) as {
        results?: Array<{ name: string; latitude: number; longitude: number }>;
      };
      const match = geoData.results?.[0];
      if (!match) {
        setWeather({
          city: cleanCity,
          tempC: null,
          condition: "City not found",
          loading: false,
          error: `Could not locate "${cleanCity}".`,
        });
        return;
      }
      const wRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${match.latitude}&longitude=${match.longitude}&current=temperature_2m,weather_code`
      );
      if (!wRes.ok) throw new Error("Forecast unavailable.");
      const wData = (await wRes.json()) as {
        current?: { temperature_2m?: number; weather_code?: number };
      };
      const temp =
        typeof wData.current?.temperature_2m === "number"
          ? Math.round(wData.current.temperature_2m)
          : null;
      const cond =
        typeof wData.current?.weather_code === "number"
          ? mapWmoCodeToLabel(wData.current.weather_code)
          : "Clear";
      setWeather({
        city: match.name,
        tempC: temp,
        condition: cond,
        loading: false,
        error: null,
      });
    } catch {
      setWeather((prev) => ({
        ...prev,
        loading: false,
        condition: "Offline",
        error: "Could not reach weather service.",
      }));
    }
  }, []);

  useEffect(() => {
    fetchWeatherForCity(settings.weatherCity);
  }, [settings.weatherCity, fetchWeatherForCity]);

  // Auto-approve pending items when Auto-approve toggle is enabled
  useEffect(() => {
    if (!settings.autoApprove) return;
    const pending = approvals.filter((a) => a.status === "pending");
    if (pending.length === 0) return;
    setApprovals((prev) =>
      prev.map((a) => (a.status === "pending" ? { ...a, status: "approved" } : a))
    );
    showNotice(`Auto-approved ${pending.length} pending request(s).`, true);
  }, [settings.autoApprove, approvals, showNotice]);

  // Audio file loader (supports up to 5 GB)
  const applyAudioFile = (file: File | null) => {
    setErrorMsg(null);

    if (!file) {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioFile(null);
      setAudioUrl(null);
      setAudioDuration(null);
      setActiveSourceName("");
      if (status !== "transcribing" && status !== "stopped") {
        setStatus("ready");
        setDecodeProgress(0);
      }
      return;
    }

    const ext = getFileExt(file.name);
    if (!(ALLOWED_AUDIO_EXTS as readonly string[]).includes(ext)) {
      setErrorMsg(
        `Unsupported format (.${ext || "unknown"}). Allowed: ${ALLOWED_AUDIO_EXTS.map((e) => `.${e}`).join(", ")}.`
      );
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setErrorMsg(`File exceeds the 5 GB limit (${formatBytes(file.size)} selected).`);
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioFile(file);
    setAudioUrl(nextUrl);
    setAudioDuration(null);
    setActiveSourceName(file.name);
    setProcessingSeconds(null);
    setDecodeProgress(0);
    setStatus("ready");

    const probe = new Audio();
    probe.preload = "metadata";
    probe.addEventListener("loadedmetadata", () => {
      if (Number.isFinite(probe.duration)) setAudioDuration(probe.duration);
    });
    probe.addEventListener("error", () => {
      setAudioDuration(null);
    });
    probe.src = nextUrl;
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    e.target.value = "";
    if (file) applyAudioFile(file);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => setIsDragOver(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0] || null;
    if (file) applyAudioFile(file);
  };

  // Text-to-Audio file loader (supports up to 50,000,000 chars or 5 GB via streaming slices)
  const applyTtsFile = async (file: File | null) => {
    setTtsError(null);
    if (!file) {
      setTtsFile(null);
      setTtsIsLargePreview(false);
      setTtsCharCount(ttsText.length);
      return;
    }

    const ext = getFileExt(file.name);
    if (!(ALLOWED_TEXT_EXTS as readonly string[]).includes(ext)) {
      setTtsError(
        `Unsupported text format (.${ext || "unknown"}). Allowed: ${ALLOWED_TEXT_EXTS.map((e) => `.${e}`).join(", ")}.`
      );
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setTtsError(`Text file exceeds the 5 GB limit (${formatBytes(file.size)} selected).`);
      return;
    }

    setTtsReadingFile(true);
    setTtsProgress(ext === "docx" ? "Extracting .docx..." : "Reading file...");
    try {
      const readableFile = await normalizeTextSourceFile(file);
      const info = await inspectTextFile(readableFile);
      if (info.exceedsCharLimit) {
        setTtsError(
          `File exceeds the ${MAX_TEXT_CHARS.toLocaleString()}-character limit.`
        );
        return;
      }

      setTtsFile(readableFile);
      setTtsText(info.previewText);
      setTtsCharCount(info.charCount);
      setTtsIsLargePreview(info.isLargePreview);
      showNotice(
        `Loaded ${file.name} (${formatBytes(file.size)} · ${info.charCount.toLocaleString()} chars).`,
        true
      );
    } catch (err) {
      setTtsError(
        err instanceof Error ? err.message : "Could not read the uploaded text file."
      );
    } finally {
      setTtsReadingFile(false);
      setTtsProgress(null);
    }
  };

  const handleTtsFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    e.target.value = "";
    if (file) void applyTtsFile(file);
  };

  const handleTtsDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setTtsIsDragOver(true);
  };

  const handleTtsDragLeave = () => setTtsIsDragOver(false);

  const handleTtsDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setTtsIsDragOver(false);
    const file = e.dataTransfer.files?.[0] || null;
    if (file) void applyTtsFile(file);
  };

  const handleChangeTtsText = (nextValue: string) => {
    const capped =
      nextValue.length > MAX_TEXT_CHARS ? nextValue.slice(0, MAX_TEXT_CHARS) : nextValue;
    if (ttsFile && !ttsIsLargePreview) {
      setTtsFile(null);
    }
    if (ttsIsLargePreview) {
      setTtsIsLargePreview(false);
      setTtsFile(null);
    }
    setTtsText(capped);
    setTtsCharCount(capped.length);
  };

  const handleClearTtsFile = () => {
    if (ttsFileInputRef.current) ttsFileInputRef.current.value = "";
    setTtsFile(null);
    setTtsIsLargePreview(false);
    setTtsText("");
    setTtsCharCount(0);
    setTtsError(null);
    showNotice("Uploaded text file cleared.");
  };

  const handleChangeTranscript = (nextValue: string) => {
    setTranscript(
      nextValue.length > MAX_TEXT_CHARS ? nextValue.slice(0, MAX_TEXT_CHARS) : nextValue
    );
  };

  // Live microphone recording
  const startRecording = async () => {
    if (status === "stopped") {
      showNotice("System halted. Press Take Control to resume.");
      return;
    }
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg("Microphone recording is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordedChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blobType = recorder.mimeType || "audio/webm";
        const ext = blobType.includes("mp4") ? "mp4" : "webm";
        const blob = new Blob(recordedChunksRef.current, { type: blobType });
        const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, "-");
        const recordedFile = new File([blob], `mic_recording_${stamp}.${ext}`, {
          type: blobType,
        });
        applyAudioFile(recordedFile);
        stream.getTracks().forEach((t) => t.stop());
        setMicStream(null);
        setRecording(false);
        showNotice("Recording captured. Click Transcribe to decode.", true);
      };

      mediaRecorderRef.current = recorder;
      setMicStream(stream);
      setRecording(true);
      setStatus("recording");
      setActiveTab("command");
      recorder.start();
    } catch {
      setErrorMsg("Microphone permission was denied or no input device was found.");
    }
  };

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  };

  const toggleRecording = () => {
    if (recording) stopRecording();
    else startRecording();
  };

  // System Scan (real diagnostic check)
  const handleSystemScan = useCallback(() => {
    if (scanning) return;
    if (status === "stopped") {
      showNotice("Press Take Control before running a system scan.");
      return;
    }
    setScanning(true);
    setScanProgress(10);
    sampleBrowserTelemetry();
    fetchHealth();
    showNotice("Running system diagnostic scan...", true);

    if (scanTimerRef.current !== null) window.clearInterval(scanTimerRef.current);
    let pct = 10;
    scanTimerRef.current = window.setInterval(() => {
      pct = Math.min(100, pct + 18);
      setScanProgress(pct);
      if (pct >= 100) {
        if (scanTimerRef.current !== null) {
          window.clearInterval(scanTimerRef.current);
          scanTimerRef.current = null;
        }
        setScanning(false);
        showNotice("System scan complete. All diagnostics refreshed.", true);
      }
    }, 280);
  }, [scanning, status, sampleBrowserTelemetry, fetchHealth, showNotice]);

  // Transcription with real XHR upload progress + live decoding %
  const handleTranscribe = async () => {
    if (!audioFile || status === "transcribing" || status === "stopped") return;
    setErrorMsg(null);
    clearProgressTimer();
    setDecodeProgress(0);
    setStatus("transcribing");

    const formData = new FormData();
    formData.append("audio", audioFile);
    formData.append("model_size", modelSize);
    formData.append("language", language);
    formData.append("include_timestamps", includeTimestamps ? "true" : "false");

    const expectedDecodeMs = Math.max(
      4000,
      Math.min(45000, audioDuration ? audioDuration * 320 : audioFile.size / 140)
    );
    let decodePhaseStartedAt: number | null = null;

    const startDecodeTimer = (basePercent: number) => {
      if (progressTimerRef.current !== null) return;
      decodePhaseStartedAt = Date.now();
      setDecodeProgress((prev) => Math.max(prev, Math.round(basePercent)));
      progressTimerRef.current = window.setInterval(() => {
        if (decodePhaseStartedAt === null) return;
        const elapsedMs = Date.now() - decodePhaseStartedAt;
        const eased = 1 - Math.exp((-elapsedMs / expectedDecodeMs) * 2.2);
        const next = Math.min(96, Math.round(basePercent + (96 - basePercent) * eased));
        setDecodeProgress((prev) => Math.max(prev, next));
      }, 150);
    };

    try {
      const data = await new Promise<{
        transcript?: string;
        detected_language?: string;
        processing_seconds?: number;
        error?: string;
      }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        abortRef.current = () => xhr.abort();

        xhr.open("POST", "/api/transcribe", true);
        xhr.withCredentials = true;

        let fallbackTimer: number | null = window.setTimeout(() => {
          fallbackTimer = null;
          if (xhr.readyState > 0 && xhr.readyState < 4) startDecodeTimer(25);
        }, 450);

        const clearFallbackTimer = () => {
          if (fallbackTimer !== null) {
            window.clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
        };

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            const uploadPct = Math.round((event.loaded / event.total) * 35);
            setDecodeProgress((prev) => Math.max(prev, Math.min(35, uploadPct)));
          }
        };

        xhr.upload.onload = () => {
          clearFallbackTimer();
          startDecodeTimer(35);
        };

        xhr.onload = () => {
          clearFallbackTimer();
          const responseUrl = xhr.responseURL || "";
          const contentType = (xhr.getResponseHeader("content-type") || "").toLowerCase();
          const rawText = xhr.responseText || "";

          if (isCookieCheckUrl(responseUrl) || /cookie[_\s-]?check/i.test(rawText)) {
            reject(new SessionAuthError());
            return;
          }

          const looksLikeHtml =
            contentType.includes("text/html") ||
            /^\s*<!doctype/i.test(rawText) ||
            /^\s*<html/i.test(rawText);

          if (looksLikeHtml) {
            const statusLabel = xhr.status ? ` (HTTP ${xhr.status})` : "";
            let endpointLabel = "/api/transcribe";
            if (responseUrl) {
              try {
                endpointLabel = new URL(responseUrl).pathname;
              } catch {
                endpointLabel = responseUrl;
              }
            }
            reject(
              new Error(
                `${endpointLabel} returned an HTML page instead of JSON${statusLabel}. ` +
                  `Please refresh the page to reconnect the server and try again.`
              )
            );
            return;
          }

          let parsed: {
            transcript?: string;
            detected_language?: string;
            processing_seconds?: number;
            error?: string;
          } = {};
          if (rawText.trim()) {
            try {
              parsed = JSON.parse(rawText);
            } catch {
              reject(
                new Error(
                  xhr.status >= 200 && xhr.status < 300
                    ? "Server returned invalid JSON data."
                    : `Transcription failed. (HTTP ${xhr.status})`
                )
              );
              return;
            }
          }

          if (xhr.status < 200 || xhr.status >= 300) {
            reject(new Error(parsed.error || `Transcription failed. (HTTP ${xhr.status})`));
            return;
          }

          resolve(parsed);
        };

        xhr.onerror = () => {
          clearFallbackTimer();
          reject(new Error("Network error while uploading audio for transcription."));
        };

        xhr.onabort = () => {
          clearFallbackTimer();
          const abortErr = new Error("Transcription aborted.");
          abortErr.name = "AbortError";
          reject(abortErr);
        };

        xhr.send(formData);
      });

      clearProgressTimer();
      setDecodeProgress(100);

      const resultText = String(data.transcript || "");
      const langLabel = String(data.detected_language || LANGUAGE_LABELS[language]);
      const elapsed = Number(data.processing_seconds || 0);
      const words = resultText.trim() ? resultText.trim().split(/\s+/).length : 0;

      setTranscript(resultText);
      setDetectedLanguage(langLabel);
      setActiveSourceName(audioFile.name);
      setProcessingSeconds(elapsed);
      setStatus("complete");
      showNotice("Transcription complete. Open studio to edit or download .docx.", true);

      if (resultText.trim()) {
        const entry: TranscriptRecord = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          filename: audioFile.name,
          transcript: resultText,
          detectedLanguage: langLabel,
          modelSize,
          includeTimestamps,
          wordCount: words,
          processingSeconds: elapsed,
          createdAt: new Date().toISOString(),
        };
        setHistory((prev) => [entry, ...prev].slice(0, 30));
      }
    } catch (err) {
      clearProgressTimer();
      setDecodeProgress(0);
      if ((err as Error).name === "AbortError") {
        setStatus("ready");
        showNotice("Transcription aborted.");
      } else {
        if (err instanceof SessionAuthError) setApiMode("auth");
        setStatus("error");
        setErrorMsg(err instanceof Error ? err.message : "Unexpected transcription error.");
      }
    } finally {
      clearProgressTimer();
      abortRef.current = null;
    }
  };

  // Text-to-Audio synthesis (chunked streaming for up to 50,000,000 chars or 5 GB)
  const handleGenerateTts = async () => {
    const useStreamingFile = Boolean(ttsFile && ttsIsLargePreview);
    const cleanText = ttsText.trim();
    if ((!useStreamingFile && !cleanText) || ttsGenerating || ttsReadingFile || status === "stopped") {
      return;
    }

    if (ttsCharCount > MAX_TEXT_CHARS) {
      setTtsError(`Text exceeds the ${MAX_TEXT_CHARS.toLocaleString()}-character limit.`);
      return;
    }

    setTtsError(null);
    setTtsGenerating(true);
    setTtsProgress("Preparing...");

    const controller = new AbortController();
    ttsAbortRef.current = controller;

    try {
      const wavBlobs: Blob[] = [];
      const totalChars = Math.max(1, useStreamingFile ? ttsCharCount : cleanText.length);
      const estimatedTotalChunks = Math.max(1, Math.ceil(totalChars / TTS_CHUNK_CHARS));

      const synthesizeChunk = async (chunkText: string, label: string) => {
        if (controller.signal.aborted) {
          const abortErr = new Error("Text-to-Audio generation cancelled.");
          abortErr.name = "AbortError";
          throw abortErr;
        }
        setTtsProgress(label);

        const res = await apiFetch("/api/text-to-audio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            text: chunkText,
            voice: ttsVoice,
            language: ttsLanguage,
            style: ttsStyle,
          }),
        });

        if (!res.ok || !isBinaryResponse(res, "audio")) {
          const data = await readJsonResponse<{ error?: string }>(
            res,
            "Could not generate audio."
          );
          throw new Error(data.error || "Could not generate audio.");
        }

        const chunkBlob = await res.blob();
        wavBlobs.push(chunkBlob);
      };

      if (useStreamingFile && ttsFile) {
        let chunkIndex = 0;
        for await (const { text: chunkText, charsProcessed } of iterTextFileChunks(
          ttsFile,
          TTS_CHUNK_CHARS,
          MAX_TEXT_CHARS
        )) {
          chunkIndex++;
          const pct = Math.min(99, Math.round((charsProcessed / totalChars) * 100));
          await synthesizeChunk(
            chunkText,
            `Chunk ${chunkIndex} / ~${estimatedTotalChunks} (${pct}%)`
          );
        }
      } else {
        const chunks = splitTextIntoChunks(cleanText, TTS_CHUNK_CHARS);
        for (let i = 0; i < chunks.length; i++) {
          const pct = Math.round(((i + 1) / chunks.length) * 100);
          await synthesizeChunk(
            chunks[i],
            chunks.length === 1 ? "Generating..." : `Chunk ${i + 1} / ${chunks.length} (${pct}%)`
          );
        }
      }

      if (wavBlobs.length === 0) {
        throw new Error("No readable text was found to convert into speech.");
      }

      setTtsProgress(wavBlobs.length > 1 ? "Merging audio..." : "Finalizing...");
      const finalBlob = await concatWavBlobs(wavBlobs);
      const nextUrl = URL.createObjectURL(finalBlob);
      if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl);
      setTtsAudioUrl(nextUrl);
      showNotice(
        wavBlobs.length > 1
          ? `Speech WAV generated (${wavBlobs.length} chunks stitched).`
          : "Speech WAV generated.",
        true
      );
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        showNotice("Text-to-Audio generation cancelled.");
      } else {
        if (err instanceof SessionAuthError) setApiMode("auth");
        setTtsError(err instanceof Error ? err.message : "Text-to-audio failed.");
      }
    } finally {
      ttsAbortRef.current = null;
      setTtsGenerating(false);
      setTtsProgress(null);
    }
  };

  const handleCancelTts = () => {
    ttsAbortRef.current?.abort();
  };

  const handleDownloadTtsWav = () => {
    if (!ttsAudioUrl) return;
    const a = document.createElement("a");
    a.href = ttsAudioUrl;
    const baseStem = ttsFile ? ttsFile.name.replace(/\.[^.]+$/, "") : "audio_core";
    a.download = `${baseStem}_${ttsVoice.toLowerCase()}_${ttsLanguage}.wav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showNotice("WAV audio downloaded.");
  };

  const handleClearTts = () => {
    ttsAbortRef.current?.abort();
    if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl);
    if (ttsFileInputRef.current) ttsFileInputRef.current.value = "";
    setTtsAudioUrl(null);
    setTtsText("");
    setTtsFile(null);
    setTtsCharCount(0);
    setTtsIsLargePreview(false);
    setTtsProgress(null);
    setTtsError(null);
    showNotice("Text-to-Audio cleared.");
  };

  // Voice Command handler (SpeechRecognition when available, plus typed/preset commands)
  const handleVoiceCommandText = useCallback(
    (rawSpoken: string, source: "mic" | "text" | "preset" = "mic") => {
      const cleaned = rawSpoken.trim();
      if (!cleaned) return;

      const parsed = parseVoiceCommand(cleaned, customVoiceRules);
      let logStatus: VoiceCommandLogEntry["status"] = "ok";

      const recordLog = (matchedLabel: string, st: VoiceCommandLogEntry["status"]) => {
        const entry: VoiceCommandLogEntry = {
          id: `vlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          rawText: cleaned,
          matchedLabel,
          actionId: parsed.actionId,
          source,
          status: st,
          createdAt: new Date().toISOString(),
        };
        setVoiceLog((prev) => [entry, ...prev].slice(0, 40));
      };

      switch (parsed.actionId) {
        case "open_calendar":
          setActiveModal("calendar");
          showNotice(`Voice: "${cleaned}" — Opening calendar.`, true);
          break;
        case "system_scan":
          handleSystemScan();
          break;
        case "open_alerts":
          setActiveModal("alerts");
          showNotice("Opening alerts.", true);
          break;
        case "open_devices":
          setActiveModal("devices");
          showNotice("Opening connected apps.", true);
          break;
        case "open_tasks":
          setActiveModal("tasks");
          showNotice("Opening active tasks.", true);
          break;
        case "open_stt":
          setActiveModal("stt");
          showNotice("Opening Audio-to-Text studio.", true);
          break;
        case "open_tts":
          setActiveModal("tts");
          showNotice("Opening Text-to-Audio studio.", true);
          break;
        case "open_python":
          setActiveModal(null);
          setActiveTab("python");
          showNotice("Opening Python Kit.", true);
          break;
        case "open_guide":
          setActiveModal(null);
          setActiveTab("guide");
          showNotice("Opening Install Guide.", true);
          break;
        case "open_history":
          setActiveModal(null);
          setActiveTab("history");
          showNotice("Opening Transcript History.", true);
          break;
        case "open_look":
          setActiveModal("look");
          showNotice("Opening appearance settings.", true);
          break;
        case "open_memory":
          setActiveModal("memory");
          showNotice("Opening memory manager.", true);
          break;
        case "open_plugins":
          setActiveModal("plugins");
          showNotice("Opening Mark LVIII plugins.", true);
          break;
        case "open_setup":
          setActiveModal("setup");
          showNotice("Opening system setup.", true);
          break;
        case "open_controls":
          setActiveModal("controls");
          showNotice("Opening HUD controls.", true);
          break;
        case "open_screen":
          setActiveModal("screen");
          showNotice("Opening screen panel.", true);
          break;
        case "open_voice":
          setActiveModal("voice");
          showNotice("Voice Command Module open.", true);
          break;
        case "undo":
          handleUndoLast();
          break;
        case "emergency_stop":
          emergencyStopRef.current();
          break;
        case "take_control":
          takeControlRef.current();
          break;
        case "toggle_free_hand":
          setSettings((prev) => {
            const next = !prev.freeHand;
            showNotice(next ? "Free Hand mode enabled." : "Free Hand mode disabled.", true);
            return { ...prev, freeHand: next };
          });
          break;
        case "toggle_speak":
          setSettings((prev) => {
            const next = !prev.speakResponses;
            showNotice(next ? "Voice feedback enabled." : "Voice feedback muted.");
            return { ...prev, speakResponses: next };
          });
          break;
        case "toggle_auto_approve":
          setSettings((prev) => {
            const next = !prev.autoApprove;
            showNotice(next ? "Auto-approve enabled." : "Auto-approve disabled.", true);
            return { ...prev, autoApprove: next };
          });
          break;
        case "clear_tts":
          ttsAbortRef.current?.abort();
          if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl);
          if (ttsFileInputRef.current) ttsFileInputRef.current.value = "";
          setTtsAudioUrl(null);
          setTtsText("");
          setTtsFile(null);
          setTtsCharCount(0);
          setTtsIsLargePreview(false);
          setTtsProgress(null);
          setTtsError(null);
          showNotice("Text-to-Audio cleared.", true);
          break;
        case "set_theme":
          if (parsed.theme) {
            const nextTheme = parsed.theme;
            setLook((prev) => ({ ...prev, theme: nextTheme }));
            showNotice(`Theme switched to ${nextTheme}.`, true);
          }
          break;
        case "set_weather":
          if (parsed.argument) {
            const city = parsed.argument.trim();
            setSettings((prev) => ({ ...prev, weatherCity: city }));
            showNotice(`Updating weather for ${city}.`, true);
          } else {
            setActiveModal("weather");
            showNotice("Opening weather settings.", true);
          }
          break;
        case "add_task":
          if (parsed.argument) {
            const title = parsed.argument.trim();
            setTasks((prev) => [
              { id: `tk_${Date.now()}`, title, due: "Today", progress: 0 },
              ...prev,
            ]);
            showNotice(`Task added: ${title}`, true);
          }
          break;
        case "add_event":
          if (parsed.argument) {
            const evTime = parsed.eventTime || "15:00";
            const title = parsed.argument.trim();
            setSchedule((prev) =>
              [
                ...prev,
                {
                  id: `ev_${Date.now()}`,
                  time: evTime,
                  title,
                  subtitle: "Added via voice command",
                },
              ].sort((a, b) => a.time.localeCompare(b.time))
            );
            showNotice(`Event scheduled at ${evTime}: ${title}`, true);
          }
          break;
        case "add_memory":
          if (parsed.memoryValue) {
            const key = parsed.memoryKey || "Voice Note";
            const value = parsed.memoryValue;
            setMemories((prev) => [
              {
                id: `mem_${Date.now()}`,
                category: "note",
                key,
                value,
                updatedAt: new Date().toISOString(),
              },
              ...prev,
            ]);
            showNotice(`Saved memory: ${key}`, true);
          }
          break;
        case "speak_text":
          if (parsed.argument) {
            setTtsText(parsed.argument);
            setActiveModal("tts");
            logStatus = "tts";
            showNotice(`Loaded into Text-to-Audio: "${parsed.argument}"`, true);
          }
          break;
        case "fallback_tts":
        default:
          setTtsText(cleaned);
          logStatus = "tts";
          showNotice(`Heard: "${cleaned}" (sent to Text-to-Audio).`, true);
          break;
      }

      recordLog(parsed.matchedLabel, logStatus);
    },
    [customVoiceRules, handleSystemScan, handleUndoLast, showNotice, ttsAudioUrl]
  );

  const toggleVoiceCommand = useCallback(() => {
    if (status === "stopped") {
      showNotice("System halted. Press Take Control to resume.");
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      toggleRecording();
      return;
    }

    if (voiceActive && recognitionRef.current) {
      recognitionRef.current.stop();
      setVoiceActive(false);
      setVoiceInterim("");
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.continuous = settings.freeHand;
      rec.interimResults = true;
      rec.lang = voiceLang;
      rec.onresult = (event) => {
        const startIdx = typeof event.resultIndex === "number" ? event.resultIndex : 0;
        let interimText = "";
        for (let i = startIdx; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result?.[0]?.transcript || "";
          if (result?.isFinal && text.trim()) {
            setVoiceInterim("");
            handleVoiceCommandText(text, "mic");
          } else {
            interimText += text;
          }
        }
        if (interimText.trim()) {
          setVoiceInterim(interimText.trim());
        }
      };
      rec.onerror = () => {
        setVoiceActive(false);
        setVoiceInterim("");
        showNotice("Voice recognition unavailable in this browser; switched to mic recorder.");
      };
      rec.onend = () => {
        setVoiceActive(false);
        setVoiceInterim("");
      };
      recognitionRef.current = rec;
      setVoiceInterim("");
      setVoiceActive(true);
      rec.start();
      showNotice(`Listening for voice command (${voiceLang})...`);
    } catch {
      setVoiceActive(false);
      setVoiceInterim("");
      toggleRecording();
    }
  }, [
    status,
    settings.freeHand,
    voiceLang,
    voiceActive,
    handleVoiceCommandText,
    showNotice,
    toggleRecording,
  ]);

  // Free Hand mode sync
  useEffect(() => {
    if (!settings.freeHand && voiceActive && recognitionRef.current) {
      recognitionRef.current.stop();
      setVoiceActive(false);
      setVoiceInterim("");
    }
  }, [settings.freeHand, voiceActive]);

  // Emergency Stop & Take Control
  const handleEmergencyStop = () => {
    clearProgressTimer();
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current();
      abortRef.current = null;
    }
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (recording) stopRecording();
    if (voiceActive && recognitionRef.current) {
      recognitionRef.current.stop();
      setVoiceActive(false);
      setVoiceInterim("");
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setScanning(false);
    setScanProgress(0);
    setDecodeProgress(0);
    setOperations((prev) => prev.map((op) => ({ ...op, paused: true })));
    setStatus("stopped");
    showNotice("EMERGENCY STOP engaged. Active tasks & mic halted.");
  };

  const handleTakeControl = () => {
    setSettings((prev) => ({ ...prev, manualOverride: !prev.manualOverride || status === "stopped" }));
    setOperations((prev) => prev.map((op) => ({ ...op, paused: false })));
    setStatus("ready");
    setErrorMsg(null);
    showNotice("Manual control active. All modules online.", true);
  };

  emergencyStopRef.current = handleEmergencyStop;
  takeControlRef.current = handleTakeControl;

  // Copy / TXT / DOCX / ZIP exports
  const handleCopyText = async (textToCopy = transcript) => {
    if (!textToCopy.trim()) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      showNotice("Transcript copied.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showNotice("Clipboard access blocked.");
    }
  };

  const handleExportTxt = () => {
    if (!transcript.trim()) return;
    const blob = new Blob([transcript], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stem = (activeSourceName || "audio").replace(/\.[^.]+$/, "");
    a.href = url;
    a.download = `${stem}_transcript.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showNotice("Plain text downloaded.");
  };

  const handleExportDocx = async (override?: {
    transcript: string;
    filename: string;
    detectedLanguage: string;
    modelSize: ModelSize;
    includeTimestamps: boolean;
  }) => {
    const payload = override || {
      transcript,
      filename: activeSourceName || "audio_transcript.wav",
      detectedLanguage,
      modelSize,
      includeTimestamps,
    };
    if (!payload.transcript.trim()) return;

    setErrorMsg(null);
    setExportingDocx(true);
    try {
      let blob: Blob | null = null;
      try {
        const res = await apiFetch("/api/export-docx", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: payload.transcript,
            filename: payload.filename,
            detected_language: payload.detectedLanguage,
            model_size: payload.modelSize,
            include_timestamps: payload.includeTimestamps,
          }),
        });
        if (isBinaryResponse(res, "wordprocessingml")) blob = await res.blob();
      } catch {
        // Fallback client-side builder below
      }
      if (!blob) blob = await buildDocxBlobClient(payload);

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const stem = payload.filename.replace(/\.[^.]+$/, "") || "transcript";
      a.href = url;
      a.download = `${stem}_transcript.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showNotice("Word (.docx) report downloaded.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Word export failed.");
    } finally {
      setExportingDocx(false);
    }
  };

  const handleDownloadPythonZip = async () => {
    setDownloadingZip(true);
    setErrorMsg(null);
    try {
      let blob: Blob | null = null;
      try {
        const res = await apiFetch("/api/download-python-kit");
        if (isBinaryResponse(res, "zip")) blob = await res.blob();
      } catch {
        // Fall back to client-side bundle
      }
      if (!blob) blob = await buildPythonKitZipBlob();

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "audio-core-python-kit.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showNotice("Python kit downloaded (audio-core-python-kit.zip).");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Download failed.");
    } finally {
      setDownloadingZip(false);
    }
  };

  // Derived metrics
  const onlineDevicesCount = devices.filter((d) => d.online).length;
  const unresolvedAlerts = alerts.filter((a) => !a.resolved);
  const pendingApprovals = approvals.filter((a) => a.status === "pending");
  const cpuCores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;

  const systemHealthScore = useMemo(() => {
    if (status === "stopped") return 0;
    let score = 60;
    if (online) score += 15;
    if (apiMode === "live" && health?.hasApiKey) score += 15;
    else if (apiMode === "checking") score += 8;
    if (onlineDevicesCount > 0) {
      score += Math.round((onlineDevicesCount / Math.max(1, devices.length)) * 10);
    }
    return Math.min(100, score);
  }, [status, online, apiMode, health, onlineDevicesCount, devices.length]);

  const activeStage: CoreStage =
    recording || voiceActive
      ? "listening"
      : status === "transcribing" || ttsGenerating
      ? "executing"
      : scanning
      ? "thinking"
      : activeModal === "calendar" || activeModal === "tasks"
      ? "planning"
      : "listening";

  const liveOperations: OperationItem[] = useMemo(() => {
    const dynamic: OperationItem[] = [];
    if (status === "transcribing") {
      dynamic.push({
        id: "live-stt",
        title: `Decoding ${audioFile?.name || "audio"}...`,
        detail: `${modelSize.toUpperCase()} profile · ${LANGUAGE_LABELS[language]}`,
        progress: decodeProgress,
      });
    }
    if (ttsGenerating) {
      dynamic.push({
        id: "live-tts",
        title: "Synthesizing speech WAV...",
        detail: `Voice: ${ttsVoice} (${ttsLanguage})`,
        progress: 65,
      });
    }
    if (scanning) {
      dynamic.push({
        id: "live-scan",
        title: "Running system scan...",
        detail: "Checking storage, memory & API health",
        progress: scanProgress,
      });
    }
    const merged = [...dynamic, ...operations];
    return merged.slice(0, 3);
  }, [
    status,
    audioFile,
    modelSize,
    language,
    decodeProgress,
    ttsGenerating,
    ttsVoice,
    ttsLanguage,
    scanning,
    scanProgress,
    operations,
  ]);

  const runningOpsCount = liveOperations.filter((op) => !op.paused && op.progress < 100).length ||
    operations.filter((op) => !op.paused).length;

  const networkLabel = !online
    ? "Offline"
    : downlinkMbps !== null
    ? downlinkMbps >= 5
      ? "Excellent"
      : downlinkMbps >= 1.5
      ? "Good"
      : "Slow"
    : "Online";

  const topStatusLabel =
    status === "stopped"
      ? "EMERGENCY STOPPED"
      : status === "transcribing"
      ? `DECODING ${decodeProgress}%`
      : status === "recording"
      ? `REC ${formatDuration(recordingSeconds)}`
      : ttsGenerating
      ? "SYNTHESIZING"
      : apiMode === "auth"
      ? "AUTH REQUIRED"
      : online
      ? "ALL SYSTEMS OPERATIONAL"
      : "OFFLINE MODE";

  const topStatusClass =
    status === "stopped" || status === "recording" || status === "error"
      ? "border-red-400/75 bg-red-950/45 text-red-200"
      : apiMode === "auth"
      ? "border-amber-400/70 bg-amber-950/45 text-amber-200"
      : "border-emerald-400/70 bg-emerald-500/12 text-emerald-200";

  const previewStatusText =
    apiMode === "checking"
      ? "Checking"
      : apiMode === "auth"
      ? "Auth Needed"
      : apiMode === "live"
      ? health?.hasApiKey
        ? "Active"
        : "No Key"
      : "No Backend";

  const navItems: { id: TabId; label: string }[] = [
    { id: "command", label: "COMMAND CENTER" },
    { id: "python", label: "PYTHON KIT" },
    { id: "guide", label: "INSTALL GUIDE" },
    { id: "history", label: "HISTORY" },
  ];

  const topTask = tasks[0];
  const nextEvent = schedule.find((ev) => !ev.done) || schedule[0];

  const acousticHeadline =
    status === "stopped"
      ? "HALTED"
      : status === "transcribing"
      ? `DECODING ${decodeProgress}%`
      : voiceActive || recording
      ? "LISTENING"
      : ttsGenerating
      ? "SYNTHESIZING"
      : scanning
      ? `SCANNING ${scanProgress}%`
      : "STANDBY";

  const motionClass =
    look.motion === "still"
      ? "hud-motion-still"
      : look.motion === "calm"
      ? "hud-motion-calm"
      : "";

  return (
    <div
      className={`relative min-h-screen [@media(min-width:1280px)_and_(min-height:690px)]:h-screen [@media(min-width:1280px)_and_(min-height:690px)]:overflow-hidden flex flex-col max-w-[1720px] mx-auto px-2 sm:px-2.5 py-1.5 gap-1.5 ${motionClass}`}
    >
      {look.scanlines && <div aria-hidden="true" className="hud-scanlines-overlay" />}

      {/* Mark LVIII Living HUD Guide Rings & Signal Connector Lines */}
      {look.guideLines && activeTab === "command" && (
        <svg
          aria-hidden="true"
          viewBox="0 0 1600 900"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none fixed inset-0 w-full h-full z-0 opacity-45 hidden xl:block"
        >
          <circle
            cx="640"
            cy="410"
            r="270"
            fill="none"
            stroke="var(--hud-cyan)"
            strokeOpacity="0.12"
            strokeWidth="1"
            strokeDasharray="4 10"
          />
          <circle
            cx="640"
            cy="410"
            r="390"
            fill="none"
            stroke="var(--hud-cyan)"
            strokeOpacity="0.08"
            strokeWidth="1"
          />
          {/* Left panels → Core */}
          <path
            d="M 245 190 L 385 190 L 460 280"
            fill="none"
            stroke="var(--hud-cyan)"
            strokeOpacity="0.32"
            strokeWidth="1.2"
            className="animate-hud-connector"
          />
          <path
            d="M 245 450 L 380 450 L 440 420"
            fill="none"
            stroke="var(--hud-cyan)"
            strokeOpacity="0.28"
            strokeWidth="1.2"
            className="animate-hud-connector"
          />
          <path
            d="M 245 690 L 395 690 L 485 570"
            fill="none"
            stroke="var(--hud-cyan)"
            strokeOpacity="0.25"
            strokeWidth="1.1"
            className="animate-hud-connector"
          />
          {/* Right panels → Core */}
          <path
            d="M 1030 220 L 900 220 L 820 300"
            fill="none"
            stroke="var(--hud-cyan)"
            strokeOpacity="0.32"
            strokeWidth="1.2"
            className="animate-hud-connector"
          />
          <path
            d="M 1030 510 L 880 510 L 810 455"
            fill="none"
            stroke="var(--hud-cyan)"
            strokeOpacity="0.26"
            strokeWidth="1.1"
            className="animate-hud-connector"
          />
        </svg>
      )}

      {/* Hidden global audio & text file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept={AUDIO_ACCEPT_ATTR}
        onChange={handleFileInputChange}
        className="hidden"
      />
      <input
        ref={ttsFileInputRef}
        type="file"
        accept={TEXT_ACCEPT_ATTR}
        onChange={handleTtsFileInputChange}
        className="hidden"
      />

      {/* TOP COMMAND BAR (Mark LVIII crisp header) */}
      <header className="relative z-10 hud-panel hud-panel-chamfer-sm px-3 py-1.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        {/* Left Brand & Clock */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--hud-cyan)] bg-[radial-gradient(circle,color-mix(in_srgb,var(--hud-cyan)_34%,transparent),rgba(0,7,13,0.96))] flex items-center justify-center shadow-[0_0_14px_color-mix(in_srgb,var(--hud-cyan)_40%,transparent)] shrink-0">
            <Mic className="w-4 h-4 text-[var(--hud-cyan)]" />
          </div>
          <div className="leading-none">
            <div className="font-display text-sm font-extrabold tracking-[0.16em] text-white hud-text-glow whitespace-nowrap">
              {profile.assistantName || "AUDIO // CORE"}
            </div>
            <div className="mt-0.5 font-hud-mono text-[9px] tracking-[0.16em] text-[#7bc3d8] whitespace-nowrap uppercase">
              {`${profile.userName || "Operator"} · MARK LVIII HUD`}
            </div>
          </div>
          <div className="hidden sm:block pl-3 ml-1 border-l border-[var(--hud-cyan)]/25 leading-tight">
            <div className="font-hud-mono text-[9px] tracking-[0.12em] text-[#7bc3d8] uppercase whitespace-nowrap">
              {clock.toLocaleDateString([], {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </div>
            <div className="font-display text-sm font-bold tracking-[0.08em] text-white tabular-nums whitespace-nowrap">
              {clock.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </div>
          </div>
        </div>

        {/* Center Angled Navigation Tabs */}
        <nav
          className="flex items-center gap-1 overflow-x-auto max-w-full"
          aria-label="Workspace sections"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`hud-tab px-3.5 py-1.5 font-display text-[10px] font-bold tracking-[0.13em] uppercase transition-all whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? "bg-gradient-to-t from-[var(--hud-cyan-mid)]/45 to-[var(--hud-cyan)]/18 text-white border-[var(--hud-cyan)] shadow-[0_0_16px_color-mix(in_srgb,var(--hud-cyan)_34%,transparent)]"
                    : "bg-[#010d14]/85 text-[#8ac8dc] border-[var(--hud-cyan)]/22 hover:text-white hover:bg-[#052030]/80"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right Status + Undo + Alerts Bell + Download ZIP */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`hud-btn-cut px-3 py-1 border font-display text-[9.5px] font-bold tracking-[0.12em] uppercase whitespace-nowrap ${topStatusClass}`}
            role="status"
            aria-live="polite"
          >
            {topStatusLabel}
          </div>

          <button
            type="button"
            onClick={() => setActiveModal("calendar")}
            className={`h-8 px-2 border bg-[#00070d]/85 flex items-center gap-1.5 font-hud-mono text-[10px] shrink-0 whitespace-nowrap transition-colors ${
              !googleNeedsAuth
                ? "border-[#00ff88]/55 text-emerald-200 hover:border-[#00ff88]"
                : "border-[var(--hud-cyan)]/35 text-[#8ef7ff] hover:text-white hover:border-[var(--hud-cyan)]"
            }`}
            title={
              !googleNeedsAuth
                ? `Google connected (${googleUserEmail || "account"})`
                : "Connect Google Calendar & Tasks"
            }
          >
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline">
              {!googleNeedsAuth ? "GOOGLE ON" : "GOOGLE"}
            </span>
          </button>

          {undoStack.length > 0 && (
            <button
              type="button"
              onClick={handleUndoLast}
              className="h-8 px-2 border border-[var(--hud-cyan)]/40 bg-[#00070d]/85 text-[#8ef7ff] hover:text-white hover:border-[var(--hud-cyan)] flex items-center gap-1 font-hud-mono text-[10px] shrink-0 whitespace-nowrap"
              title={`Undo: ${undoStack[0].label} (Ctrl+Z)`}
              aria-label={`Undo ${undoStack[0].label}`}
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">UNDO</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveModal("alerts")}
            className="relative w-8 h-8 border border-[var(--hud-cyan)]/35 bg-[#00070d]/85 text-[#8ef7ff] hover:text-white hover:border-[var(--hud-cyan)] flex items-center justify-center shrink-0"
            aria-label="Open alerts"
            title="Important Alerts"
          >
            <Bell className="w-3.5 h-3.5" />
            {unresolvedAlerts.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#ff3355] text-white font-hud-mono text-[9px] font-bold flex items-center justify-center">
                {unresolvedAlerts.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadPythonZip}
            disabled={downloadingZip}
            className="hud-btn-cut px-3 py-1.5 bg-[var(--hud-cyan)] text-[#000a12] font-display text-[10px] font-extrabold tracking-[0.11em] uppercase flex items-center gap-1 shadow-[0_0_14px_color-mix(in_srgb,var(--hud-cyan)_35%,transparent)] hover:brightness-110 transition-all disabled:opacity-60 whitespace-nowrap"
          >
            <span className="inline-flex items-center shrink-0">
              <Download className="w-3 h-3" />
            </span>
            <span>{downloadingZip ? "PACK..." : "PYTHON .ZIP"}</span>
          </button>
        </div>
      </header>

      {/* Preview Session Auth Recovery Banner */}
      {apiMode === "auth" && (
        <div
          role="alert"
          className="border border-amber-400/60 bg-amber-950/65 px-3 py-1 font-hud-mono text-[11px] text-amber-100 flex flex-wrap items-center justify-between gap-2 shrink-0"
        >
          <span className="min-w-0">
            Preview session cookie expired or is blocked. Refresh to reconnect, or allow cookies for this preview.
          </span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="hud-btn-cut px-3 py-0.5 bg-amber-400 text-[#040914] font-display text-[10px] font-bold tracking-[0.12em] uppercase whitespace-nowrap shrink-0"
          >
            RECONNECT
          </button>
        </div>
      )}

      {/* Real Confirmation Gate Banner (Mark LVIII safety pattern) */}
      {confirmRequest && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label={confirmRequest.title}
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-1.5rem)] max-w-xl"
        >
          <div
            className={`hud-panel-chamfer-sm border px-3.5 py-2.5 font-hud-mono text-[11px] flex flex-wrap items-center justify-between gap-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.75)] ${
              confirmRequest.danger
                ? "border-red-400/85 bg-[#22070c]/95 text-red-100"
                : "border-amber-400/85 bg-[#211503]/95 text-amber-100"
            }`}
          >
            <div className="min-w-0">
              <span className="font-bold">{confirmRequest.title}: </span>
              <span>{confirmRequest.detail}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmRequest(null)}
                className="px-2.5 py-1 border border-white/30 bg-[#020814]/85 text-white font-display text-[9.5px] font-bold tracking-[0.12em] uppercase"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = confirmRequest.onConfirm;
                  setConfirmRequest(null);
                  action();
                }}
                className={`hud-btn-cut px-3 py-1 font-display text-[9.5px] font-bold tracking-[0.12em] uppercase ${
                  confirmRequest.danger
                    ? "bg-red-500 text-white"
                    : "bg-amber-400 text-[#040914]"
                }`}
              >
                {confirmRequest.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transient Notification Banner */}
      {noticeMsg && (
        <div className="border border-[#00f0ff]/45 bg-[#041d38]/95 px-3 py-1 font-hud-mono text-[11px] text-[#9ef2ff] flex items-center justify-between gap-3 shrink-0">
          <span className="truncate">{noticeMsg}</span>
          <button
            type="button"
            onClick={() => setNoticeMsg(null)}
            className="text-[#00f0ff] hover:text-white shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* MAIN CONTENT VIEW */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col">
        {activeTab === "command" && (
          <div
            key="tab-command"
            className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-[252px_minmax(0,1.25fr)_286px_258px] 2xl:grid-cols-[268px_minmax(0,1.35fr)_316px_280px] gap-1.5 items-stretch"
          >
            {/* COLUMN 1 (LEFT): 01 Systems, 02 Connected Devices, 03 Upcoming Schedule, 04 Important Alerts */}
            <aside className="flex flex-col gap-1.5 min-h-0">
              <HudModule
                index="01"
                title="Systems"
                ruler="left"
                panelStyle={look.panelStyle}
                className="shrink-0"
                right={
                  <button
                    type="button"
                    onClick={handleSystemScan}
                    className="font-hud-mono text-[9.5px] text-[#7ab6cc] hover:text-white"
                  >
                    {scanning ? `${scanProgress}%` : "Scan"}
                  </button>
                }
              >
                <SystemsRingGrid
                  cpuCores={cpuCores}
                  memoryPct={memoryPct}
                  storagePct={storagePct}
                  healthPct={systemHealthScore}
                  stopped={status === "stopped"}
                />
                <div className="mt-1 pt-1 border-t border-[var(--hud-cyan)]/18 flex items-center justify-between gap-2 font-hud-mono text-[9.5px] text-[#7ab6cc]">
                  <span>{`PWR ${batteryPct !== null ? `${batteryPct}%` : "AC"}`}</span>
                  <span>{!online ? "NET OFF" : downlinkMbps !== null ? `${downlinkMbps} Mb/s` : "NET ON"}</span>
                  <span className="text-[#00ff88] tabular-nums">{formatUptime(uptimeSeconds)}</span>
                </div>
              </HudModule>

              <HudModule
                index="02"
                title="Connected Devices"
                ruler="left"
                panelStyle={look.panelStyle}
                className="shrink-0"
                right={
                  <button
                    type="button"
                    onClick={() => setActiveModal("devices")}
                    className="font-hud-mono text-[9.5px] text-[#00ff88] hover:text-white tabular-nums"
                  >
                    <span>{onlineDevicesCount}</span>
                    <span>{" ONLINE"}</span>
                  </button>
                }
              >
                <div className="space-y-0.5">
                  {devices.slice(0, 7).map((dev) => (
                    <button
                      key={dev.id}
                      type="button"
                      onClick={() => {
                        setDevices((prev) =>
                          prev.map((d) => (d.id === dev.id ? { ...d, online: !d.online } : d))
                        );
                      }}
                      className="w-full px-1 py-0.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--hud-cyan)]/10 transition-colors"
                      title="Click to toggle Online/Offline"
                    >
                      <span className="font-hud-mono text-[10.5px] text-[#d8f8ff] truncate">
                        {dev.name}
                      </span>
                      <span
                        className={`font-hud-mono text-[9.5px] shrink-0 ${
                          dev.online ? "text-[#00ff88]" : "text-[#5f8ca1]"
                        }`}
                      >
                        {dev.online ? "Online" : "Offline"}
                      </span>
                    </button>
                  ))}
                </div>
              </HudModule>

              <HudModule
                index="03"
                title="Upcoming Schedule"
                ruler="left"
                panelStyle={look.panelStyle}
                className="shrink-0"
                right={
                  <button
                    type="button"
                    onClick={() => setActiveModal("calendar")}
                    className="font-hud-mono text-[9px] text-[#7ceeff] hover:text-white uppercase"
                  >
                    Calendar
                  </button>
                }
              >
                <div className="space-y-1">
                  {!googleNeedsAuth ? (
                    googleEventsLoading && googleEvents.length === 0 ? (
                      <div className="py-2 text-center font-hud-mono text-[10px] text-[#7ab6cc]">
                        Syncing Google Calendar...
                      </div>
                    ) : googleEvents.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setActiveModal("calendar")}
                        className="w-full py-2 text-center font-hud-mono text-[10px] text-[#7ab6cc] hover:text-white"
                      >
                        No upcoming Google events · Open Calendar
                      </button>
                    ) : (
                      (() => {
                        const todayStart = new Date();
                        todayStart.setHours(0, 0, 0, 0);
                        const upcoming = googleEvents.filter(
                          (ev) => getEventEndMs(ev) >= todayStart.getTime()
                        );
                        if (upcoming.length === 0) {
                          return (
                            <button
                              type="button"
                              onClick={() => setActiveModal("calendar")}
                              className="w-full py-2 text-center font-hud-mono text-[10px] text-[#7ab6cc] hover:text-white"
                            >
                              No upcoming Google events · Open Calendar
                            </button>
                          );
                        }
                        return upcoming.slice(0, 4).map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => setActiveModal("calendar")}
                            className="w-full flex items-center gap-2 text-left py-0.5 px-1 hover:bg-[var(--hud-cyan)]/10 transition-colors"
                            title="Open in Google Calendar manager"
                          >
                            <span className="font-hud-mono text-[10px] text-[var(--hud-cyan)] tabular-nums shrink-0 w-11 truncate">
                              {formatEventTimeShort(ev)}
                            </span>
                            <div className="min-w-0 leading-tight">
                              <div className="font-hud-mono text-[10.5px] text-white truncate">
                                {ev.summary || "Untitled event"}
                              </div>
                              <div className="font-hud-mono text-[9px] text-[#6faec4] truncate">
                                {`${formatEventDateLabel(ev)}${ev.location ? ` · ${ev.location}` : ""}`}
                              </div>
                            </div>
                          </button>
                        ));
                      })()
                    )
                  ) : (
                    schedule.slice(0, 4).map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() =>
                          setSchedule((prev) =>
                            prev.map((item) =>
                              item.id === ev.id ? { ...item, done: !item.done } : item
                            )
                          )
                        }
                        className="w-full flex items-center gap-2 text-left py-0.5 px-1 hover:bg-[var(--hud-cyan)]/10 transition-colors"
                        title="Click to mark complete"
                      >
                        <span className="font-hud-mono text-[10px] text-[var(--hud-cyan)] tabular-nums shrink-0 w-9">
                          {ev.time}
                        </span>
                        <div className="min-w-0 leading-tight">
                          <div
                            className={`font-hud-mono text-[10.5px] truncate ${
                              ev.done ? "text-[#6c98ab] line-through" : "text-white"
                            }`}
                          >
                            {ev.title}
                          </div>
                          <div className="font-hud-mono text-[9px] text-[#6faec4] truncate">
                            {ev.subtitle}
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </HudModule>

              <HudModule
                index="04"
                title="Important Alerts"
                ruler="left"
                panelStyle={look.panelStyle}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
                right={
                  <button
                    type="button"
                    onClick={() => setActiveModal("alerts")}
                    className="font-hud-mono text-[9px] text-[#7ceeff] hover:text-white uppercase"
                  >
                    View All
                  </button>
                }
              >
                <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
                  {unresolvedAlerts.length === 0 ? (
                    <p className="font-hud-mono text-[10.5px] text-[#00ff88] py-3 text-center">
                      All alerts resolved.
                    </p>
                  ) : (
                    unresolvedAlerts.slice(0, 3).map((al) => (
                      <div
                        key={al.id}
                        className="px-2 py-1.5 border border-[var(--hud-cyan)]/20 bg-[#00070d]/80 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 leading-tight">
                          <div className="font-hud-mono text-[10px] text-white truncate">
                            {al.title}
                          </div>
                          <div className="font-hud-mono text-[9px] text-[#7ab6cc] truncate">
                            {al.detail}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (al.actionLabel === "Run") {
                              handleSystemScan();
                              setAlerts((prev) =>
                                prev.map((a) =>
                                  a.id === al.id ? { ...a, resolved: true } : a
                                )
                              );
                            } else {
                              setActiveModal("alerts");
                            }
                          }}
                          className="px-2 py-0.5 border border-[var(--hud-cyan)]/40 bg-[var(--hud-cyan)]/12 text-[#8ef7ff] font-hud-mono text-[9.5px] hover:bg-[var(--hud-cyan)]/24 shrink-0"
                        >
                          {al.actionLabel}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </HudModule>
            </aside>

            {/* COLUMN 2 (MIDDLE): Main Holographic Interface + Acoustic Waveform Bar */}
            <section className="flex flex-col gap-1.5 min-w-0 min-h-0">
              {/* Main Core Panel (mirrors MARK 85 / JARVIS AI CORE centerpiece) */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`hud-panel hud-panel-chamfer hud-core-bg p-3 flex-1 min-h-0 flex flex-col justify-between overflow-hidden transition-all ${
                  isDragOver
                    ? "border-[#00f0ff] shadow-[0_0_28px_rgba(0,240,255,0.45),inset_0_0_32px_rgba(0,240,255,0.2)]"
                    : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2 shrink-0">
                  <div>
                    <h2 className="font-display text-lg font-extrabold tracking-[0.12em] text-white hud-text-glow leading-none">
                      {profile.assistantName || "AUDIO // CORE"}
                    </h2>
                    <div className="mt-1 font-hud-mono text-[10px] tracking-[0.16em] text-[#7bc3d8] uppercase">
                      {`System Diagnostics · ${memories.length} Saved Memories`}
                    </div>
                  </div>
                  <span className="font-hud-mono text-[10px] text-[#8ef7ff] whitespace-nowrap">
                    {previewStatusText}
                  </span>
                </div>

                {/* Inner Split: Left 7 Diagnostics Stack + Center Animated Globe */}
                <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-[164px_minmax(0,1fr)] gap-2 items-center my-1">
                  <div className="space-y-1.5 font-hud-mono text-[10.5px]">
                    <button
                      type="button"
                      onClick={() =>
                        setModelSize((prev) =>
                          prev === "tiny" ? "base" : prev === "base" ? "small" : "tiny"
                        )
                      }
                      className="w-full text-left px-2 py-1 border border-[#00f0ff]/18 bg-[#020a18]/72 hover:border-[#00f0ff]/50 transition-colors"
                      title="Click to cycle Whisper model size"
                    >
                      <div className="flex justify-between gap-1 text-[9.5px] text-[#00f0ff] uppercase">
                        <span>AI Model</span>
                        <span className="text-white">{modelSize}</span>
                      </div>
                      <div className="text-[9.5px] text-[#7ab6cc] truncate">
                        Whisper · click to cycle
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setLanguage((prev) =>
                          prev === "auto"
                            ? "en"
                            : prev === "en"
                            ? "bn"
                            : prev === "bn"
                            ? "hi"
                            : "auto"
                        )
                      }
                      className="w-full text-left px-2 py-1 border border-[#00f0ff]/18 bg-[#020a18]/72 hover:border-[#00f0ff]/50 transition-colors"
                      title="Click to cycle language"
                    >
                      <div className="flex justify-between gap-1 text-[9.5px] text-[#00f0ff] uppercase">
                        <span>Language</span>
                        <span className="text-white truncate">{LANGUAGE_LABELS[language]}</span>
                      </div>
                      <div className="text-[9.5px] text-[#7ab6cc]">Click to switch</div>
                    </button>

                    <div className="px-2 py-1 border border-[#00f0ff]/18 bg-[#020a18]/72">
                      <div className="flex justify-between gap-1 text-[9.5px] text-[#00f0ff] uppercase">
                        <span>Voice</span>
                        <span className={voiceActive || recording ? "text-emerald-300" : "text-white"}>
                          {voiceActive || recording ? "Listening" : "Ready"}
                        </span>
                      </div>
                      <div className="text-[9.5px] text-[#7ab6cc]">
                        {settings.speakResponses ? "Responses On" : "Silent Mode"}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveModal("devices")}
                      className="w-full text-left px-2 py-1 border border-[#00f0ff]/18 bg-[#020a18]/72 hover:border-[#00f0ff]/50 transition-colors"
                    >
                      <div className="flex justify-between gap-1 text-[9.5px] text-[#00f0ff] uppercase">
                        <span>Connected</span>
                        <span className="text-white tabular-nums">
                          <span>{onlineDevicesCount}</span>
                          <span>{` / ${devices.length}`}</span>
                        </span>
                      </div>
                      <div className="text-[9.5px] text-[#7ab6cc]">Manage apps</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab("history")}
                      className="w-full text-left px-2 py-1 border border-[#00f0ff]/18 bg-[#020a18]/72 hover:border-[#00f0ff]/50 transition-colors"
                    >
                      <div className="flex justify-between gap-1 text-[9.5px] text-[#00f0ff] uppercase">
                        <span>Archive</span>
                        <span className="text-white tabular-nums">{history.length}</span>
                      </div>
                      <div className="text-[9.5px] text-[#7ab6cc]">Saved transcripts</div>
                    </button>

                    <div className="px-2 py-1 border border-[#00f0ff]/18 bg-[#020a18]/72">
                      <div className="flex justify-between gap-1 text-[9.5px] text-[#00f0ff] uppercase">
                        <span>Storage</span>
                        <span className="text-white tabular-nums">
                          {storagePct !== null ? `${storagePct}%` : "Local"}
                        </span>
                      </div>
                      <div className="text-[9.5px] text-[#7ab6cc]">Browser quota</div>
                    </div>

                    <div className="px-2 py-1 border border-[#00f0ff]/18 bg-[#020a18]/72">
                      <div className="flex justify-between gap-1 text-[9.5px] text-[#00f0ff] uppercase">
                        <span>Running</span>
                        <span className="text-emerald-300 tabular-nums">
                          {formatUptime(uptimeSeconds)}
                        </span>
                      </div>
                      <div className="text-[9.5px] text-[#7ab6cc]">Session uptime</div>
                    </div>
                  </div>

                  {/* Center Mark LVIII Arc Core / Reactor Globe / Compact */}
                  <div className="flex items-center justify-center min-w-0 min-h-0 h-full">
                    <ArcReactorCore
                      busy={status === "transcribing"}
                      progress={decodeProgress}
                      recording={recording || voiceActive}
                      speaking={ttsGenerating}
                      stopped={status === "stopped"}
                      hasFile={Boolean(audioFile)}
                      isDragOver={isDragOver}
                      filename={audioFile?.name}
                      fileSizeLabel={audioFile ? formatBytes(audioFile.size) : undefined}
                      onTriggerUpload={() => fileInputRef.current?.click()}
                      centerStyle={look.centerStyle}
                      parallax={look.parallax}
                      assistantLabel={profile.assistantName || "AUDIO // CORE"}
                      cpuLabel={`${cpuCores}C`}
                      memoryPct={memoryPct}
                      storagePct={storagePct}
                      healthPct={systemHealthScore}
                      compact
                    />
                  </div>
                </div>

                {/* Error Alert if any */}
                {errorMsg && (
                  <div
                    role="alert"
                    className="mb-1 border border-red-400/70 bg-red-950/55 px-2.5 py-1 font-hud-mono text-[10.5px] text-red-200 truncate shrink-0"
                  >
                    {errorMsg}
                  </div>
                )}

                {/* Bottom Status Strip inside Center Panel */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#00f0ff]/20 font-hud-mono text-[10px] shrink-0">
                  <span className="text-[#7ab6cc] uppercase tracking-[0.14em]">
                    <span>{"STATUS "}</span>
                    <span
                      className={
                        status === "stopped" || status === "error"
                          ? "text-red-300"
                          : "text-emerald-300"
                      }
                    >
                      {status === "stopped"
                        ? "STOPPED"
                        : status === "transcribing"
                        ? `DECODING ${decodeProgress}%`
                        : "ONLINE"}
                    </span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveModal("stt")}
                      className="text-[#8ef7ff] hover:text-white"
                    >
                      Audio Studio
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveModal("tts")}
                      className="text-[#8ef7ff] hover:text-white"
                    >
                      Voice Studio
                    </button>
                  </div>
                </div>
              </div>

              {/* Lower Acoustic Waveform & Mode Bar (mirrors J.A.R.V.I.S. AI CORE / LISTENING) */}
              <div className="hud-panel hud-panel-chamfer-sm px-3 py-2 shrink-0 grid grid-cols-1 sm:grid-cols-[68px_minmax(0,1fr)_122px] gap-2.5 items-center">
                <button
                  type="button"
                  onClick={toggleVoiceCommand}
                  className={`mx-auto w-[60px] h-[60px] rounded-full border-2 flex items-center justify-center transition-all shrink-0 ${
                    status === "stopped"
                      ? "border-red-500 bg-red-950/60 text-red-200"
                      : recording || voiceActive
                      ? "border-red-400 bg-red-950/70 shadow-[0_0_22px_rgba(239,68,68,0.55)] text-red-200"
                      : "border-[#00f0ff] bg-[radial-gradient(circle,rgba(0,240,255,0.34),rgba(2,14,32,0.94))] shadow-[0_0_22px_rgba(0,240,255,0.45)] text-[#c9f8ff] hover:scale-105"
                  }`}
                  aria-label="Toggle voice command"
                  title="Click for Voice Command"
                >
                  {recording || voiceActive ? (
                    <Square key="bar-stop" className="w-5 h-5" />
                  ) : (
                    <Mic key="bar-mic" className="w-5 h-5" />
                  )}
                </button>

                <div className="min-w-0 flex flex-col gap-1">
                  <div className="flex items-center justify-center gap-2 leading-none">
                    <span className="font-display text-[11px] font-bold tracking-[0.16em] text-white">
                      AUDIO // CORE
                    </span>
                    <span className="font-hud-mono text-[10px] tracking-[0.16em] text-[#00f0ff] tabular-nums">
                      {acousticHeadline}
                    </span>
                  </div>
                  <WaveformBar
                    active={status === "transcribing" || ttsGenerating || scanning}
                    recording={recording || voiceActive}
                    hasFile={Boolean(audioFile)}
                    stream={micStream}
                    heightClass="h-[54px]"
                  />
                  {status === "transcribing" && (
                    <div
                      className="h-1 w-full bg-[#020814] border border-[#00f0ff]/25 overflow-hidden"
                      role="progressbar"
                      aria-valuenow={decodeProgress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="h-full w-full bg-gradient-to-r from-[#008ea8] via-[#00f0ff] to-emerald-300 origin-left transition-transform duration-150"
                        style={{ transform: `scaleX(${decodeProgress / 100})` }}
                      />
                    </div>
                  )}
                  <div className="text-center font-hud-mono text-[9.5px] text-[#7ab6cc] truncate tabular-nums">
                    {status === "transcribing"
                      ? `Decoding audio stream · ${decodeProgress}% complete`
                      : voiceActive && voiceInterim
                      ? `Hearing: "${voiceInterim}"`
                      : voiceActive
                      ? 'Listening… try "Open Calendar", "Add task ...", or "System Scan"'
                      : recording
                      ? `Recording microphone · ${formatDuration(recordingSeconds)}`
                      : "Tap the mic for voice commands, or drop an audio file above"}
                  </div>
                </div>

                {/* Vertical 4-Stage Mode List */}
                <div className="hidden sm:flex flex-col gap-1 font-hud-mono text-[9.5px] uppercase">
                  {(
                    [
                      { id: "listening", label: "Listening" },
                      { id: "thinking", label: "Thinking" },
                      { id: "planning", label: "Planning" },
                      { id: "executing", label: "Executing" },
                    ] as const
                  ).map((st) => {
                    const active = activeStage === st.id && status !== "stopped";
                    return (
                      <div
                        key={st.id}
                        className={`px-2 py-0.5 border tracking-[0.1em] ${
                          active
                            ? "border-[#00f0ff] bg-[#00f0ff]/18 text-white shadow-[0_0_10px_rgba(0,240,255,0.28)]"
                            : "border-[#00f0ff]/18 bg-[#020814]/65 text-[#6faec4]"
                        }`}
                      >
                        {st.label}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* COLUMN 3 (RIGHT): 05 Active Tasks, 06 Operations, 07 Approvals, 08 Right Now */}
            <aside className="flex flex-col gap-1.5 min-h-0">
              <HudModule
                index="05"
                title="Active Tasks"
                ruler="right"
                panelStyle={look.panelStyle}
                className="shrink-0"
                right={
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAddingTask((v) => !v)}
                      className="px-1.5 py-0.5 border border-[var(--hud-cyan)]/45 bg-[var(--hud-cyan)]/12 text-[#8ef7ff] font-hud-mono text-[9.5px] flex items-center gap-0.5 hover:bg-[var(--hud-cyan)]/24"
                    >
                      <Plus className="w-2.5 h-2.5" />
                      <span>NEW</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveModal("tasks")}
                      className="font-hud-mono text-[9.5px] text-[#7ab6cc] hover:text-white"
                    >
                      <span className="tabular-nums">
                        {!googleNeedsAuth
                          ? `Tasks (${googleTasks.filter((t) => t.status !== "completed").length})`
                          : `All (${tasks.length})`}
                      </span>
                    </button>
                  </div>
                }
              >
                {addingTask && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newTaskTitle.trim()) return;
                      setTasks((prev) => [
                        {
                          id: `tk_${Date.now()}`,
                          title: newTaskTitle.trim(),
                          due: "Today",
                          progress: 0,
                        },
                        ...prev,
                      ]);
                      setNewTaskTitle("");
                      setAddingTask(false);
                      showNotice("Task added.");
                    }}
                    className="flex gap-1 mb-1.5"
                  >
                    <input
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="New task..."
                      className="flex-1 min-w-0 bg-[#00070d] border border-[var(--hud-cyan)]/40 px-2 py-0.5 font-hud-mono text-[10.5px] text-white focus:outline-none focus:border-[var(--hud-cyan)]"
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="px-2 py-0.5 bg-[var(--hud-cyan)] text-[#000a12] font-hud-mono text-[10px] font-bold"
                    >
                      Add
                    </button>
                  </form>
                )}

                <div className="space-y-1.5">
                  {!googleNeedsAuth ? (
                    googleTasksLoading && googleTasks.length === 0 ? (
                      <div className="py-2 text-center font-hud-mono text-[10px] text-[#7ab6cc]">
                        Syncing Google Tasks...
                      </div>
                    ) : googleTasks.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setActiveModal("tasks")}
                        className="w-full py-2 text-center font-hud-mono text-[10px] text-[#7ab6cc] hover:text-white"
                      >
                        No tasks in list · Open Task Manager
                      </button>
                    ) : (
                      googleTasks
                        .filter((t) => t.status !== "completed")
                        .slice(0, 4)
                        .map((tk) => (
                          <button
                            key={tk.id}
                            type="button"
                            onClick={() => setActiveModal("tasks")}
                            className="w-full text-left flex items-center justify-between gap-2 hover:bg-[var(--hud-cyan)]/8 p-0.5 transition-colors font-hud-mono text-[10.5px]"
                            title="Manage in Google Tasks"
                          >
                            <span className="text-white truncate">{tk.title}</span>
                            <span className="text-[var(--hud-cyan)] tabular-nums shrink-0 text-[9.5px]">
                              {tk.due ? tk.due.slice(5, 10) : "OPEN"}
                            </span>
                          </button>
                        ))
                    )
                  ) : (
                    tasks.slice(0, 4).map((tk) => (
                      <button
                        key={tk.id}
                        type="button"
                        onClick={() =>
                          setTasks((prev) =>
                            prev.map((item) =>
                              item.id === tk.id
                                ? { ...item, progress: item.progress >= 100 ? 0 : Math.min(100, item.progress + 15) }
                                : item
                            )
                          )
                        }
                        className="w-full text-left block hover:bg-[var(--hud-cyan)]/8 p-0.5 transition-colors"
                        title="Click to advance progress"
                      >
                        <div className="flex items-center justify-between gap-2 font-hud-mono text-[10.5px]">
                          <span className="text-white truncate">{tk.title}</span>
                          <span className="text-[var(--hud-cyan)] tabular-nums shrink-0">
                            {tk.progress}%
                          </span>
                        </div>
                        <div className="mt-0.5 h-1.5 w-full bg-[#00070d] border border-[var(--hud-cyan)]/20 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[var(--hud-cyan-mid)] to-[var(--hud-cyan)] transition-[width] duration-200"
                            style={{ width: `${tk.progress}%` }}
                          />
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </HudModule>

              <HudModule
                index="06"
                title="Current Operations"
                ruler="right"
                panelStyle={look.panelStyle}
                className="shrink-0"
                right={
                  <span className="font-hud-mono text-[9.5px] text-[#7ceeff] tabular-nums">
                    <span>{runningOpsCount}</span>
                    <span>{" RUNNING"}</span>
                  </span>
                }
              >
                <div className="space-y-1.5">
                  {liveOperations.map((op) => (
                    <div
                      key={op.id}
                      className="px-2 py-1.5 border border-[var(--hud-cyan)]/20 bg-[#00070d]/80"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 leading-tight">
                          <div className="font-hud-mono text-[10.5px] text-white truncate">
                            {op.title}
                          </div>
                          <div className="font-hud-mono text-[9px] text-[#7ab6cc] truncate">
                            {op.paused ? "Paused" : op.detail}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-hud-mono text-[10px] text-[var(--hud-cyan)] tabular-nums">
                            {op.progress}%
                          </span>
                          {op.system && (
                            <button
                              type="button"
                              onClick={() =>
                                setOperations((prev) =>
                                  prev.map((item) =>
                                    item.id === op.id ? { ...item, paused: !item.paused } : item
                                  )
                                )
                              }
                              className="text-[#8ef7ff] hover:text-white"
                              aria-label={op.paused ? "Resume operation" : "Pause operation"}
                            >
                              {op.paused ? (
                                <Play className="w-3 h-3" />
                              ) : (
                                <Pause className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="mt-1 h-1 w-full bg-[#011521] overflow-hidden">
                        <div
                          className={`h-full transition-[width] duration-200 ${
                            op.paused ? "bg-[#ffb547]/70" : "bg-[var(--hud-cyan)]"
                          }`}
                          style={{ width: `${op.progress}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </HudModule>

              <HudModule
                index="07"
                title="Needs Approval"
                ruler="right"
                panelStyle={look.panelStyle}
                className="shrink-0"
                right={
                  <span className="px-1.5 py-0.2 bg-[#ff3355]/90 text-white font-hud-mono text-[9.5px] font-bold tabular-nums">
                    {pendingApprovals.length}
                  </span>
                }
              >
                {pendingApprovals.length === 0 ? (
                  <p className="font-hud-mono text-[10.5px] text-[#00ff88] py-2 text-center">
                    No approvals pending.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {pendingApprovals.slice(0, 1).map((ap) => (
                      <div
                        key={ap.id}
                        className="p-2 border border-red-400/35 bg-red-950/20 space-y-1.5"
                      >
                        <div className="leading-tight">
                          <div className="font-hud-mono text-[10.5px] text-white truncate">
                            {ap.title}
                          </div>
                          <div className="font-hud-mono text-[9.5px] text-[#a6c9d6] truncate">
                            {ap.detail}
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setApprovals((prev) =>
                                prev.map((item) =>
                                  item.id === ap.id ? { ...item, status: "approved" } : item
                                )
                              );
                              showNotice(`Approved: ${ap.title}`, true);
                            }}
                            className="px-2.5 py-0.5 bg-[var(--hud-cyan)] text-[#000a12] font-hud-mono text-[10px] font-bold hover:brightness-110"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setApprovals((prev) =>
                                prev.map((item) =>
                                  item.id === ap.id ? { ...item, status: "declined" } : item
                                )
                              );
                              showNotice(`Declined: ${ap.title}`);
                            }}
                            className="px-2.5 py-0.5 border border-[var(--hud-cyan)]/35 bg-[#00070d] text-[#9ad5e8] font-hud-mono text-[10px] hover:text-white"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </HudModule>

              <HudModule
                index="08"
                title="Right Now"
                ruler="right"
                panelStyle={look.panelStyle}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
                <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveModal("tasks")}
                    className="w-full px-2 py-1.5 border border-[#00ff88]/35 bg-emerald-950/20 hover:border-[#00ff88] flex items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0 leading-tight">
                      <div className="font-hud-mono text-[10px] text-emerald-200 truncate">
                        {topTask ? `Next: ${topTask.title}` : "All tasks complete"}
                      </div>
                      <div className="font-hud-mono text-[9px] text-[#7ab6cc] truncate">
                        {topTask ? `${topTask.progress}% · ${topTask.due}` : "Click to add a task"}
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-[#00ff88] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={handleSystemScan}
                    className="w-full px-2 py-1.5 border border-[var(--hud-cyan)]/25 bg-[#00070d]/75 hover:border-[var(--hud-cyan)] flex items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0 leading-tight">
                      <div className="font-hud-mono text-[10px] text-white truncate">
                        <span>{"System health "}</span>
                        <span className="tabular-nums">{systemHealthScore}%</span>
                      </div>
                      <div className="font-hud-mono text-[9px] text-[#7ab6cc] truncate">
                        {online ? "Network active · tap to scan" : "Offline mode"}
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-[var(--hud-cyan)] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveModal("calendar")}
                    className="w-full px-2 py-1.5 border border-[var(--hud-cyan)]/25 bg-[#00070d]/75 hover:border-[var(--hud-cyan)] flex items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0 leading-tight">
                      <div className="font-hud-mono text-[10px] text-white truncate">
                        {nextEvent ? `${nextEvent.time} · ${nextEvent.title}` : "Schedule clear"}
                      </div>
                      <div className="font-hud-mono text-[9px] text-[#7ab6cc] truncate">
                        {nextEvent ? nextEvent.subtitle : "Tap to open calendar"}
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-[var(--hud-cyan)] shrink-0" />
                  </button>
                </div>
              </HudModule>
            </aside>

            {/* COLUMN 4 (FAR RIGHT): Quick Actions, Compact Audio-to-Text, Compact Text-to-Audio, Emergency */}
            <aside className="flex flex-col gap-1.5 min-h-0">
              {/* Quick Actions */}
              <HudModule
                index="09"
                title="Quick Actions"
                ruler="right"
                panelStyle={look.panelStyle}
                className="space-y-1.5 shrink-0"
                right={
                  <button
                    type="button"
                    onClick={() => setActiveModal("voice")}
                    className="font-hud-mono text-[9px] text-[var(--hud-cyan)] hover:text-white uppercase tracking-[0.08em] whitespace-nowrap"
                    title="Open Voice Command Module"
                  >
                    Module
                  </button>
                }
              >

                <button
                  type="button"
                  onClick={toggleVoiceCommand}
                  className={`w-full px-2.5 py-1.5 border transition-colors flex items-center gap-2 font-display text-[10px] font-bold tracking-[0.12em] uppercase text-left whitespace-nowrap ${
                    voiceActive
                      ? "border-red-400 bg-red-950/50 text-red-100"
                      : "border-[#00f0ff]/35 bg-[#020814]/78 text-white hover:border-[#00f0ff] hover:bg-[#00f0ff]/12"
                  }`}
                >
                  <span className="inline-flex items-center shrink-0">
                    <Mic className="w-3.5 h-3.5 text-[#00f0ff]" />
                  </span>
                  <span>{voiceActive ? "Listening..." : "Voice Command"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveModal("calendar")}
                  className="w-full px-2.5 py-1.5 border border-[#00f0ff]/35 bg-[#020814]/78 hover:border-[#00f0ff] hover:bg-[#00f0ff]/12 transition-colors flex items-center gap-2 font-display text-[10px] font-bold tracking-[0.12em] text-white uppercase text-left whitespace-nowrap"
                >
                  <span className="inline-flex items-center shrink-0">
                    <Calendar className="w-3.5 h-3.5 text-[#00f0ff]" />
                  </span>
                  <span>Open Calendar</span>
                </button>

                <button
                  type="button"
                  onClick={handleSystemScan}
                  className="w-full px-2.5 py-1.5 border border-[#00f0ff]/35 bg-[#020814]/78 hover:border-[#00f0ff] hover:bg-[#00f0ff]/12 transition-colors flex items-center gap-2 font-display text-[10px] font-bold tracking-[0.12em] text-white uppercase text-left whitespace-nowrap"
                >
                  <span className="inline-flex items-center shrink-0">
                    <Radar className={`w-3.5 h-3.5 text-[#00f0ff] ${scanning ? "animate-spin" : ""}`} />
                  </span>
                  <span>{scanning ? `Scanning ${scanProgress}%` : "System Scan"}</span>
                </button>
              </HudModule>

              {/* 10 Audio-to-Text Compact Module */}
              <HudModule
                index="10"
                title="Audio-to-Text"
                ruler="right"
                panelStyle={look.panelStyle}
                className="space-y-1.5 flex-1 min-h-0 flex flex-col justify-between overflow-hidden"
                right={
                  <button
                    type="button"
                    onClick={() => setActiveModal("stt")}
                    className="text-[#8ef7ff] hover:text-white inline-flex items-center gap-0.5 font-hud-mono text-[9.5px] whitespace-nowrap"
                    title="Open full Audio-to-Text Studio"
                  >
                    <span>Full</span>
                    <Maximize2 className="w-2.5 h-2.5" />
                  </button>
                }
              >
                <div
                  className={`space-y-1.5 transition-colors ${
                    isDragOver ? "ring-1 ring-[var(--hud-cyan)] bg-[var(--hud-cyan)]/10" : ""
                  }`}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1 min-w-0 px-2 py-1 border border-[var(--hud-cyan)]/35 bg-[#00070d]/85 text-left font-hud-mono text-[10px] text-[#dff6ff] hover:border-[var(--hud-cyan)] flex items-center gap-1.5 truncate"
                      title={
                        audioFile
                          ? `${audioFile.name} (${formatBytes(audioFile.size)})`
                          : "Upload audio file (max 5 GB)"
                      }
                    >
                      <Upload className="w-3 h-3 text-[var(--hud-cyan)] shrink-0" />
                      <span className="truncate">
                        {audioFile
                          ? `${audioFile.name} (${formatBytes(audioFile.size)})`
                          : "Upload audio (5 GB max)"}
                      </span>
                    </button>
                    {audioFile && (
                      <button
                        type="button"
                        onClick={() => {
                          if (fileInputRef.current) fileInputRef.current.value = "";
                          applyAudioFile(null);
                        }}
                        className="px-1.5 py-1 border border-[var(--hud-cyan)]/30 bg-[#00070d] text-[#7ab6cc] hover:text-white shrink-0"
                        aria-label="Clear audio file"
                        title="Clear audio file"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={toggleRecording}
                      className={`px-2 py-1 border shrink-0 ${
                        recording
                          ? "border-[#00ff88] bg-emerald-950/60 text-[#d8ffec]"
                          : "border-[var(--hud-cyan)]/35 bg-[#00070d] text-[var(--hud-cyan)] hover:border-[var(--hud-cyan)]"
                      }`}
                      aria-label={recording ? "Stop recording" : "Record microphone"}
                    >
                      {recording ? <Square className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1 font-hud-mono text-[10px]">
                    <select
                      value={modelSize}
                      onChange={(e) => setModelSize(e.target.value as ModelSize)}
                      aria-label="Whisper model size"
                      className="bg-[#00070d] border border-[var(--hud-cyan)]/30 px-1.5 py-0.5 text-white focus:outline-none focus:border-[var(--hud-cyan)]"
                    >
                      <option value="tiny">tiny</option>
                      <option value="base">base</option>
                      <option value="small">small</option>
                    </select>
                    <select
                      value={language}
                      onChange={(e) => {
                        const code = e.target.value as LanguageCode;
                        setLanguage(code);
                        if (!transcript) setDetectedLanguage(LANGUAGE_LABELS[code]);
                      }}
                      aria-label="Audio language"
                      className="bg-[#00070d] border border-[var(--hud-cyan)]/30 px-1.5 py-0.5 text-white focus:outline-none focus:border-[var(--hud-cyan)]"
                    >
                      <option value="auto">Auto</option>
                      <option value="en">EN</option>
                      <option value="bn">BN</option>
                      <option value="hi">HI</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={handleTranscribe}
                    disabled={!audioFile || status === "transcribing" || status === "stopped" || recording}
                    className="hud-btn-cut relative overflow-hidden w-full py-1.5 px-2 bg-[var(--hud-cyan)] text-[#000a12] font-display text-[9.5px] font-extrabold tracking-[0.12em] uppercase disabled:opacity-50 whitespace-nowrap"
                  >
                    {status === "transcribing" && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 bg-white/30 origin-left transition-transform duration-150"
                        style={{ transform: `scaleX(${decodeProgress / 100})` }}
                      />
                    )}
                    <span className="relative tabular-nums">
                      {status === "transcribing" ? `DECODING ${decodeProgress}%` : "TRANSCRIBE"}
                    </span>
                  </button>

                  <div className="flex items-center justify-between gap-1 font-hud-mono text-[9.5px] text-[#7ab6cc]">
                    <span className="truncate">
                      {transcript
                        ? `${transcript.trim().split(/\s+/).length.toLocaleString()}w · ${transcript.length.toLocaleString()}c`
                        : "Max 5 GB · 50M chars"}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleExportDocx()}
                      disabled={!transcript.trim() || exportingDocx}
                      className="text-[var(--hud-cyan)] hover:text-white disabled:opacity-35 shrink-0"
                    >
                      .DOCX
                    </button>
                  </div>
                </div>
              </HudModule>

              {/* 11 Text-to-Audio Compact Module */}
              <HudModule
                index="11"
                title="Text-to-Audio"
                ruler="right"
                panelStyle={look.panelStyle}
                className="space-y-1.5 flex-1 min-h-0 flex flex-col justify-between overflow-hidden"
                right={
                  <button
                    type="button"
                    onClick={() => setActiveModal("tts")}
                    className="text-[#8ef7ff] hover:text-white inline-flex items-center gap-0.5 font-hud-mono text-[9.5px] whitespace-nowrap"
                    title="Open full Text-to-Audio Studio"
                  >
                    <span>Full</span>
                    <Maximize2 className="w-2.5 h-2.5" />
                  </button>
                }
              >
                <div
                  className={`space-y-1.5 flex-1 min-h-0 flex flex-col transition-colors ${
                    ttsIsDragOver ? "ring-1 ring-[var(--hud-cyan)] bg-[var(--hud-cyan)]/10" : ""
                  }`}
                  onDragOver={handleTtsDragOver}
                  onDragLeave={handleTtsDragLeave}
                  onDrop={handleTtsDrop}
                >
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => ttsFileInputRef.current?.click()}
                      disabled={ttsReadingFile || ttsGenerating}
                      className="flex-1 min-w-0 px-2 py-0.5 border border-[var(--hud-cyan)]/35 bg-[#00070d]/85 text-left font-hud-mono text-[9.5px] text-[#dff6ff] hover:border-[var(--hud-cyan)] flex items-center gap-1 truncate disabled:opacity-50"
                      title={
                        ttsFile
                          ? `${ttsFile.name} (${formatBytes(ttsFile.size)} · ${ttsCharCount.toLocaleString()} chars)`
                          : "Upload text file (max 5 GB / 50M chars)"
                      }
                    >
                      <Upload className="w-2.5 h-2.5 text-[var(--hud-cyan)] shrink-0" />
                      <span className="truncate">
                        {ttsReadingFile
                          ? "Reading..."
                          : ttsFile
                          ? `${ttsFile.name} (${formatBytes(ttsFile.size)})`
                          : "Upload text (5 GB)"}
                      </span>
                    </button>
                    {ttsFile && (
                      <button
                        type="button"
                        onClick={handleClearTtsFile}
                        className="px-1 py-0.5 border border-[var(--hud-cyan)]/30 bg-[#00070d] text-[#7ab6cc] hover:text-white shrink-0"
                        aria-label="Clear text file"
                        title="Clear text file"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>

                  <textarea
                    value={ttsText}
                    onChange={(e) => handleChangeTtsText(e.target.value)}
                    placeholder="Type text or drop .txt/.docx/.md/.srt..."
                    className="flex-1 min-h-[36px] w-full bg-[#00070d]/90 border border-[var(--hud-cyan)]/30 px-2 py-1 font-hud-mono text-[10.5px] text-[#e6f9ff] placeholder:text-[#4e8599] focus:outline-none focus:border-[var(--hud-cyan)] resize-none"
                  />

                  <div className="grid grid-cols-2 gap-1 font-hud-mono text-[10px] shrink-0">
                    <select
                      value={ttsVoice}
                      onChange={(e) => setTtsVoice(e.target.value)}
                      aria-label="TTS voice"
                      className="bg-[#00070d] border border-[var(--hud-cyan)]/30 px-1.5 py-0.5 text-white focus:outline-none focus:border-[var(--hud-cyan)]"
                    >
                      <option value="Kore">Kore</option>
                      <option value="Zephyr">Zephyr</option>
                      <option value="Puck">Puck</option>
                      <option value="Charon">Charon</option>
                      <option value="Fenrir">Fenrir</option>
                    </select>
                    <select
                      value={ttsLanguage}
                      onChange={(e) => setTtsLanguage(e.target.value)}
                      aria-label="TTS language"
                      className="bg-[#00070d] border border-[var(--hud-cyan)]/30 px-1.5 py-0.5 text-white focus:outline-none focus:border-[var(--hud-cyan)]"
                    >
                      <option value="en-US">en-US</option>
                      <option value="bn-BD">bn-BD</option>
                      <option value="hi-IN">hi-IN</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1 shrink-0">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={ttsGenerating ? handleCancelTts : handleGenerateTts}
                      disabled={
                        !ttsGenerating &&
                        ((!ttsText.trim() && !(ttsFile && ttsIsLargePreview)) ||
                          ttsReadingFile ||
                          status === "stopped")
                      }
                      className={`hud-btn-cut flex-1 py-1.5 px-2 font-display text-[9.5px] font-extrabold tracking-[0.12em] uppercase disabled:opacity-50 whitespace-nowrap truncate ${
                        ttsGenerating
                          ? "bg-red-500/80 text-white"
                          : "bg-[var(--hud-cyan)] text-[#000a12]"
                      }`}
                      title={ttsGenerating ? "Cancel generation" : "Generate speech audio"}
                    >
                      {ttsGenerating ? ttsProgress || "CANCEL" : "GENERATE"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadTtsWav}
                      disabled={!ttsAudioUrl}
                      className="hud-btn-cut px-2 py-1.5 border border-[var(--hud-cyan)]/45 bg-[var(--hud-cyan)]/12 text-[#8ef7ff] font-hud-mono text-[9.5px] disabled:opacity-35"
                      title="Download WAV"
                    >
                      .WAV
                    </button>
                  </div>
                  {ttsError ? (
                    <div className="font-hud-mono text-[9px] text-red-300 truncate">{ttsError}</div>
                  ) : ttsAudioUrl ? (
                    <audio
                      key={ttsAudioUrl}
                      src={ttsAudioUrl}
                      controls
                      className="w-full h-6 accent-[var(--hud-cyan)]"
                    />
                  ) : (
                    <div className="font-hud-mono text-[9px] text-[#7ab6cc] truncate">
                      {ttsCharCount.toLocaleString()} / 50M chars
                    </div>
                  )}
                </div>
              </HudModule>

              {/* 12 Emergency Controls */}
              <HudModule
                index="12"
                title="Emergency"
                ruler="right"
                accent="red"
                panelStyle={look.panelStyle}
                className="space-y-1.5 shrink-0"
                right={<AlertTriangle className="w-3 h-3 text-[#ff3355]" />}
              >
                <button
                  type="button"
                  onClick={handleEmergencyStop}
                  className="hud-btn-cut w-full py-2 px-3 border border-red-400/80 bg-gradient-to-r from-red-800 via-red-600 to-red-800 text-white font-display text-[10.5px] font-extrabold tracking-[0.14em] uppercase flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(255,51,85,0.42)] hover:brightness-110 transition-all whitespace-nowrap"
                >
                  <span className="inline-flex items-center shrink-0">
                    <Power className="w-3.5 h-3.5" />
                  </span>
                  <span>Emergency Stop</span>
                </button>

                <button
                  type="button"
                  onClick={handleTakeControl}
                  className="hud-btn-cut w-full py-1.5 px-3 border border-[var(--hud-cyan)]/60 bg-gradient-to-r from-[#064e7c] via-[#0284c7] to-[#064e7c] text-white font-display text-[10px] font-bold tracking-[0.14em] uppercase flex items-center justify-center gap-1.5 hover:brightness-110 transition-all whitespace-nowrap"
                >
                  <span className="inline-flex items-center shrink-0">
                    <Shield className="w-3.5 h-3.5" />
                  </span>
                  <span>{status === "stopped" ? "Resume Control" : "Take Control"}</span>
                </button>
              </HudModule>
            </aside>
          </div>
        )}

        {activeTab === "python" && (
          <div key="tab-python-wrap" className="flex-1 min-h-0 overflow-y-auto pr-1">
            <PythonKitView
              key="tab-python"
              onDownloadZip={handleDownloadPythonZip}
              downloadingZip={downloadingZip}
            />
          </div>
        )}

        {activeTab === "guide" && (
          <div key="tab-guide-wrap" className="flex-1 min-h-0 overflow-y-auto pr-1">
            <InstallGuideView
              key="tab-guide"
              onDownloadZip={handleDownloadPythonZip}
              downloadingZip={downloadingZip}
            />
          </div>
        )}

        {activeTab === "history" && (
          <div key="tab-history-wrap" className="flex-1 min-h-0 overflow-y-auto pr-1">
            <HistoryView
              key="tab-history"
              records={history}
              onLoadRecord={(rec) => {
                setTranscript(rec.transcript);
                setActiveSourceName(rec.filename);
                setDetectedLanguage(rec.detectedLanguage);
                setModelSize(rec.modelSize);
                setIncludeTimestamps(rec.includeTimestamps);
                setProcessingSeconds(rec.processingSeconds);
                setStatus("complete");
                setActiveTab("command");
                setActiveModal("stt");
                showNotice(`Loaded ${rec.filename}.`);
              }}
              onCopyRecord={(rec) => handleCopyText(rec.transcript)}
              onExportRecordDocx={(rec) =>
                handleExportDocx({
                  transcript: rec.transcript,
                  filename: rec.filename,
                  detectedLanguage: rec.detectedLanguage,
                  modelSize: rec.modelSize,
                  includeTimestamps: rec.includeTimestamps,
                })
              }
              onDeleteRecord={(id) => {
                const removed = history.find((item) => item.id === id);
                setHistory((prev) => prev.filter((item) => item.id !== id));
                if (removed) {
                  pushUndo(`Delete "${removed.filename}"`, () =>
                    setHistory((prev) => [removed, ...prev])
                  );
                }
                showNotice("Entry removed.");
              }}
              onClearAll={() => {
                if (history.length === 0) return;
                const snapshot = [...history];
                setConfirmRequest({
                  title: "Clear transcript archive",
                  detail: `Remove all ${snapshot.length} saved transcript record(s)?`,
                  confirmLabel: "Clear All",
                  danger: true,
                  onConfirm: () => {
                    setHistory([]);
                    pushUndo("Clear transcript archive", () => setHistory(snapshot));
                    showNotice("Local archive cleared.");
                  },
                });
              }}
            />
          </div>
        )}
      </main>

      {/* MARK LVIII BOTTOM DOCK */}
      <div className="relative z-10 shrink-0">
        <MarkDock
          version={APP_VERSION}
          weather={weather}
          online={online}
          networkLabel={networkLabel}
          activeModal={activeModal}
          onOpenModal={setActiveModal}
          recording={recording}
          voiceActive={voiceActive}
          onToggleTalk={toggleVoiceCommand}
          settings={settings}
          onToggleAutoApprove={() =>
            setSettings((prev) => ({ ...prev, autoApprove: !prev.autoApprove }))
          }
          onToggleSpeak={() =>
            setSettings((prev) => ({ ...prev, speakResponses: !prev.speakResponses }))
          }
          onToggleFreeHand={() =>
            setSettings((prev) => {
              const next = !prev.freeHand;
              showNotice(next ? "Free Hand mode enabled." : "Free Hand mode disabled.");
              return { ...prev, freeHand: next };
            })
          }
          onlineDevicesCount={onlineDevicesCount}
        />
      </div>

      {/* All Interactive HUD Modals */}
      <CommandModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        schedule={schedule}
        onAddEvent={(time, title, subtitle) => {
          setSchedule((prev) =>
            [...prev, { id: `ev_${Date.now()}`, time, title, subtitle }].sort((a, b) =>
              a.time.localeCompare(b.time)
            )
          );
          showNotice("Calendar event added.");
        }}
        onToggleEvent={(id) =>
          setSchedule((prev) =>
            prev.map((ev) => (ev.id === id ? { ...ev, done: !ev.done } : ev))
          )
        }
        onDeleteEvent={(id) => {
          const removed = schedule.find((ev) => ev.id === id);
          setSchedule((prev) => prev.filter((ev) => ev.id !== id));
          if (removed) {
            pushUndo(`Remove event "${removed.title}"`, () =>
              setSchedule((prev) =>
                [...prev, removed].sort((a, b) => a.time.localeCompare(b.time))
              )
            );
          }
        }}
        alerts={alerts}
        onRunAlertAction={(al) => {
          if (al.actionLabel === "Run") {
            handleSystemScan();
          }
          setAlerts((prev) =>
            prev.map((item) => (item.id === al.id ? { ...item, resolved: true } : item))
          );
          showNotice(`Action completed for: ${al.title}`);
        }}
        onResolveAlert={(id) => {
          const target = alerts.find((item) => item.id === id);
          setAlerts((prev) =>
            prev.map((item) => (item.id === id ? { ...item, resolved: true } : item))
          );
          if (target && !target.resolved) {
            pushUndo(`Dismiss alert "${target.title}"`, () =>
              setAlerts((prev) =>
                prev.map((item) => (item.id === id ? { ...item, resolved: false } : item))
              )
            );
          }
        }}
        onClearResolvedAlerts={() => {
          const resolvedSnapshot = alerts.filter((a) => a.resolved);
          if (resolvedSnapshot.length === 0) return;
          setConfirmRequest({
            title: "Clear resolved alerts",
            detail: `Remove ${resolvedSnapshot.length} resolved alert(s)?`,
            confirmLabel: "Clear",
            onConfirm: () => {
              const prevSnapshot = [...alerts];
              setAlerts((prev) => prev.filter((item) => !item.resolved));
              pushUndo("Clear resolved alerts", () => setAlerts(prevSnapshot));
              showNotice("Resolved alerts cleared.");
            },
          });
        }}
        tasks={tasks}
        onAddTask={(title, due) => {
          setTasks((prev) => [{ id: `tk_${Date.now()}`, title, due, progress: 0 }, ...prev]);
          showNotice("Task created.");
        }}
        onUpdateTaskProgress={(id, progress) =>
          setTasks((prev) =>
            prev.map((item) => (item.id === id ? { ...item, progress } : item))
          )
        }
        onDeleteTask={(id) => {
          const removed = tasks.find((t) => t.id === id);
          setTasks((prev) => prev.filter((item) => item.id !== id));
          if (removed) {
            pushUndo(`Delete task "${removed.title}"`, () =>
              setTasks((prev) => [removed, ...prev])
            );
          }
        }}
        devices={devices}
        onToggleDevice={(id) =>
          setDevices((prev) =>
            prev.map((d) => (d.id === id ? { ...d, online: !d.online } : d))
          )
        }
        onAddDevice={(name, category) => {
          setDevices((prev) => [
            ...prev,
            { id: `dev_${Date.now()}`, name, category, online: true, color: "#00f0ff" },
          ]);
          showNotice(`${name} connected.`);
        }}
        onDeleteDevice={(id) => {
          const removed = devices.find((d) => d.id === id);
          setDevices((prev) => prev.filter((d) => d.id !== id));
          if (removed) {
            pushUndo(`Disconnect "${removed.name}"`, () =>
              setDevices((prev) => [...prev, removed])
            );
          }
        }}
        weather={weather}
        onSetWeatherCity={(city) => {
          setSettings((prev) => ({ ...prev, weatherCity: city }));
          showNotice(`Updating weather for ${city}...`);
        }}
        audioFile={audioFile}
        audioUrl={audioUrl}
        modelSize={modelSize}
        language={language}
        includeTimestamps={includeTimestamps}
        status={status}
        decodeProgress={decodeProgress}
        transcript={transcript}
        copied={copied}
        exportingDocx={exportingDocx}
        errorMsg={errorMsg}
        recording={recording}
        onTriggerUpload={() => fileInputRef.current?.click()}
        onClearAudio={() => {
          if (fileInputRef.current) fileInputRef.current.value = "";
          applyAudioFile(null);
        }}
        onToggleRecording={toggleRecording}
        onChangeModel={setModelSize}
        onChangeLanguage={(code) => {
          setLanguage(code);
          if (!transcript) setDetectedLanguage(LANGUAGE_LABELS[code]);
        }}
        onChangeTimestamps={setIncludeTimestamps}
        onTranscribe={handleTranscribe}
        onChangeTranscript={handleChangeTranscript}
        onCopyTranscript={() => handleCopyText()}
        onExportTxt={handleExportTxt}
        onExportDocx={() => handleExportDocx()}
        onDropAudioFile={applyAudioFile}
        ttsText={ttsText}
        ttsFile={ttsFile}
        ttsCharCount={ttsCharCount}
        ttsIsLargePreview={ttsIsLargePreview}
        ttsReadingFile={ttsReadingFile}
        ttsVoice={ttsVoice}
        ttsLanguage={ttsLanguage}
        ttsStyle={ttsStyle}
        ttsGenerating={ttsGenerating}
        ttsProgress={ttsProgress}
        ttsAudioUrl={ttsAudioUrl}
        ttsError={ttsError}
        onChangeTtsText={handleChangeTtsText}
        onTriggerTtsUpload={() => ttsFileInputRef.current?.click()}
        onDropTtsFile={(file) => void applyTtsFile(file)}
        onClearTtsFile={handleClearTtsFile}
        onChangeTtsVoice={setTtsVoice}
        onChangeTtsLanguage={setTtsLanguage}
        onChangeTtsStyle={setTtsStyle}
        onUseTranscriptForTts={() => {
          const clean = transcript.trim();
          if (!clean) return;
          const capped = clean.slice(0, MAX_TEXT_CHARS);
          if (ttsFileInputRef.current) ttsFileInputRef.current.value = "";
          setTtsFile(null);
          setTtsIsLargePreview(false);
          setTtsText(capped);
          setTtsCharCount(capped.length);
          showNotice("Transcript loaded into Text-to-Audio.");
        }}
        onGenerateTts={handleGenerateTts}
        onCancelTts={handleCancelTts}
        onDownloadTtsWav={handleDownloadTtsWav}
        onClearTts={handleClearTts}
        look={look}
        onChangeLook={(next) => {
          setLook(next);
          showNotice(`Look updated: ${next.theme} · ${next.bgPattern}.`);
        }}
        onResetLook={() => {
          setLook(DEFAULT_LOOK);
          showNotice("Appearance reset to default.");
        }}
        profile={profile}
        memories={memories}
        onChangeProfile={setProfile}
        onAddMemory={(category: MemoryCategory, key: string, value: string) => {
          const entry: MemoryEntry = {
            id: `mem_${Date.now()}`,
            category,
            key,
            value,
            updatedAt: new Date().toISOString(),
          };
          setMemories((prev) => [entry, ...prev]);
          showNotice(`Saved memory: ${key}`);
        }}
        onDeleteMemory={(id) => {
          const removed = memories.find((m) => m.id === id);
          setMemories((prev) => prev.filter((m) => m.id !== id));
          if (removed) {
            pushUndo(`Delete memory "${removed.key}"`, () =>
              setMemories((prev) => [removed, ...prev])
            );
          }
        }}
        onClearAllMemories={() => {
          if (memories.length === 0) return;
          const snapshot = [...memories];
          setConfirmRequest({
            title: "Wipe all memories",
            detail: `Delete all ${snapshot.length} locally saved memory entries?`,
            confirmLabel: "Wipe All",
            danger: true,
            onConfirm: () => {
              setMemories([]);
              pushUndo("Wipe all memories", () => setMemories(snapshot));
              showNotice("All saved memories cleared.");
            },
          });
        }}
        health={health}
        apiMode={apiMode}
        settings={settings}
        onToggleSetting={(key) => {
          setSettings((prev) => {
            const next = !prev[key];
            if (key === "freeHand") {
              showNotice(next ? "Free Hand mode enabled." : "Free Hand mode disabled.");
            }
            return { ...prev, [key]: next };
          });
        }}
        onOpenModal={setActiveModal}
        onOpenTab={setActiveTab}
        onDownloadPythonZip={handleDownloadPythonZip}
        downloadingZip={downloadingZip}
        onSystemScan={handleSystemScan}
        scanning={scanning}
        onEmergencyStop={handleEmergencyStop}
        onTakeControl={handleTakeControl}
        onToggleVoiceCommand={toggleVoiceCommand}
        voiceActive={voiceActive}
        historyCount={history.length}
        speechSupported={speechSupported}
        voiceInterim={voiceInterim}
        voiceLang={voiceLang}
        voiceLog={voiceLog}
        customVoiceRules={customVoiceRules}
        onChangeVoiceLang={(lang) => {
          setVoiceLang(lang);
          showNotice(`Voice language set to ${lang}.`);
        }}
        onExecuteVoiceCommand={handleVoiceCommandText}
        onClearVoiceLog={() => {
          if (voiceLog.length === 0) return;
          const snapshot = [...voiceLog];
          setVoiceLog([]);
          pushUndo("Clear voice command log", () => setVoiceLog(snapshot));
          showNotice("Voice command log cleared.");
        }}
        onAddCustomVoiceRule={(phrase, actionId) => {
          const rule: CustomVoiceRule = {
            id: `cvr_${Date.now()}`,
            phrase: phrase.trim(),
            actionId,
            createdAt: new Date().toISOString(),
          };
          setCustomVoiceRules((prev) => [rule, ...prev]);
          showNotice(`Voice rule added: "${rule.phrase}"`);
        }}
        onDeleteCustomVoiceRule={(id) => {
          const removed = customVoiceRules.find((r) => r.id === id);
          setCustomVoiceRules((prev) => prev.filter((r) => r.id !== id));
          if (removed) {
            pushUndo(`Remove voice rule "${removed.phrase}"`, () =>
              setCustomVoiceRules((prev) => [removed, ...prev])
            );
          }
        }}
        googleCheckingAuth={googleCheckingAuth}
        googleNeedsAuth={googleNeedsAuth}
        googleUserEmail={googleUserEmail}
        googleIsSigningIn={googleIsSigningIn}
        googleAuthNotice={googleAuthNotice}
        onGoogleSignIn={() => {
          void handleGoogleSignIn();
        }}
        onGoogleSignOut={() => {
          void handleGoogleSignOut();
        }}
        googleEvents={googleEvents}
        googleCalendarTitle={googleCalendarTitle}
        googleCalendarTimeZone={googleCalendarTimeZone}
        googleEventsLastSyncedAt={googleEventsLastSyncedAt}
        googleEventsLoading={googleEventsLoading}
        googleEventsError={googleEventsError}
        onRefreshGoogleEvents={() => {
          void refreshGoogleEvents();
        }}
        onCreateGoogleEvent={async (input: CalendarEventInput) => {
          if (!googleToken) {
            handleGoogleExpired();
            return;
          }
          try {
            await createCalendarEvent(googleToken, input);
            showNotice(`Google Calendar event created: ${input.summary}`, true);
            await refreshGoogleEvents(googleToken);
          } catch (err) {
            if (err instanceof GoogleAuthExpiredError) {
              handleGoogleExpired();
            } else {
              setGoogleEventsError(
                err instanceof Error ? err.message : "Could not create event."
              );
            }
          }
        }}
        onUpdateGoogleEvent={async (eventId: string, input: CalendarEventInput) => {
          if (!googleToken) {
            handleGoogleExpired();
            return;
          }
          try {
            await updateCalendarEvent(googleToken, eventId, input);
            showNotice(`Google Calendar event updated: ${input.summary}`, true);
            await refreshGoogleEvents(googleToken);
          } catch (err) {
            if (err instanceof GoogleAuthExpiredError) {
              handleGoogleExpired();
            } else {
              setGoogleEventsError(
                err instanceof Error ? err.message : "Could not update event."
              );
            }
          }
        }}
        onDeleteGoogleEvent={async (eventId: string) => {
          if (!googleToken) {
            handleGoogleExpired();
            return;
          }
          try {
            await deleteCalendarEvent(googleToken, eventId);
            showNotice("Google Calendar event deleted.");
            await refreshGoogleEvents(googleToken);
          } catch (err) {
            if (err instanceof GoogleAuthExpiredError) {
              handleGoogleExpired();
            } else {
              setGoogleEventsError(
                err instanceof Error ? err.message : "Could not delete event."
              );
            }
          }
        }}
        googleTaskLists={googleTaskLists}
        googleSelectedListId={googleSelectedListId}
        onSelectGoogleTaskList={(listId: string) => {
          setGoogleSelectedListId(listId);
          void refreshGoogleTasks(undefined, listId);
        }}
        onCreateGoogleTaskList={async (title: string) => {
          if (!googleToken) {
            handleGoogleExpired();
            return;
          }
          try {
            const created = await createTaskList(googleToken, title);
            setGoogleTaskLists((prev) => [...prev, created]);
            setGoogleSelectedListId(created.id);
            setGoogleTasks([]);
            showNotice(`Task list created: ${created.title}`, true);
          } catch (err) {
            if (err instanceof GoogleAuthExpiredError) {
              handleGoogleExpired();
            } else {
              setGoogleTasksError(
                err instanceof Error ? err.message : "Could not create task list."
              );
            }
          }
        }}
        googleTasks={googleTasks}
        googleTasksLoading={googleTasksLoading}
        googleTasksError={googleTasksError}
        onRefreshGoogleTasks={() => {
          void refreshGoogleTasks();
        }}
        onCreateGoogleTask={async (input: TaskInput) => {
          if (!googleToken || !googleSelectedListId) {
            if (!googleToken) handleGoogleExpired();
            return;
          }
          try {
            await createTask(googleToken, googleSelectedListId, input);
            showNotice(`Google Task added: ${input.title}`, true);
            await refreshGoogleTasks(googleToken, googleSelectedListId);
          } catch (err) {
            if (err instanceof GoogleAuthExpiredError) {
              handleGoogleExpired();
            } else {
              setGoogleTasksError(
                err instanceof Error ? err.message : "Could not create task."
              );
            }
          }
        }}
        onUpdateGoogleTask={async (taskId: string, patch: Partial<TaskInput>) => {
          if (!googleToken || !googleSelectedListId) {
            if (!googleToken) handleGoogleExpired();
            return;
          }
          try {
            await updateTask(googleToken, googleSelectedListId, taskId, patch);
            showNotice("Google Task updated.", true);
            await refreshGoogleTasks(googleToken, googleSelectedListId);
          } catch (err) {
            if (err instanceof GoogleAuthExpiredError) {
              handleGoogleExpired();
            } else {
              setGoogleTasksError(
                err instanceof Error ? err.message : "Could not update task."
              );
            }
          }
        }}
        onDeleteGoogleTask={async (taskId: string) => {
          if (!googleToken || !googleSelectedListId) {
            if (!googleToken) handleGoogleExpired();
            return;
          }
          try {
            await deleteTask(googleToken, googleSelectedListId, taskId);
            showNotice("Google Task deleted.");
            await refreshGoogleTasks(googleToken, googleSelectedListId);
          } catch (err) {
            if (err instanceof GoogleAuthExpiredError) {
              handleGoogleExpired();
            } else {
              setGoogleTasksError(
                err instanceof Error ? err.message : "Could not delete task."
              );
            }
          }
        }}
        onRequestConfirm={setConfirmRequest}
      />
    </div>
  );
}
