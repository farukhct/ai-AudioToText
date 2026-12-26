import { useEffect, useState } from "react";
import { Download, FileText, RotateCcw, Volume2 } from "lucide-react";
import { isBinaryResponse, readJsonResponse } from "../lib/http";
import { RadialGauge } from "./RadialGauge";
import { WaveformBar } from "./WaveformBar";

interface TextToAudioViewProps {
  initialTranscript?: string;
  onNotify: (msg: string) => void;
}

const VOICES = [
  { id: "Kore", label: "Kore (Clear Female)" },
  { id: "Zephyr", label: "Zephyr (Bright Female)" },
  { id: "Puck", label: "Puck (Expressive Male)" },
  { id: "Charon", label: "Charon (Deep Male)" },
  { id: "Fenrir", label: "Fenrir (Bold Male)" },
] as const;

const LANGUAGES = [
  { code: "en-US", label: "English (US)" },
  { code: "bn-BD", label: "Bengali (BD)" },
  { code: "hi-IN", label: "Hindi (IN)" },
] as const;

const STYLES = [
  { value: "", label: "Neutral (Default)" },
  { value: "Clear, professional narrator", label: "Professional Narrator" },
  { value: "Warm, friendly conversational tone", label: "Warm & Friendly" },
  { value: "Calm, measured, and slow pace", label: "Calm & Slow" },
  { value: "Energetic and upbeat presenter", label: "Energetic" },
] as const;

const MAX_CHARS = 5000;

export function TextToAudioView({ initialTranscript = "", onNotify }: TextToAudioViewProps) {
  const [text, setText] = useState("");
  const [voice, setVoice] = useState<string>("Kore");
  const [language, setLanguage] = useState<string>("en-US");
  const [style, setStyle] = useState<string>("");
  const [generating, setGenerating] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioSizeBytes, setAudioSizeBytes] = useState<number | null>(null);
  const [audioDuration, setAudioDuration] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const charCount = text.length;
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const estimatedSeconds = wordCount > 0 ? Math.max(1, Math.round((wordCount / 150) * 60)) : 0;

  const progressPercent = generating ? 68 : audioUrl ? 100 : text.trim() ? 35 : 0;
  const gaugeLabel = generating ? "SYNTH" : audioUrl ? "READY" : text.trim() ? "LOADED" : "STANDBY";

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
      const res = await fetch("/api/text-to-audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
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
    onNotify("Text to Audio workspace cleared.");
  };

  const formatSize = (bytes: number | null) => {
    if (bytes === null) return "—";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const formatDur = (sec: number | null) => {
    if (sec === null || !Number.isFinite(sec) || sec <= 0) return "—";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-3 items-stretch">
      {/* Left Diagnostics Column */}
      <aside className="flex flex-col gap-3">
        <div className="hud-panel hud-panel-chamfer p-4">
          <div className="flex items-center justify-between border-b border-[#00f0ff]/25 pb-2 mb-3">
            <h2 className="font-display text-[11px] font-bold tracking-[0.16em] text-[#00f0ff] uppercase">
              Speech Core
            </h2>
            <span className="font-hud-mono text-[10px] text-[#7ab6cc]">WAV</span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="space-y-2 flex-1 min-w-0 font-hud-mono text-[11.5px]">
              <div className="flex justify-between gap-2">
                <span className="text-[#7ab6cc]">Voice</span>
                <span className="text-white truncate">{voice}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#7ab6cc]">Locale</span>
                <span className="text-[#8ef7ff]">{language}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#7ab6cc]">Format</span>
                <span className="text-white">WAV 24kHz</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#7ab6cc]">File Size</span>
                <span className="text-white">{formatSize(audioSizeBytes)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#7ab6cc]">Duration</span>
                <span className="text-emerald-300">{formatDur(audioDuration)}</span>
              </div>
            </div>
            <RadialGauge percent={progressPercent} label={gaugeLabel} sublabel="OUTPUT" />
          </div>
        </div>

        <div className="hud-panel hud-panel-chamfer p-4 flex-1 flex flex-col gap-2.5">
          <div className="border-b border-[#00f0ff]/25 pb-2 font-display text-[11px] font-bold tracking-[0.16em] text-[#00f0ff] uppercase">
            Script Telemetry
          </div>

          <div className="space-y-2 font-hud-mono text-xs">
            <div className="flex justify-between gap-2 border-b border-[#00f0ff]/10 pb-1.5">
              <span className="text-[#7ab6cc]">Characters</span>
              <span className="text-white">
                <span>{charCount.toLocaleString()}</span>
                <span>{` / ${MAX_CHARS.toLocaleString()}`}</span>
              </span>
            </div>
            <div className="flex justify-between gap-2 border-b border-[#00f0ff]/10 pb-1.5">
              <span className="text-[#7ab6cc]">Words</span>
              <span className="text-white">{wordCount.toLocaleString()}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#7ab6cc]">Est. Length</span>
              <span className="text-[#8ef7ff]">
                {estimatedSeconds > 0 ? `~${estimatedSeconds}s` : "—"}
              </span>
            </div>
          </div>

          <div className="mt-auto pt-3 space-y-2">
            <button
              type="button"
              onClick={handleLoadTranscript}
              disabled={!initialTranscript.trim()}
              className="w-full px-3 py-2.5 border border-[#00f0ff]/35 bg-[#020814]/75 hover:border-[#00f0ff] hover:bg-[#00f0ff]/10 transition-colors flex items-center gap-2 font-display text-[11px] font-bold tracking-[0.12em] text-white uppercase disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span className="inline-flex items-center shrink-0">
                <FileText className="w-4 h-4 text-[#00f0ff]" />
              </span>
              <span>USE TRANSCRIPT</span>
            </button>

            <button
              type="button"
              onClick={handleClear}
              className="hud-btn-cut w-full py-2 px-3 border border-red-500/65 bg-red-950/35 text-red-100 font-display text-[11px] font-bold tracking-[0.12em] uppercase flex items-center justify-center gap-2 hover:bg-red-900/45 transition-colors"
            >
              <span className="inline-flex items-center shrink-0">
                <RotateCcw className="w-3.5 h-3.5" />
              </span>
              <span>CLEAR</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Text-to-Audio Stage */}
      <section className="hud-panel hud-panel-chamfer p-5 flex flex-col gap-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#00f0ff]/25 pb-2.5">
          <div>
            <h2 className="font-display text-sm font-bold tracking-[0.16em] text-white hud-text-glow flex items-center gap-2">
              <span className="inline-flex items-center shrink-0">
                <Volume2 className="w-4 h-4 text-[#00f0ff]" />
              </span>
              <span>TEXT TO AUDIO SYNTHESIZER</span>
            </h2>
            <p className="font-hud-mono text-xs text-[#7ab6cc] mt-0.5">
              Convert written text or transcripts into downloadable WAV speech
            </p>
          </div>
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, MAX_CHARS))}
          maxLength={MAX_CHARS}
          placeholder="Type or paste the text you want to convert into speech..."
          className="flex-1 min-h-[210px] w-full bg-[#020814]/90 border border-[#00f0ff]/35 p-4 font-hud-mono text-[13.5px] leading-relaxed text-[#e6f9ff] placeholder:text-[#4e8599] focus:outline-none focus:border-[#00f0ff] focus:shadow-[0_0_16px_rgba(0,240,255,0.22)] resize-y"
          spellCheck
        />

        {/* Options Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label
              htmlFor="ttsVoice"
              className="block font-hud-mono text-[10.5px] uppercase tracking-[0.14em] text-[#7ab6cc] mb-1"
            >
              Voice
            </label>
            <select
              id="ttsVoice"
              value={voice}
              onChange={(e) => setVoice(e.target.value)}
              className="w-full bg-[#020814]/90 border border-[#00f0ff]/40 px-3 py-2 font-hud-mono text-sm text-white focus:outline-none focus:border-[#00f0ff]"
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
              className="block font-hud-mono text-[10.5px] uppercase tracking-[0.14em] text-[#7ab6cc] mb-1"
            >
              Language
            </label>
            <select
              id="ttsLanguage"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full bg-[#020814]/90 border border-[#00f0ff]/40 px-3 py-2 font-hud-mono text-sm text-white focus:outline-none focus:border-[#00f0ff]"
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
              className="block font-hud-mono text-[10.5px] uppercase tracking-[0.14em] text-[#7ab6cc] mb-1"
            >
              Delivery Style
            </label>
            <select
              id="ttsStyle"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="w-full bg-[#020814]/90 border border-[#00f0ff]/40 px-3 py-2 font-hud-mono text-sm text-white focus:outline-none focus:border-[#00f0ff]"
            >
              {STYLES.map((s) => (
                <option key={s.label} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Generate Action */}
        <button
          type="button"
          onClick={handleGenerate}
          disabled={!text.trim() || generating}
          className="hud-btn-cut w-full py-3.5 px-5 bg-gradient-to-r from-[#008ea8] via-[#00f0ff] to-[#008ea8] text-[#021020] font-display text-xs sm:text-sm font-extrabold tracking-[0.16em] uppercase flex items-center justify-center gap-2.5 shadow-[0_0_24px_rgba(0,240,255,0.45)] hover:brightness-110 transition-all disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <span className="inline-flex items-center justify-center shrink-0">
            {generating ? (
              <span
                key="tts-spin"
                className="w-4 h-4 rounded-full border-2 border-[#021020]/30 border-t-[#021020] animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Volume2 key="tts-icon" className="w-4 h-4" />
            )}
          </span>
          <span>{generating ? "GENERATING AUDIO..." : "GENERATE AUDIO"}</span>
        </button>

        {errorMsg && (
          <div
            role="alert"
            className="border border-red-400/70 bg-red-950/45 px-3.5 py-2.5 font-hud-mono text-xs text-red-200"
          >
            {errorMsg}
          </div>
        )}

        {/* Waveform & Output Player */}
        <div className="border border-[#00f0ff]/25 bg-[#020814]/80 p-3.5 space-y-3">
          <WaveformBar active={generating} recording={false} hasFile={Boolean(audioUrl)} stream={null} />

          <div className="flex flex-wrap items-center justify-between gap-3">
            {audioUrl ? (
              <audio
                key={audioUrl}
                src={audioUrl}
                controls
                className="flex-1 min-w-[220px] h-9 accent-[#00f0ff]"
                aria-label="Generated speech player"
              />
            ) : (
              <span className="font-hud-mono text-xs text-[#6faec4]">
                Generated WAV playback will appear here.
              </span>
            )}

            <button
              type="button"
              onClick={handleDownloadWav}
              disabled={!audioUrl}
              className="hud-btn-cut px-4 py-2 bg-gradient-to-r from-[#0097b2] via-[#00f0ff] to-[#0097b2] text-[#031224] font-display text-[11px] font-extrabold tracking-[0.13em] uppercase flex items-center gap-1.5 shadow-[0_0_18px_rgba(0,240,255,0.4)] hover:brightness-110 transition-all disabled:opacity-40 whitespace-nowrap"
            >
              <span className="inline-flex items-center shrink-0">
                <Download className="w-3.5 h-3.5" />
              </span>
              <span>DOWNLOAD .WAV</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
