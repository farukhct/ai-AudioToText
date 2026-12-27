import "dotenv/config";
import express from "express";
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import multer from "multer";
import JSZip from "jszip";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";

const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const ROOT_DIR = process.cwd();
const PYTHON_BUNDLE_DIR = path.resolve(ROOT_DIR, "python_bundle");
const MARK_LVIII_PLUGINS_DIR = path.resolve(ROOT_DIR, "Mark-LVIII-main", "plugins");

// Audio transcription requires v1beta (@google/genai 3.x defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const MAX_FILE_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB
const MAX_FILE_MB = 5120;
const MAX_TEXT_CHARS = 50_000_000;
const INLINE_AUDIO_LIMIT_BYTES = 20 * 1024 * 1024; // 20 MB inline base64 threshold
const TTS_CHUNK_CHARS = 4_500;
const MAX_RIFF_DATA_BYTES = 0xffffffff - 36;
const UPLOAD_TEMP_DIR = path.join(os.tmpdir(), "audio-core-uploads");
fs.mkdirSync(UPLOAD_TEMP_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set([
  ".mp3",
  ".wav",
  ".m4a",
  ".ogg",
  ".flac",
  ".mp4",
  ".webm",
  ".aac",
  ".wma",
  ".mkv",
  ".mov",
]);

const MIME_BY_EXT: Record<string, string> = {
  ".mp3": "audio/mp3",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".flac": "audio/flac",
  ".mp4": "audio/mp4",
  ".webm": "audio/webm",
  ".aac": "audio/aac",
  ".wma": "audio/x-ms-wma",
  ".mkv": "video/x-matroska",
  ".mov": "video/quicktime",
};

const LANGUAGE_LABELS: Record<string, string> = {
  auto: "Auto-Detect",
  en: "English",
  bn: "Bengali",
  hi: "Hindi",
};

const ALLOWED_MODELS = new Set(["tiny", "base", "small"]);

const BUNDLE_FILES = [
  { relativePath: "app.py", label: "app.py", language: "python" },
  { relativePath: "setup.py", label: "setup.py", language: "python" },
  { relativePath: "templates/index.html", label: "templates/index.html", language: "html" },
  { relativePath: "requirements.txt", label: "requirements.txt", language: "text" },
  { relativePath: "README.md", label: "README.md", language: "markdown" },
  { relativePath: ".gitignore", label: ".gitignore", language: "text" },
] as const;

const MARK_PLUGIN_FILES = [
  { relativePath: "_audio_core_utils.py", label: "Mark-LVIII/plugins/_audio_core_utils.py", language: "python" },
  { relativePath: "audio_to_text.py", label: "Mark-LVIII/plugins/audio_to_text.py", language: "python" },
  { relativePath: "text_to_audio.py", label: "Mark-LVIII/plugins/text_to_audio.py", language: "python" },
  { relativePath: "audio_core_history.py", label: "Mark-LVIII/plugins/audio_core_history.py", language: "python" },
  { relativePath: "audio_core_studio.py", label: "Mark-LVIII/plugins/audio_core_studio.py", language: "python" },
] as const;

function resolveConfinedFile(baseDir: string, relativePath: string): string {
  const resolved = path.resolve(baseDir, relativePath);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error("Invalid bundle file path.");
  }
  return resolved;
}

function resolveBundleFile(relativePath: string): string {
  return resolveConfinedFile(PYTHON_BUNDLE_DIR, relativePath);
}

function resolveMarkPluginFile(relativePath: string): string {
  return resolveConfinedFile(MARK_LVIII_PLUGINS_DIR, relativePath);
}

function sanitizeFilename(input: string, fallback = "audio_transcript.wav"): string {
  const base = path.basename(input || fallback).replace(/[^a-zA-Z0-9._-]/g, "_");
  return base.slice(0, 120) || fallback;
}

function splitServerTextChunks(text: string, maxChars = TTS_CHUNK_CHARS): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < cleaned.length) {
    while (cursor < cleaned.length && /\s/.test(cleaned[cursor])) cursor++;
    if (cursor >= cleaned.length) break;

    const remaining = cleaned.slice(cursor);
    let splitAt = remaining.length;
    if (remaining.length > maxChars) {
      const minBreak = Math.floor(maxChars * 0.5);
      const para = remaining.lastIndexOf("\n\n", maxChars);
      const line = remaining.lastIndexOf("\n", maxChars);
      const space = remaining.lastIndexOf(" ", maxChars);
      if (para >= minBreak) splitAt = para + 2;
      else if (line >= minBreak) splitAt = line + 1;
      else {
        let sentenceIdx = -1;
        for (let i = maxChars; i >= minBreak; i--) {
          const ch = remaining[i - 1];
          if ((ch === "." || ch === "!" || ch === "?" || ch === "।") && (i === remaining.length || /\s/.test(remaining[i]))) {
            sentenceIdx = i;
            break;
          }
        }
        if (sentenceIdx >= minBreak) splitAt = sentenceIdx;
        else if (space >= minBreak) splitAt = space + 1;
        else splitAt = maxChars;
      }
    }

    const piece = remaining.slice(0, splitAt).trim();
    if (piece) chunks.push(piece);
    cursor += splitAt;
  }
  return chunks;
}

function concatWavBuffers(buffers: Buffer[]): Buffer {
  if (buffers.length === 1) return buffers[0];

  const parsed: Array<{ fmt: Buffer; data: Buffer }> = [];
  let totalDataSize = 0;

  for (const buf of buffers) {
    if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
      throw new Error("Received an invalid WAV audio chunk from the speech service.");
    }
    let offset = 12;
    let fmt: Buffer | null = null;
    let data: Buffer | null = null;
    while (offset + 8 <= buf.length) {
      const id = buf.toString("ascii", offset, offset + 4);
      const size = buf.readUInt32LE(offset + 4);
      const start = offset + 8;
      const end = Math.min(buf.length, start + size);
      if (id === "fmt ") fmt = buf.subarray(start, end);
      else if (id === "data") data = buf.subarray(start, end);
      offset = start + size + (size % 2);
    }
    if (!fmt || !data) {
      throw new Error("WAV audio chunk was missing required header sections.");
    }
    parsed.push({ fmt, data });
    totalDataSize += data.length;
    if (totalDataSize > MAX_RIFF_DATA_BYTES) {
      throw new Error("Combined WAV audio exceeds the 4 GB standard RIFF/WAVE file limit.");
    }
  }

  const fmt = parsed[0].fmt;
  const fmtPad = fmt.length % 2;
  const headerSize = 12 + 8 + fmt.length + fmtPad + 8;
  const out = Buffer.allocUnsafe(headerSize + totalDataSize);
  out.write("RIFF", 0, "ascii");
  out.writeUInt32LE(headerSize - 8 + totalDataSize, 4);
  out.write("WAVE", 8, "ascii");
  out.write("fmt ", 12, "ascii");
  out.writeUInt32LE(fmt.length, 16);
  fmt.copy(out, 20);
  if (fmtPad) out.writeUInt8(0, 20 + fmt.length);
  const dataHeaderOffset = 20 + fmt.length + fmtPad;
  out.write("data", dataHeaderOffset, "ascii");
  out.writeUInt32LE(totalDataSize, dataHeaderOffset + 4);

  let writePos = dataHeaderOffset + 8;
  for (const part of parsed) {
    part.data.copy(out, writePos);
    writePos += part.data.length;
  }
  return out;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdir(UPLOAD_TEMP_DIR, { recursive: true }, (err) => cb(err, UPLOAD_TEMP_DIR));
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "").toLowerCase();
      const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : ".bin";
      cb(null, `${Date.now()}-${crypto.randomUUID()}${safeExt}`);
    },
  }),
  limits: {
    fileSize: MAX_FILE_BYTES, // 5 GB max upload limit
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(
        new Error(
          `Unsupported file format (${ext || "unknown"}). Allowed: ${Array.from(ALLOWED_EXTENSIONS).join(", ")}.`
        )
      );
      return;
    }
    cb(null, true);
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "64mb" }));

  // Prevent proxies/CDNs/browsers from caching API responses or stale HTML fallbacks
  app.use("/api", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  // Health endpoint for the HUD
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ready",
      version: "v1.0.68",
      previewEngine: "Gemini Audio Transcription",
      localBundle: "Flask + OpenAI Whisper + python-docx",
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
      maxUploadMb: MAX_FILE_MB,
      maxChars: MAX_TEXT_CHARS,
      allowedExtensions: Array.from(ALLOWED_EXTENSIONS),
    });
  });

  // Read the real Python bundle & Mark-LVIII plugin files for the in-app code viewer
  app.get("/api/python-kit/files", (_req, res) => {
    try {
      const files = [
        ...BUNDLE_FILES.map((entry) => {
          const fullPath = resolveBundleFile(entry.relativePath);
          const content = fs.readFileSync(fullPath, "utf8");
          const stats = fs.statSync(fullPath);
          return {
            path: entry.relativePath,
            label: entry.label,
            language: entry.language,
            sizeBytes: stats.size,
            lines: content.split(/\r?\n/).length,
            content,
          };
        }),
        ...MARK_PLUGIN_FILES.map((entry) => {
          const fullPath = resolveMarkPluginFile(entry.relativePath);
          const content = fs.readFileSync(fullPath, "utf8");
          const stats = fs.statSync(fullPath);
          return {
            path: `mark-lviii-plugins/${entry.relativePath}`,
            label: entry.label,
            language: entry.language,
            sizeBytes: stats.size,
            lines: content.split(/\r?\n/).length,
            content,
          };
        }),
      ];
      res.json({ files });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load Python kit files.";
      res.status(500).json({ error: message });
    }
  });

  // Download the complete ready-to-install Python Flask app + Mark-LVIII plugins as a .zip
  app.get("/api/download-python-kit", async (_req, res) => {
    try {
      const zip = new JSZip();
      const folder = zip.folder("audio-core");
      if (!folder) {
        throw new Error("Could not initialize ZIP archive.");
      }

      for (const entry of BUNDLE_FILES) {
        const fullPath = resolveBundleFile(entry.relativePath);
        const content = fs.readFileSync(fullPath);
        folder.file(entry.relativePath, content);
      }

      for (const entry of MARK_PLUGIN_FILES) {
        const fullPath = resolveMarkPluginFile(entry.relativePath);
        const content = fs.readFileSync(fullPath);
        folder.file(`mark-lviii-plugins/${entry.relativePath}`, content);
      }

      // Include empty temp/.gitkeep so the folder structure matches README
      folder.file("temp/.gitkeep", "");

      const buffer = await zip.generateAsync({
        type: "nodebuffer",
        compression: "DEFLATE",
        compressionOptions: { level: 6 },
      });

      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", 'attachment; filename="audio-core-python-kit.zip"');
      res.setHeader("Content-Length", String(buffer.length));
      res.send(buffer);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to build ZIP archive.";
      res.status(500).json({ error: message });
    }
  });

  // Live audio transcription endpoint (supports up to 5 GB via disk storage + Files API)
  app.post("/api/transcribe", (req, res) => {
    upload.single("audio")(req, res, async (uploadErr) => {
      if (uploadErr) {
        const status =
          uploadErr instanceof multer.MulterError && uploadErr.code === "LIMIT_FILE_SIZE"
            ? 413
            : 400;
        const msg =
          uploadErr instanceof multer.MulterError && uploadErr.code === "LIMIT_FILE_SIZE"
            ? "Audio file exceeds the 5 GB upload limit."
            : uploadErr.message || "Invalid audio upload.";
        res.status(status).json({ error: msg });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: "No audio file uploaded." });
        return;
      }

      const cleanupLocal = () =>
        fs.promises.unlink(file.path).catch(() => {
          /* ignore cleanup failures */
        });

      if (!process.env.GEMINI_API_KEY) {
        await cleanupLocal();
        res.status(500).json({
          error:
            "GEMINI_API_KEY is not configured in Settings > Secrets. Add a key to use live browser transcription, or download the offline Python Whisper kit.",
        });
        return;
      }

      const safeName = sanitizeFilename(file.originalname);
      const ext = path.extname(safeName).toLowerCase();
      const mimeType = MIME_BY_EXT[ext] || file.mimetype || "audio/mp3";

      const rawModel = String(req.body?.model_size || "base").trim().toLowerCase();
      const modelSize = ALLOWED_MODELS.has(rawModel) ? rawModel : "base";

      const rawLang = String(req.body?.language || "auto").trim().toLowerCase();
      const languageKey = rawLang in LANGUAGE_LABELS ? rawLang : "auto";
      const includeTimestamps = ["true", "1", "yes", "on"].includes(
        String(req.body?.include_timestamps || "false").toLowerCase()
      );

      const languageHint =
        languageKey === "auto"
          ? "Detect the spoken language automatically."
          : `The spoken language is ${LANGUAGE_LABELS[languageKey]}. Keep the transcript in its native script and phrasing.`;

      const formatInstruction = includeTimestamps
        ? "Format every spoken segment on its own line beginning with a [MM:SS] timestamp (e.g. [00:00] First sentence here.). Do not add commentary or markdown headers."
        : "Format the transcript as clean, natural paragraphs with accurate punctuation. Do not include timestamps, commentary, or markdown headers.";

      const startedAt = Date.now();
      let remoteFileName: string | null = null;

      try {
        let audioInput:
          | { type: "audio"; data: string; mime_type: string }
          | { type: "audio"; uri: string; mime_type: string };

        if (file.size <= INLINE_AUDIO_LIMIT_BYTES) {
          const diskBytes = await fs.promises.readFile(file.path);
          audioInput = {
            type: "audio",
            data: diskBytes.toString("base64"),
            mime_type: mimeType,
          };
        } else {
          let uploaded = await audioAi.files.upload({
            file: file.path,
            config: {
              mimeType,
              displayName: safeName,
            },
          });
          remoteFileName = uploaded.name || null;

          const pollDeadline = Date.now() + 180_000;
          while (uploaded.state === "PROCESSING" && uploaded.name && Date.now() < pollDeadline) {
            await new Promise((r) => setTimeout(r, 2000));
            uploaded = await audioAi.files.get({ name: uploaded.name });
          }

          if (uploaded.state === "FAILED") {
            throw new Error("Upstream audio file processing failed.");
          }
          if (!uploaded.uri) {
            throw new Error("Uploaded audio file did not return a playable URI.");
          }

          audioInput = {
            type: "audio",
            uri: uploaded.uri,
            mime_type: mimeType,
          };
        }

        const interaction = await audioAi.interactions.create({
          model: "gemini-3.5-transcribe",
          input: [
            audioInput,
            {
              type: "text",
              text: `Transcribe this audio verbatim. ${languageHint} ${formatInstruction}`,
            },
          ],
          store: false,
        });

        const transcriptText = (interaction.output_text || "").trim();
        const processingSeconds = Number(((Date.now() - startedAt) / 1000).toFixed(2));
        const wordCount = transcriptText ? transcriptText.split(/\s+/).filter(Boolean).length : 0;

        res.json({
          transcript: transcriptText,
          detected_language:
            languageKey === "auto" ? "Auto-Detected" : LANGUAGE_LABELS[languageKey],
          model_size: modelSize,
          filename: safeName,
          include_timestamps: includeTimestamps,
          processing_seconds: processingSeconds,
          word_count: wordCount,
          char_count: transcriptText.length,
          engine: "Live Preview (Whisper Kit Match)",
        });
      } catch (error) {
        const status =
          typeof (error as { status?: number })?.status === "number"
            ? (error as { status: number }).status
            : 500;
        const message =
          error instanceof Error
            ? error.message
            : "Transcription failed due to an upstream service error.";
        res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
      } finally {
        await cleanupLocal();
        if (remoteFileName) {
          audioAi.files.delete({ name: remoteFileName }).catch(() => {
            /* ignore remote cleanup errors */
          });
        }
      }
    });
  });

  // Export real formatted Microsoft Word (.docx) report
  app.post("/api/export-docx", async (req, res) => {
    const transcript = String(req.body?.transcript || "").trim();
    if (!transcript) {
      res.status(400).json({ error: "Transcript is empty. Nothing to export." });
      return;
    }

    const sourceFilename = sanitizeFilename(String(req.body?.filename || "audio_transcript.wav"));
    const detectedLanguage = String(req.body?.detected_language || "Auto-Detected").slice(0, 60);
    const rawModel = String(req.body?.model_size || "base").trim().toLowerCase();
    const modelSize = ALLOWED_MODELS.has(rawModel) ? rawModel : "base";
    const includeTimestamps = Boolean(req.body?.include_timestamps);

    const nowStr = new Date().toLocaleString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    const wordCount = transcript.split(/\s+/).filter(Boolean).length;

    const borderLight = {
      style: BorderStyle.SINGLE,
      size: 4,
      color: "CBD5E1",
    };

    const metaCell = (text: string, isLabel: boolean) =>
      new TableCell({
        shading: isLabel ? { type: ShadingType.CLEAR, fill: "EFF6FF" } : undefined,
        verticalAlign: VerticalAlign.CENTER,
        margins: { top: 80, bottom: 80, left: 120, right: 120 },
        borders: {
          top: borderLight,
          bottom: borderLight,
          left: borderLight,
          right: borderLight,
        },
        children: [
          new Paragraph({
            spacing: { before: 0, after: 0 },
            children: [
              new TextRun({
                text,
                font: "Calibri",
                size: 19,
                bold: isLabel,
                color: isLabel ? "0F3D5E" : "0F172A",
              }),
            ],
          }),
        ],
      });

    const timestampRe = /^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.*)$/;
    const bodyParagraphs: Paragraph[] = [];

    if (includeTimestamps) {
      for (const rawLine of transcript.replace(/\r\n/g, "\n").split("\n")) {
        const line = rawLine.trim();
        if (!line) continue;
        const match = line.match(timestampRe);
        if (match) {
          bodyParagraphs.push(
            new Paragraph({
              spacing: { before: 40, after: 110, line: 280 },
              children: [
                new TextRun({
                  text: `[${match[1]}]  `,
                  font: "Consolas",
                  size: 20,
                  bold: true,
                  color: "0284C7",
                }),
                new TextRun({
                  text: match[2],
                  font: "Calibri",
                  size: 22,
                  color: "1E293B",
                }),
              ],
            })
          );
        } else {
          bodyParagraphs.push(
            new Paragraph({
              spacing: { before: 40, after: 110, line: 280 },
              children: [
                new TextRun({
                  text: line,
                  font: "Calibri",
                  size: 22,
                  color: "1E293B",
                }),
              ],
            })
          );
        }
      }
    } else {
      for (const block of transcript.replace(/\r\n/g, "\n").split(/\n{2,}/)) {
        const text = block
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
          .join(" ");
        if (!text) continue;
        bodyParagraphs.push(
          new Paragraph({
            spacing: { before: 0, after: 180, line: 310 },
            alignment: AlignmentType.LEFT,
            children: [
              new TextRun({
                text,
                font: "Calibri",
                size: 22,
                color: "1E293B",
              }),
            ],
          })
        );
      }
    }

    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              margin: { top: 960, bottom: 960, left: 1080, right: 1080 },
            },
          },
          footers: {
            default: new Footer({
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: `Generated by AUDIO // CORE  •  Source: ${sourceFilename}`,
                      font: "Calibri",
                      size: 17,
                      color: "64748B",
                    }),
                  ],
                }),
              ],
            }),
          },
          children: [
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    new TableCell({
                      shading: { type: ShadingType.CLEAR, fill: "040914" },
                      margins: { top: 200, bottom: 200, left: 240, right: 240 },
                      borders: {
                        top: { style: BorderStyle.NONE, size: 0, color: "040914" },
                        left: { style: BorderStyle.NONE, size: 0, color: "040914" },
                        right: { style: BorderStyle.NONE, size: 0, color: "040914" },
                        bottom: { style: BorderStyle.SINGLE, size: 24, color: "00E5FF" },
                      },
                      children: [
                        new Paragraph({
                          spacing: { before: 0, after: 60 },
                          children: [
                            new TextRun({
                              text: "AUDIO // CORE  •  WHISPER TRANSCRIPTION REPORT",
                              font: "Calibri",
                              size: 17,
                              bold: true,
                              color: "00E5FF",
                            }),
                          ],
                        }),
                        new Paragraph({
                          spacing: { before: 0, after: 0 },
                          children: [
                            new TextRun({
                              text: "Audio Transcript Report",
                              font: "Calibri",
                              size: 40,
                              bold: true,
                              color: "FFFFFF",
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            new Paragraph({ spacing: { before: 0, after: 180 }, children: [] }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    metaCell("Source File", true),
                    metaCell(sourceFilename, false),
                    metaCell("Export Date", true),
                    metaCell(nowStr, false),
                  ],
                }),
                new TableRow({
                  children: [
                    metaCell("Detected Language", true),
                    metaCell(detectedLanguage, false),
                    metaCell("Model Profile", true),
                    metaCell(modelSize.toUpperCase(), false),
                  ],
                }),
                new TableRow({
                  children: [
                    metaCell("Timestamp Mode", true),
                    metaCell(includeTimestamps ? "Included ([MM:SS])" : "Clean Paragraphs", false),
                    metaCell("Word Count", true),
                    metaCell(`${wordCount.toLocaleString()} words`, false),
                  ],
                }),
              ],
            }),
            new Paragraph({
              spacing: { before: 320, after: 140 },
              border: {
                bottom: { style: BorderStyle.SINGLE, size: 8, space: 4, color: "00B4D8" },
              },
              children: [
                new TextRun({
                  text: "TRANSCRIPT",
                  font: "Calibri",
                  size: 23,
                  bold: true,
                  color: "0369A1",
                }),
              ],
            }),
            ...bodyParagraphs,
          ],
        },
      ],
    });

    try {
      const buffer = await Packer.toBuffer(doc);
      const stem = path.basename(sourceFilename, path.extname(sourceFilename)) || "transcript";
      const downloadName = sanitizeFilename(`${stem}_transcript.docx`, "transcript.docx");

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      res.setHeader("Content-Disposition", `attachment; filename="${downloadName}"`);
      res.setHeader("Content-Length", String(buffer.length));
      res.send(buffer);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to generate Word document.";
      res.status(500).json({ error: message });
    }
  });

  // Text-to-Audio synthesis using gemini-3.8-flash-lite-tts (unary returns complete WAV)
  const ALLOWED_TTS_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);
  const ALLOWED_TTS_LANGUAGES = new Set(["en-US", "bn-BD", "hi-IN"]);

  app.post("/api/text-to-audio", async (req, res) => {
    const rawText = String(req.body?.text || "").trim();
    if (!rawText) {
      res.status(400).json({ error: "Please enter text or upload a text file to convert to audio." });
      return;
    }
    if (rawText.length > MAX_TEXT_CHARS) {
      res.status(400).json({
        error: `Text exceeds the ${MAX_TEXT_CHARS.toLocaleString()}-character limit.`,
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "GEMINI_API_KEY is not configured in Settings > Secrets.",
      });
      return;
    }

    const rawVoice = String(req.body?.voice || "Kore").trim();
    const voice = ALLOWED_TTS_VOICES.has(rawVoice) ? rawVoice : "Kore";

    const rawLang = String(req.body?.language || "en-US").trim();
    const language = ALLOWED_TTS_LANGUAGES.has(rawLang) ? rawLang : "en-US";

    const style = String(req.body?.style || "").trim().slice(0, 120);

    try {
      const chunks = splitServerTextChunks(rawText, TTS_CHUNK_CHARS);
      const wavBuffers: Buffer[] = [];

      for (const chunkText of chunks) {
        const inputBlock: {
          type: "text";
          text: string;
          annotations?: Array<{ type: "speech_metadata"; style: string }>;
        } = {
          type: "text",
          text: chunkText,
        };
        if (style) {
          inputBlock.annotations = [{ type: "speech_metadata", style }];
        }

        const interaction = await audioAi.interactions.create({
          model: "gemini-3.8-flash-lite-tts",
          input: [inputBlock],
          response_format: { type: "audio" },
          generation_config: {
            speech_config: [
              {
                language,
                voice,
              },
            ],
          },
          store: false,
        });

        const audio = interaction.output_audio;
        if (!audio?.data) {
          res.status(502).json({ error: "No audio data was returned by the speech service." });
          return;
        }
        wavBuffers.push(Buffer.from(audio.data, "base64"));
      }

      const wavBuffer = concatWavBuffers(wavBuffers);
      res.setHeader("Content-Type", "audio/wav");
      res.setHeader("Content-Disposition", 'attachment; filename="audio_core_speech.wav"');
      res.setHeader("Content-Length", String(wavBuffer.length));
      res.send(wavBuffer);
    } catch (error) {
      const status =
        typeof (error as { status?: number })?.status === "number"
          ? (error as { status: number }).status
          : 500;
      const message =
        error instanceof Error
          ? error.message
          : "Text-to-audio generation failed due to an upstream service error.";
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  // Ensure unmatched /api/* routes always return JSON instead of SPA index.html
  app.use("/api", (req, res) => {
    res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
  });

  // Ensure Express body-parser / middleware errors on /api/* return JSON
  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!req.originalUrl.startsWith("/api")) {
        next(err);
        return;
      }
      const errObj = err as { status?: number; statusCode?: number; message?: string };
      const status =
        typeof errObj?.status === "number"
          ? errObj.status
          : typeof errObj?.statusCode === "number"
          ? errObj.statusCode
          : 500;
      const message =
        errObj?.message || "An unexpected server error occurred while processing the API request.";
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  );

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`AUDIO // CORE server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
