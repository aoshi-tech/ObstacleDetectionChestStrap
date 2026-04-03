import { NextRequest } from "next/server";
import { SpeechGeneratorService } from "@/lib/SpeechGeneratorService";
import { SpeechTemplate } from "@/lib/speechTemplate";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: Partial<SpeechTemplate>;

  try {
    body = await req.json();
  } catch {
    return new Response("Invalid JSON body", { status: 400 });
  }

  const { topic, side, billText } = body as Partial<SpeechTemplate>;

  if (!topic || typeof topic !== "string" || topic.trim().length === 0) {
    return new Response("Missing or empty 'topic'", { status: 400 });
  }

  if (side !== "AFF" && side !== "NEG") {
    return new Response("'side' must be 'AFF' or 'NEG'", { status: 400 });
  }

  try {
    const service = new SpeechGeneratorService();
    const stream = await service.stream({ topic: topic.trim(), side, billText });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[/api/generate]", message);
    return new Response(`Error: ${message}`, { status: 500 });
  }
}
