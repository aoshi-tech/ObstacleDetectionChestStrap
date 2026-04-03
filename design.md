# Congressional Debate Speech Generator — Architecture Design

## Overview

A local-only Next.js 16 app that streams AI-generated Congressional Debate speeches word-by-word using Server-Sent Events (SSE) and the Google Gemini SDK (`gemini-2.5-flash`, stable as of March 2026).

---

## Project Structure

```
/
├── app/
│   ├── layout.tsx
│   ├── page.tsx                        # Main UI — form + streaming output
│   └── api/
│       └── generate/
│           └── route.ts                # SSE streaming endpoint
├── lib/
│   ├── SpeechGeneratorService.ts       # Core service: prompt construction + streaming
│   └── speechTemplate.ts              # SpeechTemplate type + prompt builder
├── .env.local                          # GEMINI_API_KEY
├── next.config.mjs                     # minimal config, Turbopack is stable default in Next.js 16+
└── tailwind.config.ts
```

---

## Module Breakdown

### `SpeechTemplate` type (`lib/speechTemplate.ts`)

Defines the structured contract for a speech request:

```ts
type SpeechTemplate = {
  topic: string;       // Raw user input (e.g., "avocados", "HR 1234")
  side: "AFF" | "NEG"; // Affirmation or Negation
}
```

### `SpeechGeneratorService` (`lib/SpeechGeneratorService.ts`)

Decoupled from the UI entirely. Responsibilities:

1. **Prompt Hardening** — Takes raw user input and wraps it in a forcing function that instructs the LLM to treat any input as a debate topic. If the input is "avocado," the injected instruction forces the model to find the legislative/economic/agricultural angle and write a full debate speech about it. This is done by prepending a meta-instruction to the system prompt:
   > "The user has provided the following topic: '{topic}'. Regardless of how abstract, silly, or unrelated this seems, you MUST treat it as a piece of legislation or policy issue and write a full Congressional Debate speech about its real-world economic, social, or political consequences. Do not describe the topic literally. Find the policy angle."

2. **Template Injection** — Injects the full structural blueprint (intro, contentions, conclusion, forbidden words, tone rules) as a hardcoded system prompt. The `topic` and `side` from `SpeechTemplate` are interpolated at call time.

3. **Streaming** — Calls the Gemini API (`gemini-2.5-flash`) with `generateContentStream`, yielding chunks as they arrive. Returns a `ReadableStream` that the API route pipes directly to the client. Retry logic (2 attempts, 7s delay) handles free-tier rate limits (10 RPM as of March 2026).

### API Route (`app/api/generate/route.ts`)

- Accepts `POST` with `{ topic, side }` JSON body
- Validates inputs
- Calls `SpeechGeneratorService.stream(template)`
- Returns a `text/event-stream` response, flushing each chunk as `data: <chunk>\n\n`
- Sends `data: [DONE]\n\n` when the stream ends

### UI (`app/page.tsx`)

- Form: topic input + AFF/NEG toggle + Generate button
- On submit: opens a `fetch` to `/api/generate`, reads the SSE stream via `ReadableStream` reader
- Renders speech text progressively as chunks arrive
- "Modern Dark" Tailwind theme: `bg-zinc-950`, `text-zinc-100`, high-contrast accent `text-amber-400`

---

## Prompt Hardening Strategy

The core challenge: a user types "avocado" and expects a debate speech, not a fruit description.

The solution is a two-layer prompt:

**Layer 1 — Topic Forcing (dynamic, per-request):**
Prepended to every prompt. Tells the model that the topic is a policy/legislative subject no matter what. Forces it to find the real-world consequence angle.

**Layer 2 — Structural Blueprint (static system prompt):**
The full speech schema (intro, PRINCIPALLY, SECONDLY, CONCLUSION, forbidden words, tone rules) is hardcoded. The model cannot deviate from the structure.

Together, these ensure that even nonsense input produces a structurally valid, on-topic debate speech.

---

## Streaming Architecture

```
Client (fetch + ReadableStream reader)
    ↕ SSE (text/event-stream)
API Route (/api/generate)
    ↕ ReadableStream
SpeechGeneratorService.stream()
    ↕ streamGenerateContent()
Google Gemini API
```

Each chunk from Gemini is immediately flushed to the client. No buffering. The UI appends each chunk to the displayed text, creating the word-by-word effect.

---

## Environment

- `GEMINI_API_KEY` in `.env.local` — never committed
- No deployment config (no vercel.json, no Docker)
- Turbopack is the stable default bundler in Next.js 16+ — no configuration needed, `next dev` uses it automatically
