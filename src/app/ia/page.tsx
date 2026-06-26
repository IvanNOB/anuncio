"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AI_MODELS, getModel } from "@/lib/aiModels";
import { fileToCompressedDataUri } from "@/lib/image";

type Phase = "idle" | "preparing" | "starting" | "processing" | "succeeded" | "failed";

const STATUS_LABEL: Record<string, string> = {
  preparing: "Preparando imagen…",
  starting: "Enviando a la IA…",
  processing: "Generando el video (puede tardar 1–5 min)…",
  succeeded: "¡Listo!",
  failed: "Error",
};

export default function IaPage() {
  const [modelId, setModelId] = useState(AI_MODELS[0].id);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [negativePrompt, setNegativePrompt] = useState("");
  const [duration, setDuration] = useState(5);
  const [phase, setPhase] = useState<Phase>("idle");
  const [logs, setLogs] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const model = getModel(modelId)!;
  const busy = phase === "preparing" || phase === "starting" || phase === "processing";

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      if (preview) URL.revokeObjectURL(preview);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ajustar duración por defecto según el modelo
  useEffect(() => {
    setDuration(model.durations[0]);
  }, [model]);

  const pickFile = useCallback(
    (f: File | null) => {
      if (!f || !f.type.startsWith("image/")) return;
      if (preview) URL.revokeObjectURL(preview);
      setFile(f);
      setPreview(URL.createObjectURL(f));
      setVideoUrl(null);
      setPhase("idle");
      setError(null);
    },
    [preview],
  );

  const poll = useCallback((id: string) => {
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/generate/${id}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error al consultar estado.");
        setLogs(data.logs ?? null);
        if (data.status === "succeeded") {
          if (pollRef.current) clearInterval(pollRef.current);
          setVideoUrl(data.output);
          setPhase("succeeded");
        } else if (data.status === "failed" || data.status === "canceled") {
          if (pollRef.current) clearInterval(pollRef.current);
          setError(data.error || "La generación falló. Prueba con otra imagen o prompt.");
          setPhase("failed");
        } else {
          setPhase("processing");
        }
      } catch (e) {
        if (pollRef.current) clearInterval(pollRef.current);
        setError(e instanceof Error ? e.message : "Error de red.");
        setPhase("failed");
      }
    }, 2500);
  }, []);

  const generate = useCallback(async () => {
    if (!file) {
      setError("Sube una imagen primero.");
      return;
    }
    setError(null);
    setVideoUrl(null);
    setLogs(null);
    setPhase("preparing");
    try {
      const image = await fileToCompressedDataUri(file, 1024, 0.9);
      setPhase("starting");
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelId, prompt, image, duration, negativePrompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo iniciar la generación.");
      setPhase("processing");
      poll(data.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error inesperado.");
      setPhase("failed");
    }
  }, [file, modelId, prompt, duration, negativePrompt, poll]);

  const download = useCallback(async () => {
    if (!videoUrl) return;
    setDownloading(true);
    try {
      const res = await fetch(videoUrl);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ia-video-${Date.now()}.mp4`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      window.open(videoUrl, "_blank");
    } finally {
      setDownloading(false);
    }
  }, [videoUrl]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-zinc-950 to-zinc-900 text-zinc-100">
      <header className="border-b border-white/10 bg-black/30 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-fuchsia-500 to-indigo-500">
              <svg className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2 9.5 9.5 2 12l7.5 2.5L12 22l2.5-7.5L22 12l-7.5-2.5z" />
              </svg>
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight">Animar con IA</h1>
              <p className="text-[11px] leading-tight text-zinc-400">Imagen → video con movimiento real</p>
            </div>
          </div>
          <Link
            href="/"
            className="rounded-lg border border-white/15 px-3 py-1.5 text-sm text-zinc-300 transition hover:border-white/30 hover:text-white"
          >
            ← Montaje
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-2">
        {/* CONTROLES */}
        <section className="flex flex-col gap-4">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              pickFile(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl border border-dashed border-white/25 bg-black/20 transition hover:border-fuchsia-400"
          >
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="imagen base" className="h-full w-full object-contain" />
            ) : (
              <span className="flex flex-col items-center gap-2 text-sm text-zinc-400">
                <svg className="h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <circle cx="9" cy="9" r="2" />
                  <path d="m21 15-3.7-3.7a2 2 0 0 0-2.8 0L7 19" />
                </svg>
                Sube la imagen a animar
              </span>
            )}
          </button>

          <label className="flex flex-col gap-1.5 text-xs text-zinc-400">
            Prompt de movimiento (describe la acción / cámara)
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              placeholder="Ej: la cámara hace un lento acercamiento mientras el humo del café se eleva suavemente"
              className="resize-none rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-fuchsia-400"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs text-zinc-400">
            Modelo
            <select
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-fuchsia-400"
            >
              {AI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} · {m.approxCost}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-zinc-500">{model.description}</span>
          </label>

          {model.supportsDuration && (
            <label className="flex flex-col gap-1.5 text-xs text-zinc-400">
              Duración
              <div className="flex gap-2">
                {model.durations.map((d) => (
                  <button
                    key={d}
                    onClick={() => setDuration(d)}
                    className={`flex-1 rounded-md border px-3 py-2 text-sm transition ${
                      duration === d
                        ? "border-fuchsia-400 bg-fuchsia-500/15 text-white"
                        : "border-white/10 bg-black/20 text-zinc-400 hover:border-white/25"
                    }`}
                  >
                    {d}s
                  </button>
                ))}
              </div>
            </label>
          )}

          {modelId === "kling-2.1" && (
            <label className="flex flex-col gap-1.5 text-xs text-zinc-400">
              Prompt negativo (opcional)
              <input
                value={negativePrompt}
                onChange={(e) => setNegativePrompt(e.target.value)}
                placeholder="Ej: distorsión, parpadeo, baja calidad"
                className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-fuchsia-400"
              />
            </label>
          )}

          <button
            onClick={generate}
            disabled={busy || !file}
            className="flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-fuchsia-500 to-indigo-500 px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? (
              <>
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
                  <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                </svg>
                {STATUS_LABEL[phase] ?? "Procesando…"}
              </>
            ) : (
              <>
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2 9.5 9.5 2 12l7.5 2.5L12 22l2.5-7.5L22 12l-7.5-2.5z" />
                </svg>
                Generar video con IA
              </>
            )}
          </button>

          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200/90">
            Requiere un token de Replicate en <code className="font-mono">.env.local</code>. Cada
            generación tiene un costo (ver estimado junto a cada modelo) y puede tardar varios minutos.
          </p>
        </section>

        {/* RESULTADO */}
        <section className="flex flex-col gap-3">
          <div className="flex aspect-video items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black">
            {videoUrl ? (
              // eslint-disable-next-line jsx-a11y/media-has-caption
              <video src={videoUrl} controls autoPlay loop className="h-full w-full object-contain" />
            ) : busy ? (
              <div className="flex flex-col items-center gap-3 text-center text-zinc-400">
                <svg className="h-10 w-10 animate-spin text-fuchsia-400" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.2" />
                  <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                </svg>
                <p className="text-sm">{STATUS_LABEL[phase] ?? "Procesando…"}</p>
              </div>
            ) : (
              <p className="px-6 text-center text-sm text-zinc-500">
                El video generado aparecerá aquí.
              </p>
            )}
          </div>

          {videoUrl && (
            <button
              onClick={download}
              disabled={downloading}
              className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:border-white/30 disabled:opacity-50"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {downloading ? "Descargando…" : "Descargar video"}
            </button>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
              {error}
            </div>
          )}

          {logs && busy && (
            <pre className="max-h-32 overflow-y-auto rounded-lg border border-white/10 bg-black/40 p-3 text-[10px] leading-relaxed text-zinc-500">
              {logs}
            </pre>
          )}
        </section>
      </main>
    </div>
  );
}
