import type { ReactNode } from "react";

interface GoogleSignInButtonProps {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}

export function GoogleSignInButton({
  onClick,
  disabled = false,
  label = "Sign in with Google",
}: GoogleSignInButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center justify-center gap-3 px-4 py-2.5 rounded-[4px] bg-white hover:bg-[#f8f9fa] active:bg-[#eef1f5] text-[#1f1f1f] border border-[#dadce0] shadow-sm font-sans text-[13px] font-medium tracking-[0.01em] transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="w-[18px] h-[18px] shrink-0"
        aria-hidden="true"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
        <path fill="none" d="M0 0h48v48H0z" />
      </svg>
      <span>{disabled ? "Connecting..." : label}</span>
    </button>
  );
}

interface WorkspaceConnectPanelProps {
  title: string;
  description: string;
  icon: ReactNode;
  services: string[];
  onSignIn: () => void;
  isSigningIn: boolean;
  notice?: string | null;
}

export function WorkspaceConnectPanel({
  title,
  description,
  icon,
  services,
  onSignIn,
  isSigningIn,
  notice,
}: WorkspaceConnectPanelProps) {
  return (
    <div className="border border-[var(--hud-cyan)]/35 bg-[#00070d]/90 p-5 sm:p-6 flex flex-col items-center text-center gap-4">
      <div className="w-12 h-12 rounded-full border border-[var(--hud-cyan)]/55 bg-[var(--hud-cyan)]/12 text-[var(--hud-cyan)] flex items-center justify-center shadow-[0_0_20px_color-mix(in_srgb,var(--hud-cyan)_25%,transparent)]">
        {icon}
      </div>

      <div className="space-y-1.5 max-w-md">
        <h3 className="font-display text-sm font-bold tracking-[0.14em] text-white uppercase">
          {title}
        </h3>
        <p className="font-hud-mono text-xs leading-relaxed text-[#9ad5e8]">
          {description}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 font-hud-mono text-[10px] text-[#7ceeff]">
        {services.map((svc) => (
          <span
            key={svc}
            className="px-2 py-0.5 border border-[var(--hud-cyan)]/30 bg-[var(--hud-cyan)]/10"
          >
            {svc}
          </span>
        ))}
      </div>

      <GoogleSignInButton onClick={onSignIn} disabled={isSigningIn} />

      {notice && (
        <p className="font-hud-mono text-[11px] text-amber-300 max-w-md">{notice}</p>
      )}

      <p className="font-hud-mono text-[10px] text-[#6aa7bd] max-w-md">
        Access tokens stay in memory only and are cleared when you sign out. Editing or deleting items always asks for your confirmation first.
      </p>
    </div>
  );
}
