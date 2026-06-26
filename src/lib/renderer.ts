// Motor de renderizado del video sobre un canvas.
// Dibuja escenas con efecto Ken Burns, transiciones crossfade y overlays de texto.

import type { Animation, Project, Scene, TextPosition } from "./types";

export interface LoadedImage {
  el: HTMLImageElement;
  width: number;
  height: number;
}

const imageCache = new Map<string, LoadedImage>();

export async function loadImage(src: string): Promise<LoadedImage> {
  const cached = imageCache.get(src);
  if (cached) return cached;

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const loaded: LoadedImage = {
        el: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
      };
      imageCache.set(src, loaded);
      resolve(loaded);
    };
    img.onerror = () => reject(new Error(`No se pudo cargar la imagen: ${src}`));
    img.src = src;
  });
}

export async function preloadProjectImages(project: Project): Promise<void> {
  await Promise.all(project.scenes.map((s) => loadImage(s.src)));
}

/** easing suave para entradas/salidas */
function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

interface SceneTiming {
  scene: Scene;
  index: number;
  start: number;
  end: number;
}

export function buildTimeline(project: Project): SceneTiming[] {
  const timings: SceneTiming[] = [];
  let cursor = 0;
  project.scenes.forEach((scene, index) => {
    timings.push({ scene, index, start: cursor, end: cursor + scene.duration });
    cursor += scene.duration;
  });
  return timings;
}

/**
 * Dibuja una imagen aplicando "cover fit" + transformación Ken Burns.
 * progress: 0..1 dentro de la escena.
 */
function drawKenBurns(
  ctx: CanvasRenderingContext2D,
  img: LoadedImage,
  animation: Animation,
  progress: number,
  W: number,
  H: number,
  alpha: number,
) {
  // cover fit: la imagen cubre todo el lienzo
  const scaleCover = Math.max(W / img.width, H / img.height);

  // factor de zoom adicional segun la animacion
  const ZOOM = 0.18; // 18% de movimiento
  let extraScale = 1;
  let dx = 0;
  let dy = 0;
  const p = easeInOut(progress);

  switch (animation) {
    case "zoom-in":
      extraScale = 1 + ZOOM * p;
      break;
    case "zoom-out":
      extraScale = 1 + ZOOM * (1 - p);
      break;
    case "pan-left":
      extraScale = 1 + ZOOM;
      dx = (p - 0.5) * (W * ZOOM);
      break;
    case "pan-right":
      extraScale = 1 + ZOOM;
      dx = -(p - 0.5) * (W * ZOOM);
      break;
    case "pan-up":
      extraScale = 1 + ZOOM;
      dy = (p - 0.5) * (H * ZOOM);
      break;
    case "none":
    default:
      extraScale = 1.02;
      break;
  }

  const scale = scaleCover * extraScale;
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const x = (W - drawW) / 2 + dx;
  const y = (H - drawH) / 2 + dy;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img.el, x, y, drawW, drawH);
  ctx.restore();
}

/** Gradiente sutil para que el texto sea legible sobre cualquier imagen */
function drawScrim(
  ctx: CanvasRenderingContext2D,
  position: TextPosition,
  W: number,
  H: number,
  alpha: number,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  let grad: CanvasGradient;
  if (position === "top") {
    grad = ctx.createLinearGradient(0, 0, 0, H * 0.45);
    grad.addColorStop(0, "rgba(0,0,0,0.55)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H * 0.45);
  } else if (position === "center") {
    grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(0.5, "rgba(0,0,0,0.45)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  } else {
    grad = ctx.createLinearGradient(0, H * 0.55, 0, H);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, "rgba(0,0,0,0.65)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, H * 0.55, W, H * 0.45);
  }
  ctx.restore();
}

/** Divide un texto en líneas que caben dentro de maxWidth */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawText(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  project: Project,
  W: number,
  H: number,
  alpha: number,
) {
  if (!scene.title && !scene.subtitle) return;

  const { brand } = project;
  const margin = W * 0.08;
  const maxWidth = W - margin * 2;
  const scaleRef = Math.min(W, H);

  const titleSize = Math.round(scaleRef * 0.075);
  const subSize = Math.round(scaleRef * 0.04);
  const lineGap = titleSize * 0.18;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // medir el bloque
  ctx.font = `700 ${titleSize}px ${brand.fontFamily}`;
  const titleLines = scene.title ? wrapText(ctx, scene.title, maxWidth) : [];
  ctx.font = `400 ${subSize}px ${brand.fontFamily}`;
  const subLines = scene.subtitle ? wrapText(ctx, scene.subtitle, maxWidth) : [];

  const titleBlock =
    titleLines.length * titleSize + Math.max(0, titleLines.length - 1) * lineGap;
  const subBlock =
    subLines.length * subSize + Math.max(0, subLines.length - 1) * (subSize * 0.2);
  const gapBetween = titleLines.length && subLines.length ? subSize * 0.8 : 0;
  const totalH = titleBlock + subBlock + gapBetween;

  let startY: number;
  if (scene.textPosition === "top") {
    startY = H * 0.12 + titleSize;
  } else if (scene.textPosition === "center") {
    startY = H / 2 - totalH / 2 + titleSize;
  } else {
    startY = H * 0.88 - totalH + titleSize;
  }

  const cx = W / 2;
  let y = startY;

  // título
  ctx.font = `700 ${titleSize}px ${brand.fontFamily}`;
  ctx.fillStyle = brand.textColor;
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = scaleRef * 0.012;
  ctx.shadowOffsetY = scaleRef * 0.004;
  for (const line of titleLines) {
    ctx.fillText(line, cx, y);
    y += titleSize + lineGap;
  }

  // subtítulo
  if (subLines.length) {
    y += gapBetween - lineGap;
    ctx.font = `400 ${subSize}px ${brand.fontFamily}`;
    ctx.fillStyle = brand.textColor;
    ctx.globalAlpha = alpha * 0.9;
    for (const line of subLines) {
      ctx.fillText(line, cx, y);
      y += subSize + subSize * 0.2;
    }
  }

  ctx.restore();
}

function drawWatermark(
  ctx: CanvasRenderingContext2D,
  text: string,
  project: Project,
  W: number,
  H: number,
) {
  if (!text) return;
  const scaleRef = Math.min(W, H);
  const size = Math.round(scaleRef * 0.032);
  const pad = W * 0.05;
  ctx.save();
  ctx.font = `600 ${size}px ${project.brand.fontFamily}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = scaleRef * 0.01;
  ctx.fillText(text, W - pad, H - pad);
  ctx.restore();
}

function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  project: Project,
  globalProgress: number,
  W: number,
  H: number,
) {
  if (!project.brand.showProgressBar) return;
  const barH = Math.max(4, Math.round(H * 0.006));
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.fillRect(0, H - barH, W, barH);
  ctx.fillStyle = project.brand.accent;
  ctx.fillRect(0, H - barH, W * globalProgress, barH);
  ctx.restore();
}

/**
 * Renderiza un fotograma completo en el instante `time` (segundos).
 * Debe llamarse en cada frame de la animación / grabación.
 */
export function renderFrame(
  ctx: CanvasRenderingContext2D,
  project: Project,
  time: number,
  W: number,
  H: number,
) {
  const timeline = buildTimeline(project);
  const total = timeline.length ? timeline[timeline.length - 1].end : 0;

  // fondo
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, W, H);

  if (!timeline.length || total === 0) return;

  const t = Math.min(Math.max(time, 0), total);
  const trans = Math.min(project.transitionDuration, 1.5);

  // escena activa
  const active =
    timeline.find((tm) => t >= tm.start && t < tm.end) ??
    timeline[timeline.length - 1];

  const localTime = t - active.start;
  const progress = active.scene.duration
    ? localTime / active.scene.duration
    : 1;

  const activeImg = imageCache.get(active.scene.src);

  // --- transición de ENTRADA (crossfade con la escena anterior) ---
  const prev = timeline[active.index - 1];
  let activeAlpha = 1;
  if (prev && localTime < trans && trans > 0) {
    const f = localTime / trans; // 0..1
    activeAlpha = f;
    const prevImg = imageCache.get(prev.scene.src);
    if (prevImg) {
      // la escena anterior sigue su movimiento, desvaneciéndose
      drawKenBurns(ctx, prevImg, prev.scene.animation, 1, W, H, 1 - f);
    }
  }

  if (activeImg) {
    drawKenBurns(
      ctx,
      activeImg,
      active.scene.animation,
      progress,
      W,
      H,
      activeAlpha,
    );
  }

  // texto: fade in al inicio, fade out al final de la escena
  let textAlpha = 1;
  const fade = Math.min(0.4, active.scene.duration * 0.25);
  if (localTime < fade) textAlpha = localTime / fade;
  else if (localTime > active.scene.duration - fade)
    textAlpha = Math.max(0, (active.scene.duration - localTime) / fade);

  if (active.scene.title || active.scene.subtitle) {
    drawScrim(ctx, active.scene.textPosition, W, H, textAlpha);
    drawText(ctx, active.scene, project, W, H, textAlpha);
  }

  drawWatermark(ctx, project.watermark, project, W, H);
  drawProgressBar(ctx, project, t / total, W, H);
}
