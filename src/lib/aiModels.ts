// Registro de modelos de image-to-video disponibles en Replicate.
// Cada modelo recibe la imagen con un nombre de campo distinto, así que
// normalizamos la construcción del input aquí.

export interface AiModelInputArgs {
  prompt: string;
  /** imagen como data URI (base64) o URL pública */
  image: string;
  duration: number;
  negativePrompt?: string;
}

export interface AiModel {
  id: string;
  label: string;
  owner: string;
  name: string;
  description: string;
  supportsDuration: boolean;
  durations: number[];
  approxCost: string;
  buildInput: (args: AiModelInputArgs) => Record<string, unknown>;
}

export const AI_MODELS: AiModel[] = [
  {
    id: "kling-2.1",
    label: "Kling v2.1",
    owner: "kwaivgi",
    name: "kling-v2.1",
    description: "Alta calidad cinematográfica, 720p. Clips de 5s o 10s.",
    supportsDuration: true,
    durations: [5, 10],
    approxCost: "~$0.25–0.50 / 5s",
    buildInput: ({ prompt, image, duration, negativePrompt }) => ({
      prompt,
      start_image: image,
      duration,
      ...(negativePrompt ? { negative_prompt: negativePrompt } : {}),
    }),
  },
  {
    id: "wan-2.2",
    label: "Wan 2.2 (i2v)",
    owner: "wan-video",
    name: "wan-2.2-i2v-a14b",
    description: "Open source, buena relación calidad/precio. Clip ~5s.",
    supportsDuration: false,
    durations: [5],
    approxCost: "~$0.10–0.20 / clip",
    buildInput: ({ prompt, image }) => ({
      prompt,
      image,
    }),
  },
  {
    id: "minimax-video-01",
    label: "MiniMax Video-01",
    owner: "minimax",
    name: "video-01",
    description: "Movimiento natural y expresivo. Clip ~6s.",
    supportsDuration: false,
    durations: [6],
    approxCost: "~$0.30–0.50 / clip",
    buildInput: ({ prompt, image }) => ({
      prompt,
      first_frame_image: image,
    }),
  },
];

export function getModel(id: string): AiModel | undefined {
  return AI_MODELS.find((m) => m.id === id);
}
