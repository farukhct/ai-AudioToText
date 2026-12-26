import JSZip from "jszip";
import appPy from "../../python_bundle/app.py?raw";
import indexHtml from "../../python_bundle/templates/index.html?raw";
import requirementsTxt from "../../python_bundle/requirements.txt?raw";
import readmeMd from "../../python_bundle/README.md?raw";
import type { PythonKitFile } from "../types";

const encoder = new TextEncoder();

function buildEntry(
  path: string,
  label: string,
  language: string,
  content: string
): PythonKitFile {
  return {
    path,
    label,
    language,
    sizeBytes: encoder.encode(content).byteLength,
    lines: content.split(/\r?\n/).length,
    content,
  };
}

export function getBundledPythonKitFiles(): PythonKitFile[] {
  return [
    buildEntry("app.py", "app.py", "python", appPy),
    buildEntry("templates/index.html", "templates/index.html", "html", indexHtml),
    buildEntry("requirements.txt", "requirements.txt", "text", requirementsTxt),
    buildEntry("README.md", "README.md", "markdown", readmeMd),
  ];
}

export async function buildPythonKitZipBlob(): Promise<Blob> {
  const zip = new JSZip();
  const folder = zip.folder("audio-core");
  if (!folder) {
    throw new Error("Could not initialize ZIP archive.");
  }

  for (const file of getBundledPythonKitFiles()) {
    folder.file(file.path, file.content);
  }
  folder.file("temp/.gitkeep", "");

  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}
