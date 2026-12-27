import { useEffect, useState } from "react";
import { Download, FileText, RotateCcw, Volume2 } from "lucide-react";
import {
  apiFetch,
  isBinaryResponse,
  readJsonResponse,
  SessionAuthError,
} from "../lib/http";

export interface TtsTelemetry {
  voice: string;
  language: string;
  sizeBytes: number | null;
  duration: number | null;
  generating: boolean;
  hasAudio: boolean;
  charCount: number;
  wordCount: number;
}

interface TextToAudioViewProps {
  initialTranscript?: string;
  onNotify: (msg: string) => void;
  onTelemetryChange?: (telemetry: TtsTelemetry) => void;
  onAuthError?: () => void;
}

const VOICES = [
  { id: "Kore", label: "Kore (Female)" },
  { id: "Zephyr", label: "Zephyr (Bright)" },
  { id: "Puck", label: "Puck (Male)" },
  { id: "Charon", label: "Charon (Deep)" },
  { id: "Fenrir", label: "Fenrir (Bold)" },
] as const;

const LANGUAGES = [
  { code: "en-US", label: "English (US)" },
  { code: "bn-BD", label: "Bengali (BD)" },
  { code: "hi-IN", label: "Hindi (IN)" },
] as const;

const STYLES = [
  { value: "", label: "Neutral" },
  { value: "Clear, professional narrator", label: "Narrator" },
  { value: "Warm, friendly conversational tone", label: "Friendly" },
  { value: "Calm, measured, and slow pace", label: "Calm" },
  { value: "Energetic and upbeat presenter", label: "Upbeat" },
] as const;

const MAX_CHARS = 5000;

export function TextToAudioView({
  initialTranscript = "",
  onNotify,
  onTelemetryChange,
  onAuthError,
}: TextToAudioViewProps) {
  const [text, setText] = useState("");
  const [voice, setVoice] = useState<string>("Kore");
  const [language, setLanguage] = useState<string>("en-US");
  const [style, setStyle] = useState<string>("");
  const [generating, setGenerating] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioSizeBytes, setAudioSizeBytes] = useState<number | null>(null);
  const [audioDuration, setAudioDuration] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const charCount = text.length;
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    onTelemetryChange?.({
      voice,
      language,
      sizeBytes: audioSizeBytes,
      duration: audioDuration,
      generating,
      hasAudio: Boolean(audioUrl),
      charCount,
      wordCount,
    });
  }, [
    voice,
    language,
    audioSizeBytes,
    audioDuration,
    generating,
    audioUrl,
    charCount,
    wordCount,
    onTelemetryChange,
  ]);

  const handleLoadTranscript = () => {
    const trimmed = initialTranscript.trim();
    if (!trimmed) {
      onNotify("No transcript available yet in Command Center.");
      return;
    }
    const clipped = trimmed.slice(0, MAX_CHARS);
    setText(clipped);
    setErrorMsg(null);
    onNotify(
      trimmed.length > MAX_CHARS
        ? "Loaded first 5,000 characters from current transcript."
        : "Loaded current transcript into Text to Audio."
    );
  };

  const handleGenerate = async () => {
    const cleanText = text.trim();
    if (!cleanText || generating) return;

    setErrorMsg(null);
    setGenerating(true);

    try {
      const res = await apiFetch("/api/text-to-audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: cleanText, voice, language, style }),
      });

      if (!res.ok || !isBinaryResponse(res, "audio")) {
        const data = await readJsonResponse<{ error?: string }>(
          res,
          "Could not generate audio."
        );
        throw new Error(data.error || "Could not generate audio.");
      }

      const blob = await res.blob();
      const nextUrl = URL.createObjectURL(blob);

      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(nextUrl);
      setAudioSizeBytes(blob.size);
      setAudioDuration(null);

      const probe = new Audio(nextUrl);
      probe.addEventListener("loadedmetadata", () => {
        if (Number.isFinite(probe.duration)) {
          setAudioDuration(probe.duration);
        }
      });

      onNotify("Audio generated. Press play or download WAV.");
    } catch (err) {
      if (err instanceof SessionAuthError) {
        onAuthError?.();
      }
      setErrorMsg(err instanceof Error ? err.message : "Text-to-audio generation failed.");
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadWav = () => {
    if (!audioUrl) return;
    const a = document.createElement("a");
    a.href = audioUrl;
    a.download = `audio_core_${voice.toLowerCase()}_${language}.wav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    onNotify("WAV audio file downloaded.");
  };

  const handleClear = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setAudioSizeBytes(null);
    setAudioDuration(null);
    setText("");
    setErrorMsg(null);
    onNotify("Text to Audio cleared.");
  };

  return (
    <section className="hud-panel hud-panel-chamfer-sm p-3 flex flex-col gap-2 min-w-0 min-h-0 flex-1 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#00f0ff]/25 pb-1.5 shrink-0">
        <h2 className="font-display text-[10.5px] font-bold tracking-[0.15em] text-[#00f0ff] uppercase flex items-center gap-1.5 whitespace-nowrap">
          <span className="inline-flex items-center shrink-0">
            <Volume2 className="w-3.5 h-3.5" />
          </span>
          <span>Text to Audio</span>
        </h2>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleLoadTranscript}
            disabled={!initialTranscript.trim()}
            className="px-2 py-0.5 border border-[#00f0ff]/35 bg-[#020814]/80 hover:border-[#00f0ff] hover:text-white font-hud-mono text-[10px] text-[#9be4f8] flex items-center gap-1 disabled:opacity-40 whitespace-nowrap transition-colors"
            title="Copy current transcript into text box"
          >
            <span className="inline-flex items-center shrink-0">
              <FileText className="w-2.5 h-2.5" />
            </span>
            <span>Use Transcript</span>
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="px-1.5 py-0.5 border border-[#00f0ff]/25 bg-[#020814]/80 hover:border-red-400/70 hover:text-red-200 font-hud-mono text-[10px] text-[#7ab6cc] inline-flex items-center justify-center transition-colors"
            aria-label="Clear text to audio"
            title="Clear"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Script Input */}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, MAX_CHARS))}
        maxLength={MAX_CHARS}
        placeholder="Type or paste text to synthesize into WAV speech..."
        className="flex-1 min-h-[72px] w-full bg-[#020814]/90 border border-[#00f0ff]/30 px-2.5 py-2 font-hud-mono text-xs leading-relaxed text-[#e6f9ff] placeholder:text-[#4e8599] focus:outline-none focus:border-[#00f0ff] focus:shadow-[0_0_12px_rgba(0,240,255,0.2)] resize-none"
        spellCheck
      />

      {/* Compact Selects Row */}
      <div className="grid grid-cols-3 gap-1.5 shrink-0">
        <div>
          <label
            htmlFor="ttsVoice"
            className="block font-hud-mono text-[9.5px] uppercase tracking-[0.1em] text-[#7ab6cc] mb-0.5"
          >
            Voice
          </label>
          <select
            id="ttsVoice"
            value={voice}
            onChange={(e) => setVoice(e.target.value)}
            className="w-full bg-[#020814]/90 border border-[#00f0ff]/35 px-1.5 py-1 font-hud-mono text-[11px] text-white focus:outline-none focus:border-[#00f0ff]"
          >
            {VOICES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="ttsLanguage"
            className="block font-hud-mono text-[9.5px] uppercase tracking-[0.1em] text-[#7ab6cc] mb-0.5"
          >
            Locale
          </label>
          <select
            id="ttsLanguage"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-full bg-[#020814]/90 border border-[#00f0ff]/35 px-1.5 py-1 font-hud-mono text-[11px] text-white focus:outline-none focus:border-[#00f0ff]"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="ttsStyle"
            className="block font-hud-mono text-[9.5px] uppercase tracking-[0.1em] text-[#7ab6cc] mb-0.5"
          >
            Style
          </label>
          <select
            id="ttsStyle"
            value={style}
            onChange={(e) => setStyle(e.target.value)}
            className="w-full bg-[#020814]/90 border border-[#00f0ff]/35 px-1.5 py-1 font-hud-mono text-[11px] text-white focus:outline-none focus:border-[#00f0ff]"
          >
            {STYLES.map((s) => (
              <option key={s.label} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Generate + WAV Download Row */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleGenerate}
          disabled={!text.trim() || generating}
          className="hud-btn-cut flex-1 py-2 px-3 bg-gradient-to-r from-[#008ea8] via-[#00f0ff] to-[#008ea8] text-[#021020] font-display text-[10.5px] font-extrabold tracking-[0.13em] uppercase flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(0,240,255,0.38)] hover:brightness-110 transition-all disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
        >
          <span className="inline-flex items-center justify-center shrink-0">
            {generating ? (
              <span
                key="tts-spin"
                className="w-3.5 h-3.5 rounded-full border-2 border-[#021020]/30 border-t-[#021020] animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Volume2 key="tts-icon" className="w-3.5 h-3.5" />
            )}
          </span>
          <span>{generating ? "SYNTHESIZING..." : "GENERATE AUDIO"}</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadWav}
          disabled={!audioUrl}
          className="hud-btn-cut px-3 py-2 border border-[#00f0ff]/45 bg-[#00f0ff]/12 text-[#8ef7ff] font-display text-[10.5px] font-bold tracking-[0.11em] uppercase flex items-center gap-1 hover:bg-[#00f0ff]/22 transition-colors disabled:opacity-40 whitespace-nowrap"
          title="Download generated WAV audio"
        >
          <span className="inline-flex items-center shrink-0">
            <Download className="w-3.5 h-3.5" />
          </span>
          <span>.WAV</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="border border-red-400/70 bg-red-950/45 px-2.5 py-1.5 font-hud-mono text-[10.5px] text-red-200 shrink-0"
        >
          {errorMsg}
        </div>
      )}

      {/* Compact Output Audio Player */}
      <div className="border border-[#00f0ff]/20 bg-[#020814]/80 px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0 min-h-[38px]">
        {audioUrl ? (
          <audio
            key={audioUrl}
            src={audioUrl}
            controls
            className="w-full h-7 accent-[#00f0ff]"
            aria-label="Generated speech player"
          />
        ) : (
          <span className="font-hud-mono text-[10.5px] text-[#6faec4] truncate">
            <span>{charCount.toLocaleString()}</span>
            <span>{` / ${MAX_CHARS.toLocaleString()} chars · WAV playback appears here`}</span>
          </span>
        )}
      </div>
    </section>
  );
}
