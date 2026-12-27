/**
 * One provider interface, two implementations. The API key and model name come only from
 * server environment variables. The model name is configurable because providers retire
 * model IDs often: check the provider's current model list before a demo.
 */
export interface LlmRequest {
  system: string;
  user: string;
  signal: AbortSignal;
}

export interface LlmProvider {
  name: "gemini" | "groq";
  complete(req: LlmRequest): Promise<string>;
}

const DEFAULT_GEMINI_MODEL = "gemini-flash-lite-latest";
const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";

class ProviderHttpError extends Error {}
export { ProviderHttpError };

function gemini(key: string, model: string): LlmProvider {
  return {
    name: "gemini",
    async complete({ system, user, signal }) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          signal,
          headers: { "content-type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: user }] }],
            generationConfig: { temperature: 0, maxOutputTokens: 1400, responseMimeType: "application/json" },
          }),
        },
      );
      if (!res.ok) throw new ProviderHttpError(`gemini ${res.status}`);
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
      };
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      return parts.filter((p) => !p.thought).map((p) => p.text ?? "").join("");
    },
  };
}

function groq(key: string, model: string): LlmProvider {
  return {
    name: "groq",
    async complete({ system, user, signal }) {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_tokens: 1400,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      });
      if (!res.ok) throw new ProviderHttpError(`groq ${res.status}`);
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      return data.choices?.[0]?.message?.content ?? "";
    },
  };
}

/** Returns null when no key is configured. The caller then shows the offline result. */
export function getProvider(env: Record<string, string | undefined> = process.env): LlmProvider | null {
  const want = env.LLM_PROVIDER?.toLowerCase();
  const gKey = env.GEMINI_API_KEY?.trim();
  const qKey = env.GROQ_API_KEY?.trim();
  if ((want === "groq" || (!want && !gKey)) && qKey) return groq(qKey, env.AI_MODEL?.trim() || DEFAULT_GROQ_MODEL);
  if (gKey && want !== "groq") return gemini(gKey, env.AI_MODEL?.trim() || DEFAULT_GEMINI_MODEL);
  return null;
}
