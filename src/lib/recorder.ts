// Grabación del video: captura el canvas con MediaRecorder y mezcla la música.

import type { Project } from "./types";
import { FORMAT_DIMENSIONS, totalDuration } from "./types";
import { preloadProjectImages, renderFrame } from "./renderer";

export interface ExportResult {
  blob: Blob;
  mimeType: string;
  extension: string;
}

export interface ExportOptions {
  fps?: number;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Elige el mejor contenedor/codec soportado por el navegador */
export function pickMimeType(): { mimeType: string; extension: string } {
  const candidates: { mimeType: string; extension: string }[] = [
    { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" },
    { mimeType: "video/mp4", extension: "mp4" },
    { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
    { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
    { mimeType: "video/webm", extension: "webm" },
  ];
  for (const c of candidates) {
    if (
      typeof MediaRecorder !== "undefined" &&
      MediaRecorder.isTypeSupported(c.mimeType)
    ) {
      return c;
    }
  }
  return { mimeType: "video/webm", extension: "webm" };
}

/**
 * Genera el video en tiempo real renderizando cada frame en un canvas y
 * grabando el stream. Si hay música, la mezcla en la pista de audio.
 */
export async function exportVideo(
  project: Project,
  options: ExportOptions = {},
): Promise<ExportResult> {
  const { fps = 30, onProgress, signal } = options;
  const dims = FORMAT_DIMENSIONS[project.format];
  const total = totalDuration(project);

  if (project.scenes.length === 0 || total <= 0) {
    throw new Error("Añade al menos una imagen para generar el video.");
  }

  await preloadProjectImages(project);

  const canvas = document.createElement("canvas");
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("No se pudo crear el contexto del canvas.");

  const stream = canvas.captureStream(fps);

  // --- Audio ---
  let audioCtx: AudioContext | null = null;
  let audioEl: HTMLAudioElement | null = null;
  if (project.music) {
    try {
      audioCtx = new AudioContext();
      audioEl = new Audio(project.music.src);
      audioEl.crossOrigin = "anonymous";
      audioEl.loop = true;
      const source = audioCtx.createMediaElementSource(audioEl);
      const gain = audioCtx.createGain();
      gain.gain.value = project.music.volume;
      const dest = audioCtx.createMediaStreamDestination();
      source.connect(gain).connect(dest);
      dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
      await audioCtx.resume();
    } catch (err) {
      console.warn("No se pudo inicializar el audio:", err);
    }
  }

  const { mimeType, extension } = pickMimeType();
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 8_000_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const cleanup = () => {
    stream.getTracks().forEach((t) => t.stop());
    if (audioEl) {
      audioEl.pause();
      audioEl.src = "";
    }
    if (audioCtx) audioCtx.close().catch(() => {});
  };

  return new Promise<ExportResult>((resolve, reject) => {
    let rafId = 0;
    let startTs = 0;

    const stopAll = () => {
      cancelAnimationFrame(rafId);
      if (recorder.state !== "inactive") recorder.stop();
    };

    if (signal) {
      signal.addEventListener("abort", () => {
        stopAll();
        cleanup();
        reject(new DOMException("Exportación cancelada", "AbortError"));
      });
    }

    recorder.onstop = () => {
      cleanup();
      const blob = new Blob(chunks, { type: mimeType });
      resolve({ blob, mimeType, extension });
    };
    recorder.onerror = (e) => {
      cleanup();
      reject((e as unknown as { error?: Error }).error ?? new Error("Error en MediaRecorder"));
    };

    const tick = (ts: number) => {
      if (!startTs) startTs = ts;
      const elapsed = (ts - startTs) / 1000;
      const time = Math.min(elapsed, total);

      renderFrame(ctx, project, time, dims.width, dims.height);
      onProgress?.(Math.min(1, elapsed / total));

      if (elapsed >= total) {
        // un frame extra para asegurar el último cuadro
        renderFrame(ctx, project, total, dims.width, dims.height);
        setTimeout(stopAll, 120);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    if (audioEl) audioEl.play().catch(() => {});
    recorder.start();
    rafId = requestAnimationFrame(tick);
  });
}

/** Dispara la descarga de un blob */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
