import { getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

export const SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/tasks",
] as const;

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

// Keep access token strictly in memory (never in localStorage/sessionStorage).
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function initGoogleAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export function getGoogleAuthErrorInfo(err: unknown): {
  cancelled: boolean;
  message: string;
} {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code || "")
      : "";

  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return {
      cancelled: true,
      message: "Sign-in popup was closed before completing. Click Sign in with Google to try again.",
    };
  }
  if (code === "auth/popup-blocked") {
    return {
      cancelled: false,
      message: "Your browser blocked the sign-in popup. Please allow pop-ups for this site and try again.",
    };
  }
  if (code === "auth/unauthorized-domain") {
    return {
      cancelled: false,
      message: "This domain is not authorized for Google Sign-In yet. Open the published app or add the domain in Firebase Auth settings.",
    };
  }
  if (code === "auth/network-request-failed") {
    return {
      cancelled: false,
      message: "Network error while contacting Google Sign-In. Check your connection and try again.",
    };
  }
  return {
    cancelled: false,
    message:
      err instanceof Error && err.message
        ? err.message
        : "Sign-in failed. Please allow pop-ups and try again.",
  };
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string } | null> {
  if (isSigningIn) {
    return null;
  }
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Could not retrieve Google access token. Please try signing in again.");
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearGoogleAccessToken(): void {
  cachedAccessToken = null;
}

export async function googleSignOut(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}
