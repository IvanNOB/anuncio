"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Project } from "@/lib/types";
import { FORMAT_DIMENSIONS, totalDuration } from "@/lib/types";
import { preloadProjectImages, renderFrame } from "@/lib/renderer";

interface Props {
  project: Project;
}

function fmt(t: number): string {
  const s = Math.max(0, t);
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

export default function PreviewPlayer({ project }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number>(0);
  const playStartRef = useRef<number>(0);
  const baseTimeRef = useRef<number>(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [ready, setReady] = useState(false);

  const dims = FORMAT_DIMENSIONS[project.format];
  const total = totalDuration(project);

  // precargar imágenes cuando cambian las escenas
  useEffect(() => {
    let active = true;
    setReady(false);
    preloadProjectImages(project)
      .then(() => {
        if (active) setReady(true);
      })
      .catch(() => active && setReady(true));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.scenes.map((s) => s.src).join("|")]);

  const draw = useCallback(
    (t: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      renderFrame(ctx, project, t, dims.width, dims.height);
    },
    [project, dims.width, dims.height],
  );

  // redibujar frame estático cuando cambia el proyecto y no se reproduce
  useEffect(() => {
    if (!playing) draw(Math.min(time, total));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, ready, draw]);

  const stopLoop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    if (audioRef.current) audioRef.current.pause();
  }, []);

  const tick = useCallback(
    (ts: number) => {
      if (!playStartRef.current) playStartRef.current = ts;
      const elapsed = (ts - playStartRef.current) / 1000 + baseTimeRef.current;
      if (elapsed >= total) {
        draw(total);
        setTime(0);
        setPlaying(false);
        baseTimeRef.current = 0;
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
        }
        return;
      }
      draw(elapsed);
      setTime(elapsed);
      rafRef.current = requestAnimationFrame(tick);
    },
    [draw, total],
  );

  const play = useCallback(() => {
    if (total <= 0) return;
    baseTimeRef.current = time >= total ? 0 : time;
    playStartRef.current = 0;
    setPlaying(true);
    if (audioRef.current && project.music) {
      audioRef.current.currentTime = baseTimeRef.current % (audioRef.current.duration || total);
      audioRef.current.volume = project.music.volume;
      audioRef.current.play().catch(() => {});
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [tick, time, total, project.music]);

  const pause = useCallback(() => {
    setPlaying(false);
    stopLoop();
  }, [stopLoop]);

  const seek = useCallback(
    (t: number) => {
      const clamped = Math.min(Math.max(0, t), total);
      baseTimeRef.current = clamped;
      playStartRef.current = 0;
      setTime(clamped);
      draw(clamped);
      if (audioRef.current) {
        audioRef.current.currentTime = clamped % (audioRef.current.duration || total || 1);
      }
    },
    [draw, total],
  );

  useEffect(() => () => stopLoop(), [stopLoop]);

  const isPortrait = dims.height > dims.width;

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        className="relative overflow-hidden rounded-xl border border-white/10 bg-black shadow-2xl"
        style={{
          aspectRatio: `${dims.width} / ${dims.height}`,
          maxHeight: isPortrait ? "62vh" : "48vh",
          width: isPortrait ? "auto" : "100%",
          height: isPortrait ? "62vh" : "auto",
          maxWidth: "100%",
        }}
      >
        <canvas
          ref={canvasRef}
          width={dims.width}
          height={dims.height}
          className="h-full w-full object-contain"
        />
        {project.scenes.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-zinc-500">
            <svg className="h-12 w-12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="9" cy="9" r="2" />
              <path d="m21 15-3.7-3.7a2 2 0 0 0-2.8 0L7 19" />
            </svg>
            <p className="text-sm">Sube imágenes para empezar</p>
          </div>
        )}
      </div>

      {project.music && (
        <audio ref={audioRef} src={project.music.src} preload="auto" loop className="hidden" />
      )}

      {/* controles */}
      <div className="flex w-full max-w-md items-center gap-3">
        <button
          onClick={playing ? pause : play}
          disabled={total <= 0}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-500 text-white transition hover:bg-indigo-400 disabled:opacity-40"
          aria-label={playing ? "Pausar" : "Reproducir"}
        >
          {playing ? (
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : (
            <svg className="h-5 w-5 translate-x-0.5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>
        <span className="w-12 text-right text-xs tabular-nums text-zinc-400">{fmt(time)}</span>
        <input
          type="range"
          min={0}
          max={Math.max(0.1, total)}
          step={0.05}
          value={Math.min(time, total)}
          onChange={(e) => seek(parseFloat(e.target.value))}
          className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-indigo-500"
        />
        <span className="w-12 text-xs tabular-nums text-zinc-400">{fmt(total)}</span>
      </div>
      {!ready && project.scenes.length > 0 && (
        <p className="text-xs text-zinc-500">Cargando imágenes…</p>
      )}
    </div>
  );
}
