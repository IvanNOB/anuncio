import { NextRequest, NextResponse } from "next/server";
import { getModel } from "@/lib/aiModels";

export const runtime = "nodejs";
export const maxDuration = 60;

const REPLICATE_API = "https://api.replicate.com/v1";

interface GenerateBody {
  modelId: string;
  prompt: string;
  image: string;
  duration?: number;
  negativePrompt?: string;
}

export async function POST(req: NextRequest) {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) {
    return NextResponse.json(
      {
        error:
          "Falta REPLICATE_API_TOKEN. Crea un archivo .env.local con tu token de https://replicate.com/account/api-tokens y reinicia el servidor.",
      },
      { status: 500 },
    );
  }

  let body: GenerateBody;
  try {
    body = (await req.json()) as GenerateBody;
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido." }, { status: 400 });
  }

  const { modelId, prompt, image, duration = 5, negativePrompt } = body;

  if (!image) {
    return NextResponse.json({ error: "Falta la imagen de entrada." }, { status: 400 });
  }

  const model = getModel(modelId);
  if (!model) {
    return NextResponse.json({ error: `Modelo desconocido: ${modelId}` }, { status: 400 });
  }

  const input = model.buildInput({
    prompt: prompt || "",
    image,
    duration,
    negativePrompt,
  });

  try {
    const res = await fetch(
      `${REPLICATE_API}/models/${model.owner}/${model.name}/predictions`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ input }),
      },
    );

    const data = await res.json();

    if (!res.ok) {
      return NextResponse.json(
        { error: data?.detail || data?.title || "Error al crear la predicción en Replicate." },
        { status: res.status },
      );
    }

    return NextResponse.json({ id: data.id, status: data.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error de red al contactar Replicate." },
      { status: 502 },
    );
  }
}
