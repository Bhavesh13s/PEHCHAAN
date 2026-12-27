import { addAiEntities } from "./ai";
import { assess, maxLevel } from "./assess";
import { RISK_CONFIG } from "./config";
import { extractEntities } from "./extract";
import { computeMatches, detectScript, prepare } from "./match";
import { normalize } from "./normalize";
import type { AiAdvice, AnalysisResult } from "./types";

/**
 * The whole offline pipeline: normalize -> extract -> assess -> match.
 * Pure and synchronous, so it runs in the browser and on the server.
 * With `advice`, AI-found entities are added and the level can only go UP.
 */
export function analyze(input: string, advice: AiAdvice | null = null): AnalysisResult {
  const text = input.slice(0, RISK_CONFIG.maxTextLength);
  const n = normalize(text);
  let entities = extractEntities(n);
  if (advice) entities = addAiEntities(n, entities, advice);
  const base = assess(n, entities);
  let level = base.level;
  let levelSource: AnalysisResult["levelSource"] = "rules";
  if (advice) {
    const next = maxLevel(base.level, advice.risk);
    if (next !== base.level) {
      level = next;
      levelSource = "ai";
    }
  }
  const assessment = { ...base, level };
  const prepared = prepare(text, entities, n, assessment);
  return {
    text,
    script: detectScript(text),
    entities,
    assessment,
    matches: computeMatches(prepared),
    levelSource,
    ai: advice,
  };
}
