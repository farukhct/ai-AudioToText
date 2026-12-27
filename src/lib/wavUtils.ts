interface ParsedWav {
  fmtChunk: Uint8Array;
  pcmData: Uint8Array;
}

const MAX_RIFF_DATA_BYTES = 0xffffffff - 36;

function readFourCC(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

function parseWavBytes(buffer: ArrayBuffer): ParsedWav | null {
  if (buffer.byteLength < 44) return null;
  const view = new DataView(buffer);
  if (readFourCC(view, 0) !== "RIFF" || readFourCC(view, 8) !== "WAVE") {
    return null;
  }

  let offset = 12;
  let fmtChunk: Uint8Array | null = null;
  let pcmData: Uint8Array | null = null;

  while (offset + 8 <= buffer.byteLength) {
    const chunkId = readFourCC(view, offset);
    const chunkSize = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    const dataEnd = Math.min(buffer.byteLength, dataStart + chunkSize);

    if (chunkId === "fmt ") {
      fmtChunk = new Uint8Array(buffer.slice(dataStart, dataEnd));
    } else if (chunkId === "data") {
      pcmData = new Uint8Array(buffer.slice(dataStart, dataEnd));
    }

    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  if (!fmtChunk || !pcmData) return null;
  return { fmtChunk, pcmData };
}

/**
 * Safely concatenates one or more RIFF/WAVE blobs into a single valid WAV file,
 * parsing subchunks instead of assuming a hardcoded 44-byte header offset.
 */
export async function concatWavBlobs(blobs: Blob[]): Promise<Blob> {
  if (blobs.length === 0) {
    throw new Error("No audio chunks were generated.");
  }
  if (blobs.length === 1) {
    return blobs[0];
  }

  const parsedChunks: ParsedWav[] = [];
  let totalPcmBytes = 0;

  for (const blob of blobs) {
    const buf = await blob.arrayBuffer();
    const parsed = parseWavBytes(buf);
    if (!parsed) {
      throw new Error("Received an invalid WAV audio chunk while stitching speech.");
    }
    parsedChunks.push(parsed);
    totalPcmBytes += parsed.pcmData.byteLength;
    if (totalPcmBytes > MAX_RIFF_DATA_BYTES) {
      throw new Error("Combined WAV audio exceeds the 4 GB standard RIFF/WAVE file limit.");
    }
  }

  const fmt = parsedChunks[0].fmtChunk;
  const headerSize = 12 + 8 + fmt.byteLength + (fmt.byteLength % 2) + 8;
  const outBuffer = new ArrayBuffer(headerSize + totalPcmBytes);
  const outBytes = new Uint8Array(outBuffer);
  const view = new DataView(outBuffer);

  const writeFourCC = (pos: number, str: string) => {
    for (let i = 0; i < 4; i++) view.setUint8(pos + i, str.charCodeAt(i));
  };

  writeFourCC(0, "RIFF");
  view.setUint32(4, headerSize - 8 + totalPcmBytes, true);
  writeFourCC(8, "WAVE");

  writeFourCC(12, "fmt ");
  view.setUint32(16, fmt.byteLength, true);
  outBytes.set(fmt, 20);

  const dataChunkOffset = 20 + fmt.byteLength + (fmt.byteLength % 2);
  writeFourCC(dataChunkOffset, "data");
  view.setUint32(dataChunkOffset + 4, totalPcmBytes, true);

  let writePos = dataChunkOffset + 8;
  for (const chunk of parsedChunks) {
    outBytes.set(chunk.pcmData, writePos);
    writePos += chunk.pcmData.byteLength;
  }

  return new Blob([outBuffer], { type: "audio/wav" });
}
