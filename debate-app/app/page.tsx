"use client";

import { useState, useRef } from "react";

type Side = "AFF" | "NEG";

export default function Home() {
  const [topic, setTopic] = useState("");
  const [billText, setBillText] = useState("");
  const [side, setSide] = useState<Side>("AFF");
  const [speech, setSpeech] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  // Use bill text as topic if no separate topic is given
  const effectiveTopic = topic.trim() || billText.trim().slice(0, 120);

  async function handleGenerate() {
    if (!effectiveTopic) return;

    setLoading(true);
    setSpeech("");
    setError("");

    abortRef.current = new AbortController();

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: effectiveTopic, side, billText: billText.trim() || undefined }),
        signal: AbortSignal.any([
          abortRef.current.signal,
          AbortSignal.timeout(60000),
        ]),
      });

      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || `Server error (${res.status})`);
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const payload = line.slice(6).trim();
          if (payload === "[DONE]") break;
          try {
            const chunk = JSON.parse(payload) as string;
            setSpeech((prev) => prev + chunk);
          } catch {
            // skip malformed chunk
          }
        }
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name !== "AbortError") {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }

  function handleStop() {
    abortRef.current?.abort();
    setLoading(false);
  }

  return (
    <main className="max-w-3xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold text-amber-400 mb-2 tracking-tight">
        Congressional Debate
      </h1>
      <p className="text-zinc-400 mb-10 text-sm">
        Paste a bill below and the AI will write a ruthless 3-minute debate speech with citations.
      </p>

      {/* Form */}
      <div className="space-y-4 mb-8">
        {/* Bill text */}
        <textarea
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-3 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-400 resize-y text-sm font-mono"
          rows={10}
          placeholder="Paste full bill text here (e.g. D1576 A Bill to Restore Congressional War Powers...)"
          value={billText}
          onChange={(e) => setBillText(e.target.value)}
          disabled={loading}
        />

        {/* Optional short topic override */}
        <input
          type="text"
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-2 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-400 text-sm"
          placeholder="Optional: short topic label (e.g. 'War Powers Reform') — leave blank to auto-detect"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          disabled={loading}
        />

        {/* Side Toggle */}
        <div className="flex gap-3">
          {(["AFF", "NEG"] as Side[]).map((s) => (
            <button
              key={s}
              onClick={() => setSide(s)}
              className={`px-6 py-2 rounded-lg text-sm font-semibold transition-colors ${
                side === s
                  ? s === "AFF"
                    ? "bg-emerald-600 text-white"
                    : "bg-red-700 text-white"
                  : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
              }`}
              disabled={loading}
            >
              {s === "AFF" ? "Affirmation" : "Negation"}
            </button>
          ))}
        </div>

        <div className="flex gap-3">
          <button
            onClick={handleGenerate}
            disabled={loading || !effectiveTopic}
            className="px-6 py-2 bg-amber-400 text-zinc-950 font-bold rounded-lg text-sm hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? "Generating..." : "Generate Speech"}
          </button>
          {loading && (
            <button
              onClick={handleStop}
              className="px-6 py-2 bg-zinc-700 text-zinc-200 font-semibold rounded-lg text-sm hover:bg-zinc-600 transition-colors"
            >
              Stop
            </button>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-6 px-4 py-3 bg-red-950 border border-red-700 rounded-lg text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* Speech Output */}
      {speech && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-6 py-6">
          <pre className="whitespace-pre-wrap font-sans text-zinc-100 text-sm leading-relaxed">
            {speech}
            {loading && <span className="animate-pulse text-amber-400">▌</span>}
          </pre>
        </div>
      )}
    </main>
  );
}
