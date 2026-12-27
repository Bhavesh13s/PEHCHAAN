import { API_CONFIG } from "@/lib/config";
import { AnalyzeRequestSchema, AnalyzeResponseSchema, type AnalyzeResponse } from "@/lib/schema";
import { AiError, runAi } from "@/server/ai";
import { getProvider } from "@/server/llm";
import { checkRate } from "@/server/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function reply(body: AnalyzeResponse, status = 200) {
  // The response is validated too. Message text is never logged or echoed back.
  return Response.json(AnalyzeResponseSchema.parse(body), { status, headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRate(ip, API_CONFIG.rateLimitPerMinute);
  if (!rate.ok) return reply({ status: "rate_limited", retryAfterSeconds: rate.retryAfterSeconds }, 429);

  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > 40_000) return reply({ status: "invalid", message: "That message is too large." }, 413);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return reply({ status: "invalid", message: "The request could not be read." }, 400);
  }
  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return reply({ status: "invalid", message: `Send between 1 and ${API_CONFIG.maxTextLength} characters.` }, 400);
  }

  try {
    const advice = await runAi(parsed.data.text, getProvider());
    return reply({ status: "ok", advice });
  } catch (err) {
    const reason = err instanceof AiError ? err.code : "provider_error";
    return reply({ status: "unavailable", reason });
  }
}
