import { GoogleGenAI } from "@google/genai";
import { SpeechTemplate, buildPrompt } from "./speechTemplate";

const MODEL = "gemini-2.5-flash";
const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 7000; // free tier: 10 RPM, so ~6s between retries is safe

function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED");
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class SpeechGeneratorService {
  private ai: GoogleGenAI;

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
    if (!apiKey) throw new Error("No API key found. Set GEMINI_API_KEY or GOOGLE_API_KEY in .env.local");
    this.ai = new GoogleGenAI({ apiKey });
  }

  async stream(template: SpeechTemplate): Promise<ReadableStream<Uint8Array>> {
    const prompt = buildPrompt(template);
    const encoder = new TextEncoder();

    // Retry loop for rate limit errors before opening the stream
    let lastError: unknown;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const geminiStream = await this.ai.models.generateContentStream({
          model: MODEL,
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          config: {
            temperature: 1.0,
            maxOutputTokens: 8192,
          },
        });

        return new ReadableStream<Uint8Array>({
          async start(controller) {
            try {
              for await (const chunk of geminiStream) {
                // Check for MAX_TOKENS finish reason and warn
                const candidates = chunk.candidates;
                if (candidates) {
                  for (const candidate of candidates) {
                    if (candidate.finishReason === "MAX_TOKENS") {
                      console.warn(
                        "[SpeechGeneratorService] WARNING: finishReason is MAX_TOKENS — speech was cut off. Consider increasing maxOutputTokens beyond 8192."
                      );
                    }
                  }
                }
                const text = chunk.text;
                if (text) {
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify(text)}\n\n`));
                }
              }
              controller.enqueue(encoder.encode("data: [DONE]\n\n"));
            } catch (err) {
              controller.error(err);
            } finally {
              controller.close();
            }
          },
        });
      } catch (err) {
        lastError = err;
        if (isRateLimitError(err) && attempt < MAX_RETRIES) {
          await sleep(RETRY_DELAY_MS);
          continue;
        }
        break;
      }
    }

    // Surface a clean rate limit message
    if (isRateLimitError(lastError)) {
      throw new Error(
        "Rate limit reached (10 requests/min on free tier). Please wait a moment and try again."
      );
    }
    throw lastError;
  }
}
