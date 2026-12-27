import { z } from "zod";
import { RISK_CONFIG } from "./config";

export const AnalyzeRequestSchema = z.object({
  text: z.string().min(1).max(RISK_CONFIG.maxTextLength),
});

export const AI_ENTITY_KINDS = ["phone", "email", "upi", "account", "ifsc", "domain", "shortlink", "ip"] as const;

/** What the model must return. Anything else is rejected. */
export const LlmOutputSchema = z.object({
  risk: z.enum(["low", "medium", "high"]),
  scam_type: z.string().max(80),
  impersonated: z.array(z.string().max(80)).max(6),
  entities: z.array(z.object({ kind: z.enum(AI_ENTITY_KINDS), value: z.string().min(1).max(300) })).max(40),
  signals: z.array(z.object({ label: z.string().max(100), quote: z.string().max(300) })).max(10),
  reasoning: z.string().max(600),
  language: z.string().max(40).optional(),
});
export type LlmOutput = z.infer<typeof LlmOutputSchema>;

const LevelSchema = z.enum(["low", "medium", "high"]);

/** What the API sends to the browser, after the server has checked it against the message. */
export const AiAdviceSchema = z.object({
  risk: LevelSchema,
  scamType: z.string().max(80),
  reasoning: z.string().max(600),
  impersonated: z.array(z.string().max(80)).max(6),
  entities: z.array(z.object({ kind: z.enum(AI_ENTITY_KINDS), value: z.string().max(300) })).max(40),
  signals: z.array(z.object({ label: z.string().max(100), quote: z.string().max(300) })).max(10),
});

export const AnalyzeResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok"), advice: AiAdviceSchema }),
  z.object({
    status: z.literal("unavailable"),
    reason: z.enum(["no_key", "timeout", "provider_error", "bad_output"]),
  }),
  z.object({ status: z.literal("rate_limited"), retryAfterSeconds: z.number() }),
  z.object({ status: z.literal("invalid"), message: z.string() }),
]);
export type AnalyzeResponse = z.infer<typeof AnalyzeResponseSchema>;
