import { useEffect, useRef } from "react";

interface WaveformBarProps {
  active: boolean;
  recording: boolean;
  hasFile: boolean;
  stream: MediaStream | null;
  heightClass?: string;
  className?: string;
}

export function WaveformBar({
  active,
  recording,
  hasFile,
  stream,
  heightClass = "h-[52px]",
  className = "",
}: WaveformBarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let freqData: Uint8Array<ArrayBuffer> | null = null;

    if (recording && stream) {
      try {
        audioCtx = new AudioContext();
        const source = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      } catch {
        analyser = null;
      }
    }

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Center baseline
      const mid = h / 2;
      ctx.strokeStyle = "rgba(0, 240, 255, 0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, mid);
      ctx.lineTo(w, mid);
      ctx.stroke();

      const bars = 88;
      const step = w / bars;
      phase += active ? 0.16 : recording ? 0.1 : 0.032;

      if (analyser && freqData) {
        analyser.getByteFrequencyData(freqData);
      }

      for (let i = 0; i < bars; i++) {
        const norm = i / bars;
        const envelope = Math.sin(norm * Math.PI);
        let barHeight = 2;

        if (analyser && freqData) {
          const binIndex = Math.min(freqData.length - 1, Math.floor(norm * freqData.length * 0.85));
          const energy = freqData[binIndex] / 255;
          barHeight = Math.max(3, energy * (h - 6));
        } else {
          const wave = Math.abs(Math.sin(phase + i * 0.29) * Math.cos(phase * 0.55 + i * 0.14));
          const scale = active ? 22 : hasFile ? 10 : 5;
          barHeight = Math.max(2, envelope * wave * scale * 1.9);
        }

        const x = i * step + 1.5;
        const barW = Math.max(2, step - 3);
        const grad = ctx.createLinearGradient(0, mid - barHeight / 2, 0, mid + barHeight / 2);
        if (recording) {
          grad.addColorStop(0, "rgba(252, 165, 165, 0.95)");
          grad.addColorStop(0.5, "rgba(239, 68, 68, 0.95)");
          grad.addColorStop(1, "rgba(252, 165, 165, 0.95)");
        } else if (active) {
          grad.addColorStop(0, "#ffffff");
          grad.addColorStop(0.5, "#00f0ff");
          grad.addColorStop(1, "#00a8cc");
        } else {
          grad.addColorStop(0, "rgba(0, 240, 255, 0.65)");
          grad.addColorStop(0.5, "rgba(0, 240, 255, 0.9)");
          grad.addColorStop(1, "rgba(0, 140, 200, 0.5)");
        }
        ctx.fillStyle = grad;
        ctx.fillRect(x, mid - barHeight / 2, barW, barHeight);
      }

      rafId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(rafId);
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    };
  }, [active, recording, hasFile, stream]);

  return (
    <canvas
      ref={canvasRef}
      width={780}
      height={52}
      className={`w-full block bg-[#020814]/85 border border-[#00f0ff]/25 ${heightClass} ${className}`}
      aria-label="Audio waveform visualizer"
    />
  );
}
