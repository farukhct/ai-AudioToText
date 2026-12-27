interface RadialGaugeProps {
  percent: number;
  label: string;
  sublabel?: string;
  size?: number;
}

export function RadialGauge({
  percent,
  label,
  sublabel = "PIPELINE",
  size = 112,
}: RadialGaugeProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div className="relative flex flex-col items-center justify-center shrink-0">
      <svg
        viewBox="0 0 112 112"
        width={size}
        height={size}
        className="drop-shadow-[0_0_12px_rgba(0,240,255,0.35)]"
        aria-label={`${label}: ${Math.round(clamped)}%`}
      >
        {/* Outer tick ring */}
        <circle
          cx="56"
          cy="56"
          r="52"
          fill="none"
          stroke="rgba(0, 240, 255, 0.22)"
          strokeWidth="1.5"
          strokeDasharray="3 5"
        />
        {/* Track */}
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="rgba(2, 10, 24, 0.72)"
          stroke="rgba(0, 240, 255, 0.16)"
          strokeWidth="7"
        />
        {/* Active Arc */}
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          stroke={clamped >= 100 ? "#10b981" : "#00f0ff"}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 56 56)"
          className="transition-[stroke-dashoffset,stroke] duration-500 ease-out"
        />
        <text
          x="56"
          y="53"
          textAnchor="middle"
          fill="#ffffff"
          className="font-display font-bold"
          fontSize="19"
        >
          {Math.round(clamped)}%
        </text>
        <text
          x="56"
          y="69"
          textAnchor="middle"
          fill="#7cd4ec"
          className="font-hud-mono"
          fontSize="8.5"
          letterSpacing="1.2"
        >
          {label}
        </text>
      </svg>
      <span className="mt-1 text-[10px] tracking-[0.2em] text-[#6fb2c9] font-hud-mono uppercase">
        {sublabel}
      </span>
    </div>
  );
}
