import { normalize, toOriginal, type Normalized } from "./normalize";
import { ORGS } from "./orgs";
import type { LlmOutput } from "./schema";
import type { AiAdvice, Entity, EntityKind, Span } from "./types";

function esc(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Normalized value for an AI-suggested entity, matching how rules normalize the same kind. */
export function canonicalValue(kind: EntityKind, raw: string): string {
  const v = raw.trim();
  if (kind === "phone") {
    const d = v.replace(/\D/g, "");
    return d.length >= 10 ? "+91" + d.slice(-10) : "+" + d;
  }
  if (kind === "account") return v.replace(/\D/g, "");
  if (kind === "ifsc") return v.toUpperCase();
  if (kind === "domain") return v.toLowerCase().replace(/^(?:https?:\/\/)?(?:www\.)?/, "").replace(/[/?#].*$/, "");
  return v.toLowerCase();
}

/** Find where a value occurs in the normalized text. Returns [] when it does not occur: the entity is then rejected. */
export function locate(n: Normalized, kind: EntityKind, value: string): Span[] {
  const out: Span[] = [];
  const add = (re: RegExp) => {
    for (const m of n.text.matchAll(re)) out.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  };
  if (kind === "phone" || kind === "account") {
    let d = value.replace(/\D/g, "");
    if (kind === "phone" && d.length > 10) d = d.slice(-10);
    if (d.length < 6) return [];
    add(new RegExp(`(?<!\\d)${d.split("").join("[\\s.\\-]?")}(?!\\d)`, "g"));
    return out;
  }
  const v = value.trim();
  if (!v) return [];
  add(new RegExp(esc(v), "gi"));
  return out;
}

const AI_KINDS: EntityKind[] = ["phone", "email", "upi", "account", "ifsc", "domain", "shortlink", "ip"];

/**
 * Treat model output as untrusted. Keep only entities, quotes and organisation names that
 * actually occur in the message. Clip every string. Never throws on odd content.
 */
export function sanitizeAdvice(text: string, raw: LlmOutput): AiAdvice {
  const n = normalize(text);
  const lower = n.text.toLowerCase();
  const clip = (s: string, k: number) => s.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, k);

  const entities: AiAdvice["entities"] = [];
  const seen = new Set<string>();
  for (const e of raw.entities) {
    if (!AI_KINDS.includes(e.kind)) continue;
    if (!locate(n, e.kind, e.value).length) continue;
    const value = canonicalValue(e.kind, e.value);
    const k = `${e.kind}|${value}`;
    if (seen.has(k)) continue;
    seen.add(k);
    entities.push({ kind: e.kind, value });
  }

  const signals: AiAdvice["signals"] = [];
  for (const s of raw.signals) {
    const q = clip(s.quote, 200);
    const qn = normalize(q).text.toLowerCase();
    if (qn.length < 3 || !lower.includes(qn)) continue;
    signals.push({ label: clip(s.label, 100), quote: q });
  }

  const impersonated = raw.impersonated
    .map((o) => clip(o, 80))
    .filter((o) => {
      if (!o) return false;
      const ol = o.toLowerCase();
      if (lower.includes(ol)) return true;
      const def = ORGS.find((d) => d.name.toLowerCase() === ol);
      return def ? new RegExp(def.pattern, "i").test(n.text) : false;
    });

  return {
    risk: raw.risk,
    scamType: clip(raw.scam_type, 80),
    reasoning: clip(raw.reasoning, 600),
    impersonated,
    entities,
    signals,
  };
}

/** Add AI-found entities that rules missed. Existing spans are never overwritten. */
export function addAiEntities(n: Normalized, entities: Entity[], advice: AiAdvice): Entity[] {
  const out = [...entities];
  for (const e of advice.entities) {
    const value = canonicalValue(e.kind, e.value);
    if (out.some((x) => x.kind === e.kind && x.value.toLowerCase() === value.toLowerCase())) continue;
    const ns = locate(n, e.kind, e.value).filter((s) => !out.some((x) => x.nspans.some((y) => y.start < s.end && s.start < y.end)));
    if (!ns.length) continue;
    out.push({
      id: `e${out.length}`,
      kind: e.kind,
      value,
      display: n.text.slice(ns[0].start, ns[0].end),
      key: `${e.kind}:${value}`,
      spans: ns.map((s) => toOriginal(n, s.start, s.end)),
      nspans: ns,
      source: "ai",
    });
  }
  return out;
}
