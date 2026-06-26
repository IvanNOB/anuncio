"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import PreviewPlayer from "@/components/PreviewPlayer";
import {
  ANIMATION_LABELS,
  defaultBrand,
  FONT_OPTIONS,
  FORMAT_DIMENSIONS,
  totalDuration,
  type Animation,
  type AspectFormat,
  type Project,
  type Scene,
  type TextPosition,
} from "@/lib/types";
import { downloadBlob, exportVideo } from "@/lib/recorder";

const ANIMATIONS = Object.keys(ANIMATION_LABELS) as Animation[];
const TEXT_POSITIONS: { value: TextPosition; label: string }[] = [
  { value: "top", label: "Arriba" },
  { value: "center", label: "Centro" },
  { value: "bottom", label: "Abajo" },
];
const FORMATS = Object.keys(FORMAT_DIMENSIONS) as AspectFormat[];

let idCounter = 0;
const uid = () => `s${Date.now()}_${idCounter++}`;

function emptyProject(): Project {
  return {
    format: "9:16",
    scenes: [],
    music: null,
    transitionDuration: 0.6,
    brand: defaultBrand(),
    watermark: "",
  };
}

type Tab = "escenas" | "audio" | "estilo";

export default function Home() {
  const [project, setProject] = useState<Project>(emptyProject);
  const [tab, setTab] = useState<Tab>("escenas");
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const musicInputRef = useRef<HTMLInputElement>(null);

  const total = totalDuration(project);

  const update = useCallback((patch: Partial<Project>) => {
    setProject((p) => ({ ...p, ...patch }));
  }, []);

  const updateScene = useCallback((id: string, patch: Partial<Scene>) => {
    setProject((p) => ({
      ...p,
      scenes: p.scenes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  }, []);

  const addImages = useCallback((files: FileList | null) => {
    if (!files || files.length === 0) return;
    const newScenes: Scene[] = Array.from(files)
      .filter((f) => f.type.startsWith("image/"))
      .map((f) => ({
        id: uid(),
        src: URL.createObjectURL(f),
        fileName: f.name,
        duration: 3,
        animation: "zoom-in" as Animation,
        title: "",
        subtitle: "",
        textPosition: "bottom" as TextPosition,
      }));
    if (newScenes.length) {
      setProject((p) => ({ ...p, scenes: [...p.scenes, ...newScenes] }));
    }
  }, []);

  const removeScene = useCallback((id: string) => {
    setProject((p) => {
      const target = p.scenes.find((s) => s.id === id);
      if (target) URL.revokeObjectURL(target.src);
      return { ...p, scenes: p.scenes.filter((s) => s.id !== id) };
    });
  }, []);

  const moveScene = useCallback((id: string, dir: -1 | 1) => {
    setProject((p) => {
      const idx = p.scenes.findIndex((s) => s.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= p.scenes.length) return p;
      const scenes = [...p.scenes];
      [scenes[idx], scenes[target]] = [scenes[target], scenes[idx]];
      return { ...p, scenes };
    });
  }, []);

  const setMusic = useCallback((file: File | null) => {
    setProject((p) => {
      if (p.music) URL.revokeObjectURL(p.music.src);
      if (!file) return { ...p, music: null };
      return {
        ...p,
        music: { src: URL.createObjectURL(file), fileName: file.name, volume: 0.8 },
      };
    });
  }, []);

  const handleExport = useCallback(async () => {
    setError(null);
    if (project.scenes.length === 0) {
      setError("Añade al menos una imagen antes de exportar.");
      return;
    }
    setExporting(true);
    setProgress(0);
    try {
      const result = await exportVideo(project, {
        fps: 30,
        onProgress: (r) => setProgress(r),
      });
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
      downloadBlob(result.blob, `anuncio-${stamp}.${result.extension}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al generar el video.");
    } finally {
      setExporting(false);
      setProgress(0);
    }
  }, [project]);

  const dims = FORMAT_DIMENSIONS[project.format];

  const exportEta = useMemo(() => Math.ceil(total), [total]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-zinc-950 to-zinc-900 text-zinc-100">
      {/* header */}
      <header className="border-b border-white/10 bg-black/30 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-fuchsia-500">
              <svg className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="currentColor">
                <path d="m10 8 6 4-6 4V8z" />
                <rect x="2" y="3" width="20" height="18" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight">AdCreator</h1>
              <p className="text-[11px] leading-tight text-zinc-400">Videos publicitarios de imagen a video</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/ia"
              className="flex items-center gap-1.5 rounded-lg border border-fuchsia-400/40 bg-fuchsia-500/10 px-3 py-2 text-sm font-medium text-fuchsia-200 transition hover:bg-fuchsia-500/20"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2 9.5 9.5 2 12l7.5 2.5L12 22l2.5-7.5L22 12l-7.5-2.5z" />
              </svg>
              <span className="hidden sm:inline">Animar con IA</span>
            </Link>
            <button
              onClick={handleExport}
              disabled={exporting || project.scenes.length === 0}
              className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-4 py-2 text-sm font-semibold text-white shadow-lg transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {exporting ? (
                <>
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
                    <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                  Generando {Math.round(progress * 100)}%
                </>
              ) : (
                <>
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 3v12m0 0 4-4m-4 4-4-4" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M5 21h14" strokeLinecap="round" />
                  </svg>
                  Generar video
                </>
              )}
            </button>
          </div>
        </div>
        {exporting && (
          <div className="h-1 w-full bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-indigo-400 to-fuchsia-400 transition-all"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        )}
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_minmax(360px,420px)]">
        {/* PREVIEW */}
        <section className="flex flex-col gap-4">
          <PreviewPlayer project={project} />

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
              {error}
            </div>
          )}
          {exporting && (
            <p className="text-center text-xs text-zinc-400">
              La grabación ocurre en tiempo real (~{exportEta}s). Mantén esta pestaña visible.
            </p>
          )}

          {/* formato */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-zinc-400">Formato</p>
            <div className="grid grid-cols-3 gap-2">
              {FORMATS.map((f) => {
                const active = project.format === f;
                return (
                  <button
                    key={f}
                    onClick={() => update({ format: f })}
                    className={`flex flex-col items-center gap-1.5 rounded-lg border px-2 py-3 text-xs transition ${
                      active
                        ? "border-indigo-400 bg-indigo-500/15 text-white"
                        : "border-white/10 bg-black/20 text-zinc-400 hover:border-white/25"
                    }`}
                  >
                    <span
                      className={`block rounded-sm ${active ? "bg-indigo-400" : "bg-zinc-500"}`}
                      style={
                        f === "9:16"
                          ? { width: 14, height: 24 }
                          : f === "1:1"
                            ? { width: 20, height: 20 }
                            : { width: 26, height: 15 }
                      }
                    />
                    <span className="font-semibold">{f}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-center text-[11px] text-zinc-500">
              {FORMAT_DIMENSIONS[project.format].label} · {dims.width}×{dims.height}
            </p>
          </div>
        </section>

        {/* EDITOR PANEL */}
        <section className="flex flex-col rounded-xl border border-white/10 bg-white/5">
          {/* tabs */}
          <div className="flex border-b border-white/10">
            {([
              { id: "escenas", label: "Escenas" },
              { id: "audio", label: "Música" },
              { id: "estilo", label: "Estilo" },
            ] as { id: Tab; label: string }[]).map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex-1 px-3 py-3 text-sm font-medium transition ${
                  tab === t.id
                    ? "border-b-2 border-indigo-400 text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {t.label}
                {t.id === "escenas" && project.scenes.length > 0 && (
                  <span className="ml-1.5 rounded-full bg-indigo-500/30 px-1.5 py-0.5 text-[10px]">
                    {project.scenes.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="max-h-[calc(100vh-220px)] overflow-y-auto p-4">
            {tab === "escenas" && (
              <div className="flex flex-col gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    addImages(e.target.files);
                    e.target.value = "";
                  }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-white/25 bg-black/20 px-4 py-3 text-sm font-medium text-zinc-300 transition hover:border-indigo-400 hover:text-white"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                  </svg>
                  Añadir imágenes
                </button>

                {project.scenes.length === 0 && (
                  <p className="py-6 text-center text-sm text-zinc-500">
                    Sube tus fotos de producto, las ordenas y añades texto a cada una.
                  </p>
                )}

                {project.scenes.map((scene, i) => (
                  <div key={scene.id} className="rounded-lg border border-white/10 bg-black/20 p-3">
                    <div className="flex gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={scene.src}
                        alt={scene.fileName}
                        className="h-16 w-16 shrink-0 rounded-md object-cover"
                      />
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-medium text-zinc-300">
                            #{i + 1} · {scene.fileName}
                          </span>
                          <div className="flex shrink-0 gap-1">
                            <IconBtn onClick={() => moveScene(scene.id, -1)} disabled={i === 0} label="Subir">
                              <path d="m18 15-6-6-6 6" />
                            </IconBtn>
                            <IconBtn
                              onClick={() => moveScene(scene.id, 1)}
                              disabled={i === project.scenes.length - 1}
                              label="Bajar"
                            >
                              <path d="m6 9 6 6 6-6" />
                            </IconBtn>
                            <IconBtn onClick={() => removeScene(scene.id)} label="Eliminar" danger>
                              <path d="M18 6 6 18M6 6l12 12" />
                            </IconBtn>
                          </div>
                        </div>
                        <input
                          value={scene.title}
                          onChange={(e) => updateScene(scene.id, { title: e.target.value })}
                          placeholder="Título (ej. Nueva colección)"
                          className="w-full rounded-md border border-white/10 bg-black/40 px-2.5 py-1.5 text-sm outline-none focus:border-indigo-400"
                        />
                        <input
                          value={scene.subtitle}
                          onChange={(e) => updateScene(scene.id, { subtitle: e.target.value })}
                          placeholder="Subtítulo / descripción"
                          className="w-full rounded-md border border-white/10 bg-black/40 px-2.5 py-1.5 text-sm outline-none focus:border-indigo-400"
                        />
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-[11px] text-zinc-400">
                        Movimiento
                        <select
                          value={scene.animation}
                          onChange={(e) => updateScene(scene.id, { animation: e.target.value as Animation })}
                          className="rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-zinc-200 outline-none focus:border-indigo-400"
                        >
                          {ANIMATIONS.map((a) => (
                            <option key={a} value={a}>
                              {ANIMATION_LABELS[a]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 text-[11px] text-zinc-400">
                        Posición texto
                        <select
                          value={scene.textPosition}
                          onChange={(e) =>
                            updateScene(scene.id, { textPosition: e.target.value as TextPosition })
                          }
                          className="rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-zinc-200 outline-none focus:border-indigo-400"
                        >
                          {TEXT_POSITIONS.map((p) => (
                            <option key={p.value} value={p.value}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="mt-2 flex items-center gap-2 text-[11px] text-zinc-400">
                      <span className="w-16">Duración</span>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        step={0.5}
                        value={scene.duration}
                        onChange={(e) => updateScene(scene.id, { duration: parseFloat(e.target.value) })}
                        className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-indigo-500"
                      />
                      <span className="w-9 text-right tabular-nums text-zinc-300">{scene.duration}s</span>
                    </label>
                  </div>
                ))}

                {project.scenes.length > 0 && (
                  <p className="text-center text-xs text-zinc-500">Duración total: {total.toFixed(1)}s</p>
                )}
              </div>
            )}

            {tab === "audio" && (
              <div className="flex flex-col gap-4">
                <input
                  ref={musicInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    setMusic(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                />
                {!project.music ? (
                  <button
                    onClick={() => musicInputRef.current?.click()}
                    className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-white/25 bg-black/20 px-4 py-6 text-sm font-medium text-zinc-300 transition hover:border-indigo-400 hover:text-white"
                  >
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M9 18V5l12-2v13" />
                      <circle cx="6" cy="18" r="3" />
                      <circle cx="18" cy="16" r="3" />
                    </svg>
                    Añadir música de fondo
                  </button>
                ) : (
                  <div className="rounded-lg border border-white/10 bg-black/20 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm text-zinc-200">🎵 {project.music.fileName}</span>
                      <button
                        onClick={() => setMusic(null)}
                        className="rounded-md px-2 py-1 text-xs text-red-300 hover:bg-red-500/10"
                      >
                        Quitar
                      </button>
                    </div>
                    <label className="mt-3 flex items-center gap-2 text-[11px] text-zinc-400">
                      <span className="w-16">Volumen</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={project.music.volume}
                        onChange={(e) =>
                          update({ music: { ...project.music!, volume: parseFloat(e.target.value) } })
                        }
                        className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-indigo-500"
                      />
                      <span className="w-9 text-right tabular-nums text-zinc-300">
                        {Math.round(project.music.volume * 100)}%
                      </span>
                    </label>
                    <audio src={project.music.src} controls className="mt-3 w-full" />
                  </div>
                )}
                <p className="text-xs text-zinc-500">
                  La música se recorta automáticamente a la duración del video. Usa pistas libres de derechos.
                </p>
              </div>
            )}

            {tab === "estilo" && (
              <div className="flex flex-col gap-4">
                <label className="flex flex-col gap-1.5 text-xs text-zinc-400">
                  Texto de marca / logo (esquina)
                  <input
                    value={project.watermark}
                    onChange={(e) => update({ watermark: e.target.value })}
                    placeholder="@tumarca"
                    className="rounded-md border border-white/10 bg-black/40 px-2.5 py-2 text-sm text-zinc-100 outline-none focus:border-indigo-400"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs text-zinc-400">
                  Tipografía
                  <select
                    value={project.brand.fontFamily}
                    onChange={(e) => update({ brand: { ...project.brand, fontFamily: e.target.value } })}
                    className="rounded-md border border-white/10 bg-black/40 px-2.5 py-2 text-sm text-zinc-100 outline-none focus:border-indigo-400"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5 text-xs text-zinc-400">
                    Color del texto
                    <input
                      type="color"
                      value={project.brand.textColor}
                      onChange={(e) => update({ brand: { ...project.brand, textColor: e.target.value } })}
                      className="h-9 w-full cursor-pointer rounded-md border border-white/10 bg-black/40"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs text-zinc-400">
                    Color de acento
                    <input
                      type="color"
                      value={project.brand.accent}
                      onChange={(e) => update({ brand: { ...project.brand, accent: e.target.value } })}
                      className="h-9 w-full cursor-pointer rounded-md border border-white/10 bg-black/40"
                    />
                  </label>
                </div>

                <label className="flex items-center gap-2.5 text-xs text-zinc-400">
                  <span className="w-28">Transición</span>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.1}
                    value={project.transitionDuration}
                    onChange={(e) => update({ transitionDuration: parseFloat(e.target.value) })}
                    className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-indigo-500"
                  />
                  <span className="w-10 text-right tabular-nums text-zinc-300">
                    {project.transitionDuration.toFixed(1)}s
                  </span>
                </label>

                <label className="flex items-center justify-between rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm">
                  <span className="text-zinc-300">Barra de progreso animada</span>
                  <input
                    type="checkbox"
                    checked={project.brand.showProgressBar}
                    onChange={(e) => update({ brand: { ...project.brand, showProgressBar: e.target.checked } })}
                    className="h-4 w-4 accent-indigo-500"
                  />
                </label>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  disabled,
  label,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  label: string;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`flex h-6 w-6 items-center justify-center rounded transition disabled:opacity-25 ${
        danger ? "text-red-300 hover:bg-red-500/15" : "text-zinc-400 hover:bg-white/10 hover:text-white"
      }`}
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </button>
  );
}
