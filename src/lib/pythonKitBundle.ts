import JSZip from "jszip";
import appPy from "../../python_bundle/app.py?raw";
import setupPy from "../../python_bundle/setup.py?raw";
import indexHtml from "../../python_bundle/templates/index.html?raw";
import requirementsTxt from "../../python_bundle/requirements.txt?raw";
import readmeMd from "../../python_bundle/README.md?raw";
import gitignoreTxt from "../../python_bundle/.gitignore?raw";
import audioCoreUtilsPy from "../../Mark-LVIII-main/plugins/_audio_core_utils.py?raw";
import audioToTextPy from "../../Mark-LVIII-main/plugins/audio_to_text.py?raw";
import textToAudioPy from "../../Mark-LVIII-main/plugins/text_to_audio.py?raw";
import audioCoreHistoryPy from "../../Mark-LVIII-main/plugins/audio_core_history.py?raw";
import audioCoreStudioPy from "../../Mark-LVIII-main/plugins/audio_core_studio.py?raw";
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
    buildEntry("setup.py", "setup.py", "python", setupPy),
    buildEntry("templates/index.html", "templates/index.html", "html", indexHtml),
    buildEntry("requirements.txt", "requirements.txt", "text", requirementsTxt),
    buildEntry("README.md", "README.md", "markdown", readmeMd),
    buildEntry(".gitignore", ".gitignore", "text", gitignoreTxt),
    buildEntry("mark-lviii-plugins/_audio_core_utils.py", "Mark-LVIII/plugins/_audio_core_utils.py", "python", audioCoreUtilsPy),
    buildEntry("mark-lviii-plugins/audio_to_text.py", "Mark-LVIII/plugins/audio_to_text.py", "python", audioToTextPy),
    buildEntry("mark-lviii-plugins/text_to_audio.py", "Mark-LVIII/plugins/text_to_audio.py", "python", textToAudioPy),
    buildEntry("mark-lviii-plugins/audio_core_history.py", "Mark-LVIII/plugins/audio_core_history.py", "python", audioCoreHistoryPy),
    buildEntry("mark-lviii-plugins/audio_core_studio.py", "Mark-LVIII/plugins/audio_core_studio.py", "python", audioCoreStudioPy),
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
