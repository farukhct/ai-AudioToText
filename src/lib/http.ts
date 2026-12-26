/**
 * Safely parse a JSON fetch response without crashing with
 * "Unexpected token '<', \"<!doctype \"... is not valid JSON".
 */
export async function readJsonResponse<T = Record<string, unknown>>(
  res: Response,
  fallbackError = "Server returned an unexpected response."
): Promise<T> {
  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  const rawText = await res.text();

  const looksLikeHtml =
    contentType.includes("text/html") ||
    /^\s*<!doctype/i.test(rawText) ||
    /^\s*<html/i.test(rawText);

  if (looksLikeHtml) {
    const statusLabel = res.status ? ` (HTTP ${res.status})` : "";
    let endpointLabel = "The API endpoint";
    if (res.url) {
      try {
        endpointLabel = new URL(res.url).pathname;
      } catch {
        endpointLabel = res.url;
      }
    }
    const isAppShell = /AUDIO\s*\/\/\s*CORE/i.test(rawText);
    if (isAppShell && res.status === 200) {
      throw new Error(
        `${endpointLabel} returned the app HTML page instead of JSON${statusLabel}. ` +
          `This URL is serving a static build without the backend API. Open the live Development App preview, or use GET PYTHON .ZIP to run the offline Whisper app locally.`
      );
    }
    throw new Error(
      `${endpointLabel} returned an HTML page instead of JSON${statusLabel}. ` +
        `Please refresh the page to reconnect the server and try again.`
    );
  }

  if (!rawText.trim()) {
    if (!res.ok) {
      throw new Error(`${fallbackError} (HTTP ${res.status})`);
    }
    return {} as T;
  }

  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new Error(
      res.ok ? "Server returned invalid JSON data." : `${fallbackError} (HTTP ${res.status})`
    );
  }
}

export function isBinaryResponse(res: Response, expectedMimePart: string): boolean {
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (!res.ok) return false;
  if (ct.includes("text/html") || ct.includes("application/json")) return false;
  return ct.includes(expectedMimePart) || ct.includes("octet-stream") || ct === "";
}
