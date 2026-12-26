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
    throw new Error(
      `The server returned an HTML page instead of JSON${statusLabel}. ` +
        `Make sure the full-stack server is running (npm run dev / node server.ts), ` +
        `or try a smaller audio file.`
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
