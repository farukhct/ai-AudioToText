import { type ChangeEvent, type DragEvent, useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileAudio,
  FileCode2,
  FileText,
  Mic,
  RotateCcw,
  Square,
  Upload,
  X,
} from "lucide-react";
import { ArcReactorCore } from "./components/ArcReactorCore";
import { HistoryView } from "./components/HistoryView";
import { InstallGuideView } from "./components/InstallGuideView";
import { PythonKitView } from "./components/PythonKitView";
import { RadialGauge } from "./components/RadialGauge";
import { TextToAudioView } from "./components/TextToAudioView";
import { WaveformBar } from "./components/WaveformBar";
import { buildDocxBlobClient } from "./lib/docxClient";
import { isBinaryResponse, readJsonResponse } from "./lib/http";
import { buildPythonKitZipBlob } from "./lib/pythonKitBundle";
import type {
  HudStatus,
  LanguageCode,
  ModelSize,
  ServerHealth,
  TabId,
  TranscriptRecord,
} from "./types";

const HISTORY_STORAGE_KEY = "audio_core_transcript_history_v1";
const ALLOWED_EXTS = ["mp3", "wav", "m4a", "ogg", "flac", "mp4", "webm"];

const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  auto: "Auto-Detect",
  en: "English",
  bn: "Bengali",
  hi: "Hindi",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return "—";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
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
  const [activeTab, setActiveTab] = useState<TabId>("command");
  const [clock, setClock] = useState(() => new Date());
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [apiMode, setApiMode] = useState<"checking" | "live" | "static">("checking");

  // Audio state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioDuration, setAudioDuration] = useState<number | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Options matching the Python spec
  const [modelSize, setModelSize] = useState<ModelSize>("base");
  const [language, setLanguage] = useState<LanguageCode>("auto");
  const [includeTimestamps, setIncludeTimestamps] = useState(false);

  // Transcription & export state
  const [status, setStatus] = useState<HudStatus>("ready");
  const [transcript, setTranscript] = useState("");
  const [detectedLanguage, setDetectedLanguage] = useState("Auto-Detect");
  const [activeSourceName, setActiveSourceName] = useState<string>("");
  const [processingSeconds, setProcessingSeconds] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  // Microphone recording state
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);

  // Local history
  const [history, setHistory] = useState<TranscriptRecord[]>(() => loadHistory());

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  // Persist history
  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 30)));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  // Clock ticker
  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Recording elapsed timer
  useEffect(() => {
    if (!recording) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  // Check server health on mount
  useEffect(() => {
    fetch("/api/health", { cache: "no-store" })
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
      .catch(() => {
        setHealth(null);
        setApiMode("static");
      });
  }, []);

  // Clean up object URL on change/unmount
  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  // Clean up mic stream on unmount
  useEffect(() => {
    return () => {
      if (micStream) {
        micStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [micStream]);

  const showNotice = (msg: string) => {
    setNoticeMsg(msg);
    window.setTimeout(() => {
      setNoticeMsg((cur) => (cur === msg ? null : cur));
    }, 2800);
  };

  const applyAudioFile = (file: File | null) => {
    setErrorMsg(null);
    if (audioUrl) URL.revokeObjectURL(audioUrl);

    if (!file) {
      setAudioFile(null);
      setAudioUrl(null);
      setAudioDuration(null);
      setActiveSourceName("");
      if (status !== "transcribing") setStatus("ready");
      return;
    }

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!ALLOWED_EXTS.includes(ext)) {
      setErrorMsg(
        `Unsupported format (.${ext || "unknown"}). Allowed: ${ALLOWED_EXTS.map((e) => `.${e}`).join(", ")}.`
      );
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setErrorMsg(
        "This file is over 25 MB for the browser preview. Download the local Python kit to process files up to 100 MB offline."
      );
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    setAudioFile(file);
    setAudioUrl(nextUrl);
    setAudioDuration(null);
    setActiveSourceName(file.name);
    setProcessingSeconds(null);
    setStatus("ready");

    // Read duration quietly via Audio element
    const probe = new Audio(nextUrl);
    probe.addEventListener("loadedmetadata", () => {
      if (Number.isFinite(probe.duration)) {
        setAudioDuration(probe.duration);
      }
    });
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    applyAudioFile(file);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0] || null;
    if (file) applyAudioFile(file);
  };

  const startRecording = async () => {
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
        showNotice("Recording captured. Ready to transcribe.");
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
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
  };

  const toggleRecording = () => {
    if (recording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  const handleTranscribe = async () => {
    if (!audioFile || status === "transcribing") return;
    setErrorMsg(null);
    setStatus("transcribing");

    const controller = new AbortController();
    abortRef.current = controller;

    const formData = new FormData();
    formData.append("audio", audioFile);
    formData.append("model_size", modelSize);
    formData.append("language", language);
    formData.append("include_timestamps", includeTimestamps ? "true" : "false");

    try {
      const res = await fetch("/api/transcribe", {
        method: "POST",
        cache: "no-store",
        body: formData,
        signal: controller.signal,
      });
      const data = await readJsonResponse<{
        transcript?: string;
        detected_language?: string;
        processing_seconds?: number;
        error?: string;
      }>(res, "Transcription failed.");
      if (!res.ok) {
        throw new Error(data.error || "Transcription failed.");
      }

      const resultText = String(data.transcript || "");
      const langLabel = String(data.detected_language || LANGUAGE_LABELS[language]);
      const elapsed = Number(data.processing_seconds || 0);
      const words = resultText.trim() ? resultText.trim().split(/\s+/).length : 0;

      setTranscript(resultText);
      setDetectedLanguage(langLabel);
      setActiveSourceName(audioFile.name);
      setProcessingSeconds(elapsed);
      setStatus("complete");
      showNotice("Transcription complete. Edit freely or download .docx.");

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
      if ((err as Error).name === "AbortError") {
        setStatus("ready");
        showNotice("Transcription aborted.");
      } else {
        setStatus("error");
        setErrorMsg(err instanceof Error ? err.message : "Unexpected transcription error.");
      }
    } finally {
      abortRef.current = null;
    }
  };

  const handleCopyText = async (textToCopy = transcript) => {
    if (!textToCopy.trim()) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      showNotice("Transcript copied to clipboard.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showNotice("Clipboard access blocked by browser.");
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
    showNotice("Plain text file downloaded.");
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
        const res = await fetch("/api/export-docx", {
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
        if (isBinaryResponse(res, "wordprocessingml")) {
          blob = await res.blob();
        } else if (!res.ok) {
          const err = await readJsonResponse<{ error?: string }>(
            res,
            "Could not generate Word document."
          ).catch(() => null);
          if (err?.error) throw new Error(err.error);
        }
      } catch (serverErr) {
        if (serverErr instanceof Error && serverErr.message.includes("empty")) {
          throw serverErr;
        }
      }

      if (!blob) {
        blob = await buildDocxBlobClient(payload);
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const stem = payload.filename.replace(/\.[^.]+$/, "") || "transcript";
      a.href = url;
      a.download = `${stem}_transcript.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showNotice("Formatted Word (.docx) report downloaded.");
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
        const res = await fetch("/api/download-python-kit");
        if (isBinaryResponse(res, "zip")) {
          blob = await res.blob();
        }
      } catch {
        // Fall back to client-side packaging of the real python_bundle files
      }

      if (!blob) {
        blob = await buildPythonKitZipBlob();
      }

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

  const handleReset = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (recording) stopRecording();
    if (fileInputRef.current) fileInputRef.current.value = "";
    applyAudioFile(null);
    setTranscript("");
    setDetectedLanguage(LANGUAGE_LABELS[language]);
    setProcessingSeconds(null);
    setErrorMsg(null);
    setStatus("ready");
    showNotice("Workspace cleared.");
  };

  const wordCount = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;
  const charCount = transcript.length;

  // Real progress percentage driven by actual workflow state
  const pipelinePercent =
    status === "transcribing"
      ? 68
      : transcript.trim().length > 0 || status === "complete"
      ? 100
      : audioFile
      ? 35
      : recording
      ? 20
      : 0;

  const gaugeLabel =
    status === "transcribing"
      ? "ACTIVE"
      : status === "complete"
      ? "COMPLETE"
      : recording
      ? "REC LIVE"
      : audioFile
      ? "LOADED"
      : "STANDBY";

  const statusBadgeText: Record<HudStatus, string> = {
    ready: "READY",
    recording: `RECORDING ${formatDuration(recordingSeconds)}`,
    transcribing: "TRANSCRIBING",
    complete: "COMPLETE",
    error: "ERROR",
  };

  const statusBadgeClass: Record<HudStatus, string> = {
    ready: "border-emerald-400/70 bg-emerald-500/12 text-emerald-200",
    recording: "border-red-400/80 bg-red-500/18 text-red-200 shadow-[0_0_16px_rgba(239,68,68,0.35)]",
    transcribing:
      "border-[#00f0ff] bg-[#00f0ff]/16 text-[#8ef7ff] shadow-[0_0_18px_rgba(0,240,255,0.4)]",
    complete: "border-emerald-400 bg-emerald-500/18 text-emerald-100",
    error: "border-red-400 bg-red-500/16 text-red-200",
  };

  const navItems: { id: TabId; label: string }[] = [
    { id: "command", label: "COMMAND CENTER" },
    { id: "python", label: "PYTHON KIT" },
    { id: "guide", label: "INSTALL GUIDE" },
    { id: "history", label: "HISTORY" },
  ];

  return (
    <div className="min-h-screen flex flex-col max-w-[1440px] mx-auto px-3 sm:px-4 py-3 gap-3">
      {/* Hidden global file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,.wav,.m4a,.ogg,.flac,.mp4,.webm"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* TOP COMMAND BAR (mirrors reference image) */}
      <header className="hud-panel hud-panel-chamfer px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-4">
        {/* Left Brand Zone */}
        <div className="flex items-center gap-3.5 shrink-0">
          <div className="w-10 h-10 rounded-full border-2 border-[#00f0ff] bg-[radial-gradient(circle,rgba(0,240,255,0.32),rgba(2,12,28,0.95))] flex items-center justify-center shadow-[0_0_16px_rgba(0,240,255,0.45)] shrink-0">
            <Mic className="w-5 h-5 text-[#00f0ff]" />
          </div>
          <div className="leading-tight">
            <h1 className="font-display text-base sm:text-lg font-extrabold tracking-[0.14em] text-white hud-text-glow whitespace-nowrap">
              AUDIO // CORE
            </h1>
            <div className="font-hud-mono text-[11px] tracking-[0.12em] text-[#7bc3d8] whitespace-nowrap">
              <span>{clock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
              <span>{" · "}</span>
              <span>{clock.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}</span>
            </div>
          </div>
        </div>

        {/* Center Angled Navigation Tabs */}
        <nav
          className="flex items-center gap-1.5 overflow-x-auto max-w-full"
          aria-label="Workspace sections"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`hud-tab px-4 py-2 font-display text-[11px] font-bold tracking-[0.13em] uppercase transition-all whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? "bg-gradient-to-t from-[#00b8d9]/45 to-[#00f0ff]/18 text-white border-[#00f0ff] shadow-[0_0_18px_rgba(0,240,255,0.35)]"
                    : "bg-[#04142b]/75 text-[#8ac8dc] border-[#00f0ff]/25 hover:text-white hover:bg-[#082247]/80"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right Status & Primary ZIP Download */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className={`hud-btn-cut px-3.5 py-1.5 border font-display text-[10.5px] font-bold tracking-[0.14em] uppercase whitespace-nowrap ${statusBadgeClass[status]}`}
            role="status"
            aria-live="polite"
          >
            {statusBadgeText[status]}
          </div>

          <button
            type="button"
            onClick={handleDownloadPythonZip}
            disabled={downloadingZip}
            className="hud-btn-cut px-4 py-2 bg-gradient-to-r from-[#008fa8] via-[#00e8ff] to-[#008fa8] text-[#031224] font-display text-[11px] font-bold tracking-[0.13em] uppercase flex items-center gap-1.5 shadow-[0_0_18px_rgba(0,240,255,0.38)] hover:brightness-110 transition-all disabled:opacity-60 whitespace-nowrap"
          >
            <span className="inline-flex items-center shrink-0">
              <Download className="w-3.5 h-3.5 shrink-0" />
            </span>
            <span>{downloadingZip ? "PACKING..." : "GET PYTHON .ZIP"}</span>
          </button>
        </div>
      </header>

      {/* Transient Feedback Banner */}
      {noticeMsg && (
        <div className="border border-[#00f0ff]/45 bg-[#041d38]/90 px-4 py-2 font-hud-mono text-xs text-[#9ef2ff] flex items-center justify-between gap-3">
          <span>{noticeMsg}</span>
          <button
            type="button"
            onClick={() => setNoticeMsg(null)}
            className="text-[#00f0ff] hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* MAIN CONTENT VIEW */}
      <main className="flex-1 flex flex-col gap-3">
        {activeTab === "command" && (
          <div key="tab-command" className="flex flex-col gap-3">
            <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)_260px] gap-3 items-stretch">
            {/* LEFT COLUMN: Overview & Audio Telemetry */}
            <aside className="flex flex-col gap-3">
              <div className="hud-panel hud-panel-chamfer p-4">
                <div className="flex items-center justify-between border-b border-[#00f0ff]/25 pb-2 mb-3">
                  <h2 className="font-display text-[11px] font-bold tracking-[0.16em] text-[#00f0ff] uppercase">
                    System Overview
                  </h2>
                  <span className="font-hud-mono text-[10px] text-[#7ab6cc]">
                    {modelSize.toUpperCase()}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="space-y-2 flex-1 min-w-0 font-hud-mono text-[11.5px]">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#7ab6cc]">Preview</span>
                      <span
                        className={`truncate ${
                          apiMode === "live" && health?.hasApiKey
                            ? "text-emerald-300"
                            : apiMode === "static"
                            ? "text-amber-300"
                            : "text-white"
                        }`}
                      >
                        {apiMode === "checking"
                          ? "Checking"
                          : apiMode === "live"
                          ? health?.hasApiKey
                            ? "Active"
                            : "No Key"
                          : "No Backend"}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#7ab6cc]">Offline Kit</span>
                      <span className="text-emerald-300">Ready</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#7ab6cc]">Max File</span>
                      <span className="text-white">
                        {health?.maxUploadMb ?? 25} MB
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#7ab6cc]">Word Out</span>
                      <span className="text-[#00f0ff]">.DOCX</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#7ab6cc]">Archive</span>
                      <span className="text-white">{history.length} saved</span>
                    </div>
                  </div>
                  <RadialGauge percent={pipelinePercent} label={gaugeLabel} sublabel="PROGRESS" />
                </div>
              </div>

              <div className="hud-panel hud-panel-chamfer p-4 flex-1">
                <div className="flex items-center justify-between border-b border-[#00f0ff]/25 pb-2 mb-3">
                  <h2 className="font-display text-[11px] font-bold tracking-[0.16em] text-[#00f0ff] uppercase">
                    Audio Telemetry
                  </h2>
                  <span className="font-hud-mono text-[10px] text-[#7ab6cc]">
                    {audioFile ? "LOADED" : "IDLE"}
                  </span>
                </div>

                <div className="space-y-2.5 font-hud-mono text-xs">
                  <div className="flex justify-between gap-2 border-b border-[#00f0ff]/10 pb-1.5">
                    <span className="text-[#7ab6cc]">Source</span>
                    <span className="text-white truncate max-w-[140px]" title={activeSourceName || "None"}>
                      {activeSourceName || "None"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#00f0ff]/10 pb-1.5">
                    <span className="text-[#7ab6cc]">File Size</span>
                    <span className="text-white">
                      {audioFile ? formatBytes(audioFile.size) : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#00f0ff]/10 pb-1.5">
                    <span className="text-[#7ab6cc]">Duration</span>
                    <span className="text-white">{formatDuration(audioDuration)}</span>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#00f0ff]/10 pb-1.5">
                    <span className="text-[#7ab6cc]">Language</span>
                    <span className="text-[#8ef7ff]">{detectedLanguage}</span>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#00f0ff]/10 pb-1.5">
                    <span className="text-[#7ab6cc]">Elapsed</span>
                    <span className="text-white">
                      {processingSeconds !== null ? `${processingSeconds.toFixed(2)}s` : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#7ab6cc]">Word Count</span>
                    <span className="text-emerald-300">{wordCount.toLocaleString()}</span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#00f0ff]/20">
                  <div className="font-display text-[10px] tracking-[0.14em] text-[#7ab6cc] uppercase mb-2">
                    Accepted Formats
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 font-hud-mono text-[11px] text-[#00f0ff]">
                    {[".MP3", ".WAV", ".M4A", ".OGG", ".FLAC", ".MP4"].map((fmt) => (
                      <div
                        key={fmt}
                        className="text-center py-1 border border-[#00f0ff]/25 bg-[#020814]/65"
                      >
                        {fmt}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </aside>

            {/* CENTER STAGE: Arc Reactor Upload Core + Transcript Terminal */}
            <section className="flex flex-col gap-3 min-w-0">
              {/* Upload Core Panel */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`hud-panel hud-panel-chamfer p-4 transition-all ${
                  isDragOver
                    ? "border-[#00f0ff] shadow-[0_0_28px_rgba(0,240,255,0.38),inset_0_0_32px_rgba(0,240,255,0.16)]"
                    : ""
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#00f0ff]/25 pb-2 mb-2">
                  <div>
                    <h2 className="font-display text-xs font-bold tracking-[0.16em] text-white">
                      WHISPER AUDIO CORE
                    </h2>
                    <p className="font-hud-mono text-[11px] text-[#7ab6cc]">
                      Live preview runs server-side · Download the Python kit for 100% offline use
                    </p>
                  </div>
                  {audioFile && (
                    <button
                      type="button"
                      onClick={() => {
                        if (fileInputRef.current) fileInputRef.current.value = "";
                        applyAudioFile(null);
                      }}
                      className="px-2.5 py-1 border border-[#00f0ff]/35 bg-[#020814]/80 font-hud-mono text-[11px] text-[#9be4f8] hover:text-white hover:border-[#00f0ff] flex items-center gap-1"
                    >
                      <span className="inline-flex items-center shrink-0">
                        <X className="w-3 h-3" />
                      </span>
                      <span>Remove Audio</span>
                    </button>
                  )}
                </div>

                {/* Central Arc Reactor Upload Zone */}
                <ArcReactorCore
                  busy={status === "transcribing"}
                  recording={recording}
                  hasFile={Boolean(audioFile)}
                  isDragOver={isDragOver}
                  filename={audioFile?.name}
                  fileSizeLabel={audioFile ? formatBytes(audioFile.size) : undefined}
                  onTriggerUpload={() => fileInputRef.current?.click()}
                />

                {/* Loaded Audio Preview Player */}
                {audioUrl && (
                  <div className="mb-3 px-3 py-2 border border-[#00f0ff]/25 bg-[#020814]/80 flex items-center gap-3">
                    <FileAudio className="w-4 h-4 text-[#00f0ff] shrink-0" />
                    <audio
                      src={audioUrl}
                      controls
                      className="w-full h-8 accent-[#00f0ff]"
                      aria-label="Audio preview player"
                    />
                  </div>
                )}

                {/* Compact Options Row matching code (1).md */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-1">
                  <div>
                    <label
                      htmlFor="modelSize"
                      className="block font-hud-mono text-[10.5px] uppercase tracking-[0.14em] text-[#7ab6cc] mb-1"
                    >
                      Model Size
                    </label>
                    <select
                      id="modelSize"
                      value={modelSize}
                      onChange={(e) => setModelSize(e.target.value as ModelSize)}
                      className="w-full bg-[#020814]/90 border border-[#00f0ff]/40 px-3 py-2 font-hud-mono text-sm text-white focus:outline-none focus:border-[#00f0ff] focus:shadow-[0_0_12px_rgba(0,240,255,0.3)]"
                    >
                      <option value="tiny">tiny (Fastest)</option>
                      <option value="base">base (Default)</option>
                      <option value="small">small (Best Accuracy)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="languageSelect"
                      className="block font-hud-mono text-[10.5px] uppercase tracking-[0.14em] text-[#7ab6cc] mb-1"
                    >
                      Language
                    </label>
                    <select
                      id="languageSelect"
                      value={language}
                      onChange={(e) => {
                        const code = e.target.value as LanguageCode;
                        setLanguage(code);
                        if (!transcript) setDetectedLanguage(LANGUAGE_LABELS[code]);
                      }}
                      className="w-full bg-[#020814]/90 border border-[#00f0ff]/40 px-3 py-2 font-hud-mono text-sm text-white focus:outline-none focus:border-[#00f0ff] focus:shadow-[0_0_12px_rgba(0,240,255,0.3)]"
                    >
                      <option value="auto">Auto-Detect</option>
                      <option value="en">English</option>
                      <option value="bn">Bengali</option>
                      <option value="hi">Hindi</option>
                    </select>
                  </div>

                  <div>
                    <span className="block font-hud-mono text-[10.5px] uppercase tracking-[0.14em] text-[#7ab6cc] mb-1">
                      Timestamps
                    </span>
                    <label
                      htmlFor="timestampsToggle"
                      className="h-[38px] w-full flex items-center gap-2.5 px-3 bg-[#020814]/90 border border-[#00f0ff]/40 cursor-pointer select-none hover:border-[#00f0ff] transition-colors"
                    >
                      <input
                        id="timestampsToggle"
                        type="checkbox"
                        checked={includeTimestamps}
                        onChange={(e) => setIncludeTimestamps(e.target.checked)}
                        className="w-4 h-4 accent-[#00f0ff]"
                      />
                      <span className="font-hud-mono text-xs text-white whitespace-nowrap">
                        Include Timestamps
                      </span>
                    </label>
                  </div>
                </div>

                {/* Primary Action Button */}
                <button
                  type="button"
                  onClick={handleTranscribe}
                  disabled={!audioFile || status === "transcribing" || recording}
                  className="hud-btn-cut mt-3 w-full py-3.5 px-5 bg-gradient-to-r from-[#008ea8] via-[#00f0ff] to-[#008ea8] text-[#021020] font-display text-xs sm:text-sm font-extrabold tracking-[0.16em] uppercase flex items-center justify-center gap-2.5 shadow-[0_0_24px_rgba(0,240,255,0.45)] hover:brightness-110 transition-all disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span className="inline-flex items-center justify-center shrink-0">
                    {status === "transcribing" ? (
                      <span
                        key="spinner"
                        className="w-4 h-4 rounded-full border-2 border-[#021020]/30 border-t-[#021020] animate-spin"
                        aria-hidden="true"
                      />
                    ) : null}
                  </span>
                  <span>
                    {status === "transcribing"
                      ? "DECODING AUDIO STREAM..."
                      : "INITIALIZE TRANSCRIPTION"}
                  </span>
                </button>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mt-3 border border-red-400/70 bg-red-950/45 px-3.5 py-2.5 font-hud-mono text-xs text-red-200"
                  >
                    {errorMsg}
                  </div>
                )}
              </div>

              {/* Lower Transcript Terminal Panel */}
              <div className="hud-panel hud-panel-chamfer p-4 flex-1 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#00f0ff]/25 pb-2">
                  <span className="font-display text-[11px] font-bold tracking-[0.16em] text-[#00f0ff] uppercase">
                    Transcript Terminal
                  </span>
                  <span className="font-hud-mono text-[11px] text-[#7ab6cc]">
                    {wordCount.toLocaleString()} words · {charCount.toLocaleString()} chars
                  </span>
                </div>

                <WaveformBar
                  active={status === "transcribing"}
                  recording={recording}
                  hasFile={Boolean(audioFile)}
                  stream={micStream}
                />

                <textarea
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="Transcribed text appears here. Review or edit anything before copying or downloading your formatted Microsoft Word (.docx) document."
                  className="flex-1 min-h-[165px] w-full bg-[#020814]/90 border border-[#00f0ff]/35 p-3.5 font-hud-mono text-[13.5px] leading-relaxed text-[#e6f9ff] placeholder:text-[#4e8599] focus:outline-none focus:border-[#00f0ff] focus:shadow-[0_0_16px_rgba(0,240,255,0.22)] resize-y"
                  spellCheck
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="font-hud-mono text-[11px] text-[#7ab6cc]">
                    Editable output · ready for Word (.docx)
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyText()}
                      disabled={!transcript.trim()}
                      className="hud-btn-cut px-4 py-2 border border-[#00f0ff]/45 bg-[#00f0ff]/10 text-[#00f0ff] font-display text-[11px] font-bold tracking-[0.12em] uppercase flex items-center gap-1.5 hover:bg-[#00f0ff]/20 transition-colors disabled:opacity-40 whitespace-nowrap"
                    >
                      <span className="inline-flex items-center shrink-0">
                        {copied ? <Check key="copy-ok" className="w-3.5 h-3.5" /> : <Copy key="copy-ic" className="w-3.5 h-3.5" />}
                      </span>
                      <span>{copied ? "COPIED" : "COPY TEXT"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportTxt}
                      disabled={!transcript.trim()}
                      className="hud-btn-cut px-3.5 py-2 border border-[#00f0ff]/35 bg-[#020814]/85 text-[#dff6ff] font-display text-[11px] font-bold tracking-[0.12em] uppercase flex items-center gap-1.5 hover:border-[#00f0ff] transition-colors disabled:opacity-40 whitespace-nowrap"
                    >
                      <span className="inline-flex items-center shrink-0">
                        <FileText className="w-3.5 h-3.5" />
                      </span>
                      <span>.TXT</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExportDocx()}
                      disabled={!transcript.trim() || exportingDocx}
                      className="hud-btn-cut px-4 py-2 bg-gradient-to-r from-[#0097b2] via-[#00f0ff] to-[#0097b2] text-[#031224] font-display text-[11px] font-extrabold tracking-[0.13em] uppercase flex items-center gap-1.5 shadow-[0_0_18px_rgba(0,240,255,0.4)] hover:brightness-110 transition-all disabled:opacity-40 whitespace-nowrap"
                    >
                      <span className="inline-flex items-center shrink-0">
                        <Download className="w-3.5 h-3.5" />
                      </span>
                      <span>{exportingDocx ? "BUILDING..." : "DOWNLOAD .DOCX"}</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* RIGHT COLUMN: Quick Actions, Pipeline, Recent History & Reset */}
            <aside className="flex flex-col gap-3">
              <div className="hud-panel hud-panel-chamfer p-4 space-y-2.5">
                <div className="border-b border-[#00f0ff]/25 pb-2 font-display text-[11px] font-bold tracking-[0.16em] text-[#00f0ff] uppercase">
                  Quick Actions
                </div>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full px-3 py-2.5 border border-[#00f0ff]/35 bg-[#020814]/75 hover:border-[#00f0ff] hover:bg-[#00f0ff]/10 transition-colors flex items-center gap-2.5 font-display text-[11px] font-bold tracking-[0.12em] text-white uppercase text-left"
                >
                  <span className="inline-flex items-center shrink-0">
                    <Upload className="w-4 h-4 text-[#00f0ff] shrink-0" />
                  </span>
                  <span>UPLOAD AUDIO</span>
                </button>

                <button
                  type="button"
                  onClick={toggleRecording}
                  className={`w-full px-3 py-2.5 border transition-colors flex items-center gap-2.5 font-display text-[11px] font-bold tracking-[0.12em] uppercase text-left ${
                    recording
                      ? "border-red-400 bg-red-950/50 text-red-100"
                      : "border-[#00f0ff]/35 bg-[#020814]/75 text-white hover:border-[#00f0ff] hover:bg-[#00f0ff]/10"
                  }`}
                >
                  <span className="inline-flex items-center shrink-0">
                    {recording ? (
                      <Square key="rec-stop" className="w-4 h-4 text-red-300 shrink-0" />
                    ) : (
                      <Mic key="rec-start" className="w-4 h-4 text-[#00f0ff] shrink-0" />
                    )}
                  </span>
                  <span>{recording ? `STOP (${formatDuration(recordingSeconds)})` : "RECORD MIC"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("python")}
                  className="w-full px-3 py-2.5 border border-[#00f0ff]/35 bg-[#020814]/75 hover:border-[#00f0ff] hover:bg-[#00f0ff]/10 transition-colors flex items-center gap-2.5 font-display text-[11px] font-bold tracking-[0.12em] text-white uppercase text-left"
                >
                  <span className="inline-flex items-center shrink-0">
                    <FileCode2 className="w-4 h-4 text-[#00f0ff] shrink-0" />
                  </span>
                  <span>INSPECT PYTHON CODE</span>
                </button>
              </div>

              <div className="hud-panel hud-panel-chamfer p-4 space-y-2">
                <div className="border-b border-[#00f0ff]/25 pb-2 font-display text-[11px] font-bold tracking-[0.16em] text-[#00f0ff] uppercase">
                  Pipeline Status
                </div>

                {[
                  {
                    label: "01. Audio Input",
                    state: audioFile ? "READY" : recording ? "RECORDING" : "IDLE",
                    done: Boolean(audioFile),
                    active: recording,
                  },
                  {
                    label: "02. Transcription",
                    state:
                      status === "transcribing"
                        ? "RUNNING"
                        : transcript
                        ? "DONE"
                        : status === "error"
                        ? "ERROR"
                        : "IDLE",
                    done: Boolean(transcript),
                    active: status === "transcribing",
                  },
                  {
                    label: "03. Formatting",
                    state: includeTimestamps ? "MM:SS" : "PARAGRAPH",
                    done: Boolean(transcript),
                    active: false,
                  },
                  {
                    label: "04. Word .DOCX",
                    state: exportingDocx ? "BUILDING" : transcript ? "READY" : "WAIT",
                    done: Boolean(transcript) && !exportingDocx,
                    active: exportingDocx,
                  },
                ].map((step) => (
                  <div
                    key={step.label}
                    className={`px-2.5 py-2 border font-hud-mono text-xs flex items-center justify-between gap-2 ${
                      step.active
                        ? "border-[#00f0ff] bg-[#00f0ff]/15 text-white"
                        : step.done
                        ? "border-emerald-400/50 bg-emerald-950/25 text-emerald-200"
                        : "border-[#00f0ff]/18 bg-[#020814]/55 text-[#88c4d9]"
                    }`}
                  >
                    <span className="truncate">{step.label}</span>
                    <span className="text-[10.5px] shrink-0">{step.state}</span>
                  </div>
                ))}
              </div>

              <div className="hud-panel hud-panel-chamfer p-4 flex-1 flex flex-col gap-2">
                <div className="flex items-center justify-between border-b border-[#00f0ff]/25 pb-2">
                  <span className="font-display text-[11px] font-bold tracking-[0.16em] text-[#00f0ff] uppercase">
                    Recent Files
                  </span>
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("history")}
                      className="font-hud-mono text-[10.5px] text-[#7ceeff] hover:text-white"
                    >
                      View All
                    </button>
                  )}
                </div>

                {history.length === 0 ? (
                  <p className="font-hud-mono text-xs text-[#6faec4] py-4 text-center">
                    No completed transcripts yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {history.slice(0, 3).map((rec) => (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => {
                          setTranscript(rec.transcript);
                          setActiveSourceName(rec.filename);
                          setDetectedLanguage(rec.detectedLanguage);
                          setModelSize(rec.modelSize);
                          setIncludeTimestamps(rec.includeTimestamps);
                          setProcessingSeconds(rec.processingSeconds);
                          setStatus("complete");
                          showNotice(`Loaded ${rec.filename} from archive.`);
                        }}
                        className="w-full text-left px-2.5 py-2 border border-[#00f0ff]/20 bg-[#020814]/65 hover:border-[#00f0ff]/60 transition-colors"
                      >
                        <div className="font-hud-mono text-xs text-white truncate">
                          {rec.filename}
                        </div>
                        <div className="font-hud-mono text-[10.5px] text-[#7ab6cc]">
                          {rec.wordCount} words · {rec.detectedLanguage}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="hud-panel hud-panel-chamfer p-3.5">
                <button
                  type="button"
                  onClick={handleReset}
                  className="hud-btn-cut w-full py-2.5 px-4 border border-red-500/75 bg-gradient-to-r from-red-900/65 via-red-700/70 to-red-900/65 text-white font-display text-[11px] font-bold tracking-[0.14em] uppercase flex items-center justify-center gap-2 hover:brightness-115 transition-all"
                >
                  <span className="inline-flex items-center shrink-0">
                    <RotateCcw className="w-3.5 h-3.5" />
                  </span>
                  <span>{status === "transcribing" ? "ABORT & RESET" : "RESET WORKSPACE"}</span>
                </button>
              </div>
            </aside>
            </div>

            {/* Text To Audio Section inside Command Center */}
            <TextToAudioView
              key="command-tts"
              initialTranscript={transcript}
              onNotify={showNotice}
            />
          </div>
        )}

        {activeTab === "python" && (
          <PythonKitView
            key="tab-python"
            onDownloadZip={handleDownloadPythonZip}
            downloadingZip={downloadingZip}
          />
        )}

        {activeTab === "guide" && (
          <InstallGuideView
            key="tab-guide"
            onDownloadZip={handleDownloadPythonZip}
            downloadingZip={downloadingZip}
          />
        )}

        {activeTab === "history" && (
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
              showNotice(`Loaded ${rec.filename} into Command Center.`);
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
              setHistory((prev) => prev.filter((item) => item.id !== id));
              showNotice("Entry removed from archive.");
            }}
            onClearAll={() => {
              setHistory([]);
              showNotice("Local archive cleared.");
            }}
          />
        )}
      </main>

      {/* BOTTOM HUD BAR (clean, real controls only) */}
      <footer className="hud-panel hud-panel-chamfer px-4 py-2 flex flex-wrap items-center justify-between gap-3 font-hud-mono text-xs text-[#7ab6cc]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display text-[10.5px] tracking-[0.14em] text-[#00f0ff] whitespace-nowrap">
            AUDIO // CORE
          </span>
          <span className="truncate">
            Bundle: Flask + OpenAI Whisper + python-docx
          </span>
        </div>

        <button
          type="button"
          onClick={toggleRecording}
          className={`hud-btn-cut px-4 py-1.5 border font-display text-[10.5px] font-bold tracking-[0.14em] uppercase flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            recording
              ? "border-red-400 bg-red-500/20 text-red-100"
              : "border-[#00f0ff]/60 bg-[#00f0ff]/12 text-[#8ef7ff] hover:bg-[#00f0ff]/24"
          }`}
        >
          <span className="inline-flex items-center shrink-0">
            {recording ? <Square key="ftr-stop" className="w-3 h-3" /> : <Mic key="ftr-mic" className="w-3 h-3" />}
          </span>
          <span>
            {recording ? `STOP RECORDING (${formatDuration(recordingSeconds)})` : "SPEAK TO TRANSCRIBE"}
          </span>
        </button>

        <span className="whitespace-nowrap">
          Local Setup: <span className="text-white">http://127.0.0.1:5000</span>
        </span>
      </footer>
    </div>
  );
}
