// Tipos centrales para el creador de videos publicitarios

export type AspectFormat = "9:16" | "1:1" | "16:9";

export type Animation =
  | "zoom-in"
  | "zoom-out"
  | "pan-left"
  | "pan-right"
  | "pan-up"
  | "none";

export type TextPosition = "top" | "center" | "bottom";

export interface Scene {
  id: string;
  /** Object URL de la imagen */
  src: string;
  /** Nombre del archivo original (para mostrar) */
  fileName: string;
  /** Duración de la escena en segundos */
  duration: number;
  /** Efecto de movimiento Ken Burns */
  animation: Animation;
  /** Título grande */
  title: string;
  /** Subtítulo / descripción */
  subtitle: string;
  /** Posición del texto */
  textPosition: TextPosition;
}

export interface Music {
  src: string;
  fileName: string;
  /** Volumen 0..1 */
  volume: number;
}

export interface BrandStyle {
  /** Color de acento (botones, barra de progreso) */
  accent: string;
  /** Color del texto del título */
  textColor: string;
  /** Familia tipográfica */
  fontFamily: string;
  /** Mostrar barra de progreso animada */
  showProgressBar: boolean;
}

export interface Project {
  format: AspectFormat;
  scenes: Scene[];
  music: Music | null;
  /** Duración de la transición entre escenas (segundos) */
  transitionDuration: number;
  brand: BrandStyle;
  /** Texto del logo / marca (esquina) */
  watermark: string;
}

export const FORMAT_DIMENSIONS: Record<
  AspectFormat,
  { width: number; height: number; label: string }
> = {
  "9:16": { width: 720, height: 1280, label: "Vertical · Reels / TikTok / Stories" },
  "1:1": { width: 1024, height: 1024, label: "Cuadrado · Feed de Instagram" },
  "16:9": { width: 1280, height: 720, label: "Horizontal · YouTube / Web" },
};

export const ANIMATION_LABELS: Record<Animation, string> = {
  "zoom-in": "Acercar (zoom in)",
  "zoom-out": "Alejar (zoom out)",
  "pan-left": "Paneo a la izquierda",
  "pan-right": "Paneo a la derecha",
  "pan-up": "Paneo hacia arriba",
  none: "Sin movimiento",
};

export const FONT_OPTIONS = [
  { label: "Sans moderna", value: "var(--font-geist-sans), sans-serif" },
  { label: "Arial / Helvetica", value: "Arial, Helvetica, sans-serif" },
  { label: "Georgia (serif)", value: "Georgia, 'Times New Roman', serif" },
  { label: "Mono", value: "var(--font-geist-mono), monospace" },
];

export function defaultBrand(): BrandStyle {
  return {
    accent: "#6366f1",
    textColor: "#ffffff",
    fontFamily: "var(--font-geist-sans), sans-serif",
    showProgressBar: true,
  };
}

export function totalDuration(project: Project): number {
  return project.scenes.reduce((acc, s) => acc + s.duration, 0);
}
