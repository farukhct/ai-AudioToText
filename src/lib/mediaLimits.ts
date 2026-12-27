import JSZip from "jszip";

export const MAX_TEXT_CHARS = 50_000_000;
export const MAX_FILE_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB
export const MAX_FILE_MB = 5120;
export const TTS_CHUNK_CHARS = 4_500;
export const TEXTAREA_DISPLAY_CAP = 200_000;
const FILE_SLICE_BYTES = 4 * 1024 * 1024; // 4 MB streaming slice

export const ALLOWED_AUDIO_EXTS = [
  "mp3",
  "wav",
  "m4a",
  "ogg",
  "flac",
  "mp4",
  "webm",
  "aac",
  "wma",
  "mkv",
  "mov",
] as const;

export const ALLOWED_TEXT_EXTS = [
  "txt",
  "md",
  "csv",
  "srt",
  "vtt",
  "json",
  "log",
  "docx",
] as const;

export const AUDIO_ACCEPT_ATTR = ALLOWED_AUDIO_EXTS.map((ext) => `.${ext}`).join(",");
export const TEXT_ACCEPT_ATTR = ALLOWED_TEXT_EXTS.map((ext) => `.${ext}`).join(",");

export function getFileExt(filename: string): string {
  const parts = filename.split(".");
  return parts.length > 1 ? (parts.pop() || "").toLowerCase() : "";
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, exp);
  const digits = exp === 0 ? 0 : val >= 100 ? 0 : val >= 10 ? 1 : 2;
  return `${val.toFixed(digits)} ${units[exp]}`;
}

export function findSplitIndex(text: string, maxChars: number): number {
  if (text.length <= maxChars) return text.length;
  const minBreak = Math.floor(maxChars * 0.5);

  const paragraphIdx = text.lastIndexOf("\n\n", maxChars);
  if (paragraphIdx >= minBreak) return paragraphIdx + 2;

  const lineIdx = text.lastIndexOf("\n", maxChars);
  if (lineIdx >= minBreak) return lineIdx + 1;

  for (let i = maxChars; i >= minBreak; i--) {
    const ch = text[i - 1];
    if (ch === "." || ch === "!" || ch === "?" || ch === "।") {
      if (i === text.length || /\s/.test(text[i])) return i;
    }
  }

  const spaceIdx = text.lastIndexOf(" ", maxChars);
  if (spaceIdx >= minBreak) return spaceIdx + 1;

  return maxChars;
}

export function splitTextIntoChunks(text: string, maxChars = TTS_CHUNK_CHARS): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < cleaned.length) {
    while (cursor < cleaned.length && /\s/.test(cleaned[cursor])) cursor++;
    if (cursor >= cleaned.length) break;

    const remaining = cleaned.slice(cursor);
    const splitAt = findSplitIndex(remaining, maxChars);
    const piece = remaining.slice(0, splitAt).trim();
    if (piece) chunks.push(piece);
    cursor += splitAt;
  }
  return chunks;
}

export interface InspectedTextFile {
  previewText: string;
  charCount: number;
  isLargePreview: boolean;
  exceedsCharLimit: boolean;
  estimatedChunks: number;
}

/**
 * Inspects a text file (up to 5 GB) in 4 MB streaming slices so the browser
 * never tries to load or bind tens of millions of characters into React state.
 */
export async function inspectTextFile(file: File): Promise<InspectedTextFile> {
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let offset = 0;
  let charCount = 0;
  let previewText = "";
  let isLargePreview = false;
  let exceedsCharLimit = false;

  while (offset < file.size) {
    const end = Math.min(file.size, offset + FILE_SLICE_BYTES);
    const buf = await file.slice(offset, end).arrayBuffer();
    const isLast = end >= file.size;
    const text = decoder.decode(buf, { stream: !isLast });
    offset = end;

    if (previewText.length < TEXTAREA_DISPLAY_CAP) {
      const need = TEXTAREA_DISPLAY_CAP - previewText.length;
      if (text.length <= need) {
        previewText += text;
      } else {
        previewText += text.slice(0, need);
        isLargePreview = true;
      }
    } else if (text.length > 0) {
      isLargePreview = true;
    }

    charCount += text.length;
    if (charCount > MAX_TEXT_CHARS) {
      exceedsCharLimit = true;
      break;
    }
  }

  return {
    previewText,
    charCount,
    isLargePreview,
    exceedsCharLimit,
    estimatedChunks: Math.max(1, Math.ceil(Math.min(charCount, MAX_TEXT_CHARS) / TTS_CHUNK_CHARS)),
  };
}

/**
 * Streams a text file in safe TTS-sized chunks without loading the entire file
 * into memory at once.
 */
export async function* iterTextFileChunks(
  file: File,
  maxChunkChars = TTS_CHUNK_CHARS,
  maxTotalChars = MAX_TEXT_CHARS
): AsyncGenerator<{ text: string; charsProcessed: number }> {
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let offset = 0;
  let buffer = "";
  let emittedChars = 0;

  while (offset < file.size || buffer.length > 0) {
    while (buffer.length < maxChunkChars * 2 && offset < file.size) {
      const end = Math.min(file.size, offset + FILE_SLICE_BYTES);
      const buf = await file.slice(offset, end).arrayBuffer();
      const isLast = end >= file.size;
      buffer += decoder.decode(buf, { stream: !isLast });
      offset = end;
    }

    const trimmedStart = buffer.replace(/^\s+/, "");
    const leadingWs = buffer.length - trimmedStart.length;
    if (leadingWs > 0) buffer = trimmedStart;
    if (!buffer) break;

    if (emittedChars >= maxTotalChars) break;
    const allowed = Math.min(maxChunkChars, maxTotalChars - emittedChars);
    const splitAt = offset < file.size || buffer.length > allowed ? findSplitIndex(buffer, allowed) : buffer.length;
    const piece = buffer.slice(0, splitAt).trim();
    buffer = buffer.slice(splitAt);

    if (piece) {
      emittedChars += piece.length;
      yield { text: piece, charsProcessed: emittedChars };
    }
  }
}

const WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

function collectDocxParagraphText(node: Node, parts: string[]): void {
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  const local = el.localName || el.nodeName.replace(/^.*:/, "");
  if (el.namespaceURI && el.namespaceURI !== WORD_NS) return;

  if (local === "del" || local === "delText") return;
  if (local === "t") {
    parts.push(el.textContent || "");
    return;
  }
  if (local === "tab") {
    parts.push("\t");
    return;
  }
  if (local === "br" || local === "cr") {
    parts.push("\n");
    return;
  }
  if (local === "p") return; // Nested paragraphs are collected separately

  for (let i = 0; i < el.childNodes.length; i++) {
    collectDocxParagraphText(el.childNodes[i], parts);
  }
}

/**
 * Extracts readable plain text from a Microsoft Word (.docx) archive in the browser
 * using JSZip and DOMParser.
 */
export async function extractDocxText(file: File): Promise<string> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error("Could not open this .docx file. Make sure it is a valid Word (.docx) document.");
  }

  const docEntry = zip.file("word/document.xml");
  if (!docEntry) {
    throw new Error("Invalid .docx file: missing word/document.xml content.");
  }

  const xmlText = await docEntry.async("string");
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, "application/xml");
  if (xmlDoc.getElementsByTagName("parsererror").length > 0) {
    throw new Error("Could not parse the XML content inside this .docx file.");
  }

  const paragraphs = Array.from(xmlDoc.getElementsByTagNameNS(WORD_NS, "p"));
  const fallbackParagraphs =
    paragraphs.length > 0 ? paragraphs : Array.from(xmlDoc.getElementsByTagName("w:p"));

  const lines: string[] = [];
  for (const p of fallbackParagraphs) {
    const parts: string[] = [];
    for (let i = 0; i < p.childNodes.length; i++) {
      collectDocxParagraphText(p.childNodes[i], parts);
    }
    const line = parts.join("").trimEnd();
    if (line.trim()) lines.push(line);
  }

  const combined = lines.join("\n\n").trim();
  if (!combined) {
    throw new Error("This .docx file does not contain any readable text.");
  }
  return combined;
}

/**
 * Returns a UTF-8 readable File for inspectTextFile / iterTextFileChunks.
 * Plain-text formats pass through unchanged; .docx archives are extracted first.
 */
export async function normalizeTextSourceFile(file: File): Promise<File> {
  const ext = getFileExt(file.name);
  if (ext !== "docx") return file;
  const extracted = await extractDocxText(file);
  return new File([extracted], file.name, { type: "text/plain;charset=utf-8" });
}
