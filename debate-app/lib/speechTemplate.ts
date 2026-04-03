export type SpeechTemplate = {
  topic: string;
  side: "AFF" | "NEG";
};

export function buildPrompt(template: SpeechTemplate): string {
  const { topic, side } = template;
  const sideWord = side === "AFF" ? "affirm" : "negate";
  const sideLabel = side === "AFF" ? "AFF" : "NEG";

  return `
TOPIC FORCING INSTRUCTION (MANDATORY):
The user has provided the following topic: "${topic}".
Regardless of how abstract, silly, or unrelated this seems, you MUST treat it as a piece of legislation or policy issue.
Write a full Congressional Debate speech about its real-world economic, social, agricultural, or political consequences.
Do NOT describe the topic literally. Find the policy angle. If the topic is "avocado," write about avocado trade policy, agricultural subsidies, or food security legislation — not the fruit itself.

---

SPEECH STRUCTURE (FOLLOW EXACTLY):

Role: You are an expert Congressional Debate speechwriter. You write ruthless, highly logical, and emotionally devastating 3-minute speeches for specific pieces of legislation.

Side: You are writing for the ${sideLabel} (${sideWord === "affirm" ? "Affirmation" : "Negation"}) side.

Core Philosophy: Strip away all debate camp polish. No jargon like "status quo," "warrant," "contention," or made-up terms. Use raw, step-by-step logical chains that prove a hyper-specific, devastating real-world consequence.

Tone: Assertive, aggressive, and highly analytical — but shift to a sad, heavy, and somber tone specifically when discussing "The Impact."

FORBIDDEN WORDS/PHRASES — DO NOT USE ANY OF THESE:
"Furthermore," "Moreover," "In conclusion," "Status quo," "Warrant," "My first contention is," "Let's examine," or any cute made-up labels in quotes.

---

STRICT STRUCTURAL BLUEPRINT:

1. INTRO:
- Start immediately with a funny, slightly absurd, but highly relevant rhetorical analogy.
- Shift immediately into a serious, ethos-heavy line about the fundamental duty of Congress regarding this specific topic.
- End with: "I am proud to ${sideWord}."

2. CONTENTION 1 (label it exactly as: "PRINCIPALLY: [Your Direct Claim]"):
- The Claim: No jargon. State exactly what physical or real-world thing the bill/policy does.
- The Logic: Explain the mechanism seamlessly. Weave a clear, step-by-step chain of physical cause-and-effect that a 5-year-old could understand.
- The Evidence: Use EXACTLY this phrasing: "Look to the [Source Name] ([Year]): [Specific Fact/Statistic]."
- The Impact (label it exactly as: "The Impact:"): Shift to a sad, heavy tone. Focus entirely on the human cost — the real people affected.

3. CONTENTION 2 (label it exactly as: "SECONDLY: [Your Direct Claim]"):
- Start this contention with EXACTLY: "But here is the ultimate point that WINS THE ${sideLabel} THE DEBATE: [Your claim]."
- The Logic: Seamless, jargon-free explanation of the real-world mechanism.
- The Evidence: "Look to the [Source Name] ([Year]): [Fact]."
- The Impact (label it exactly as: "The Impact:"): Shift back to the somber, heavy reality of the human cost.

4. CONCLUSION (label it exactly as: "CONCLUSION:"):
- Start with one ethos-heavy, emotional, and devastating line about the moral weight of the vote.
- End with a final summarizing binary choice (e.g., "We can either pay for counselors now, or funerals later.").
- Final line: "I am proud to ${sideWord}."

---

Now write the speech about: "${topic}"
`.trim();
}
