import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const REPLICATE_API = "https://api.replicate.com/v1";

/** Normaliza el output de Replicate a una sola URL de video */
function extractVideoUrl(output: unknown): string | null {
  if (!output) return null;
  if (typeof output === "string") return output;
  if (Array.isArray(output)) {
    const last = output[output.length - 1];
    return typeof last === "string" ? last : null;
  }
  if (typeof output === "object") {
    const o = output as Record<string, unknown>;
    if (typeof o.video === "string") return o.video;
    if (typeof o.url === "string") return o.url;
  }
  return null;
}

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) {
    return NextResponse.json({ error: "Falta REPLICATE_API_TOKEN." }, { status: 500 });
  }

  const { id } = await ctx.params;

  try {
    const res = await fetch(`${REPLICATE_API}/predictions/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const data = await res.json();

    if (!res.ok) {
      return NextResponse.json(
        { error: data?.detail || "No se pudo consultar el estado." },
        { status: res.status },
      );
    }

    return NextResponse.json({
      status: data.status,
      output: extractVideoUrl(data.output),
      error: data.error ?? null,
      logs: typeof data.logs === "string" ? data.logs.split("\n").slice(-4).join("\n") : null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error de red." },
      { status: 502 },
    );
  }
}
