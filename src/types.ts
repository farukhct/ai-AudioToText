export type TabId = "command" | "tts" | "python" | "guide" | "history";

export type HudStatus = "ready" | "recording" | "transcribing" | "complete" | "error";

export type ModelSize = "tiny" | "base" | "small";

export type LanguageCode = "auto" | "en" | "bn" | "hi";

export interface PythonKitFile {
  path: string;
  label: string;
  language: string;
  sizeBytes: number;
  lines: number;
  content: string;
}

export interface TranscriptRecord {
  id: string;
  filename: string;
  transcript: string;
  detectedLanguage: string;
  modelSize: ModelSize;
  includeTimestamps: boolean;
  wordCount: number;
  processingSeconds: number;
  createdAt: string;
}

export interface ServerHealth {
  status: string;
  previewEngine: string;
  localBundle: string;
  hasApiKey: boolean;
  maxUploadMb: number;
  allowedExtensions: string[];
}
