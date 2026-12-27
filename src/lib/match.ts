import { assess } from "./assess";
import { MATCH_CONFIG } from "./config";
import { extractEntities } from "./extract";
import { normalize, type Normalized } from "./normalize";
import { ORGS, isGovHost, officialHostFor } from "./orgs";
import { SEED_REPORTS } from "./seeds";
import type {
  Assessment,
  Diff,
  DiffChange,
  Entity,
  EntityKind,
  MatchItem,
  MatchResult,
  ScriptClass,
  Seg,
  SeedReport,
  SharedIdentifier,
  Tactics,
} from "./types";
import { KIND_META } from "./types";

export interface Prepared {
  text: string;
  n: Normalized;
  entities: Entity[];
  assessment: Assessment;
  script: ScriptClass;
  words: string[];
  charVec: Map<string, number>;
  wordVec: Map<string, number>;
}

const ORG_KINDS: EntityKind[] = ["bank", "government", "courier", "payment_app"];
const PLACEHOLDER: Partial<Record<EntityKind, string>> = {
  phone: "xphone", tollfree: "xphone", email: "xemail", upi: "xupi", account: "xacct", ifsc: "xacct",
  domain: "xurl", shortlink: "xurl", ip: "xurl", amount: "xamt", date: "xwhen", deadline: "xwhen",
  otp: "xotp", order: "xref",
};
const WORD_RE = /[\p{L}\p{M}\p{N}_]+/gu;

export function detectScript(text: string): ScriptClass {
  const dev = (text.match(/[\u0900-\u097F]/g) ?? []).length;
  const lat = (text.match(/[A-Za-z]/g) ?? []).length;
  if (dev + lat === 0) return "latin";
  const ratio = dev / (dev + lat);
  return ratio > 0.6 ? "devanagari" : ratio < 0.15 ? "latin" : "mixed";
}

/** Replace identifiers, amounts and dates with placeholders so only the wording is compared. */
function templateWords(n: Normalized, entities: Entity[]): string[] {
  const spans = entities
    .filter((e) => PLACEHOLDER[e.kind])
    .flatMap((e) => e.nspans.map((s) => ({ ...s, ph: PLACEHOLDER[e.kind] as string })))
    .sort((a, b) => a.start - b.start);
  let out = "";
  let last = 0;
  for (const s of spans) {
    if (s.start < last) continue;
    out += n.text.slice(last, s.start) + ` ${s.ph} `;
    last = s.end;
  }
  out += n.text.slice(last);
  return (out.toLowerCase().match(WORD_RE) ?? []).filter(Boolean);
}

function grams(items: string[], lo: number, hi: number, join: string): Map<string, number> {
  const m = new Map<string, number>();
  for (let k = lo; k <= hi; k++) {
    for (let i = 0; i + k <= items.length; i++) {
      const g = items.slice(i, i + k).join(join);
      m.set(g, (m.get(g) ?? 0) + 1);
    }
  }
  return m;
}

function charGrams(words: string[], lo: number, hi: number): Map<string, number> {
  const s = ` ${words.join(" ")} `;
  return grams(Array.from(s), lo, hi, "");
}

export function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [, v] of a) na += v * v;
  for (const [, v] of b) nb += v * v;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const [k, v] of small) {
    const w = big.get(k);
    if (w) dot += v * w;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export function prepare(text: string, entities?: Entity[], n?: Normalized, assessment?: Assessment): Prepared {
  const nn = n ?? normalize(text);
  const ents = entities ?? extractEntities(nn);
  const words = templateWords(nn, ents);
  return {
    text,
    n: nn,
    entities: ents,
    assessment: assessment ?? assess(nn, ents),
    script: detectScript(text),
    words,
    charVec: charGrams(words, MATCH_CONFIG.charNgram[0], MATCH_CONFIG.charNgram[1]),
    wordVec: grams(words, MATCH_CONFIG.wordNgram[0], MATCH_CONFIG.wordNgram[1], " "),
  };
}

let seedCache: { report: SeedReport; p: Prepared }[] | null = null;
export function preparedSeeds() {
  if (!seedCache) seedCache = SEED_REPORTS.map((report) => ({ report, p: prepare(report.text) }));
  return seedCache;
}

export function textSimilarity(a: Prepared, b: Prepared): number {
  const w = MATCH_CONFIG.textWeights;
  return w.char * cosine(a.charVec, b.charVec) + w.word * cosine(a.wordVec, b.wordVec);
}

function jaccard<T>(a: T[], b: T[], emptyValue: number): number {
  if (!a.length && !b.length) return emptyValue;
  const sa = new Set(a);
  const inter = b.filter((x) => sa.has(x)).length;
  const union = new Set([...a, ...b]).size;
  return union ? inter / union : emptyValue;
}

export function tacticSimilarity(a: Tactics, b: Tactics): { score: number; common: string[] } {
  const w = MATCH_CONFIG.tacticWeights;
  const common: string[] = [];
  const th = jaccard(a.threats, b.threats, 0);
  const ac = jaccard(a.actions, b.actions, 1);
  const sameThreats = a.threats.filter((x) => b.threats.includes(x));
  if (sameThreats.length) common.push(`same kind of threat (${sameThreats.join(", ").replace(/_/g, " ")})`);
  const sameActions = a.actions.filter((x) => b.actions.includes(x));
  if (sameActions.length) common.push(`asks you to ${sameActions.map((x) => x.replace("_", " ")).join(" and ")}`);
  if (a.payment !== "none" && a.payment === b.payment) common.push(`payment by ${a.payment === "upi" ? "UPI" : "bank account"}`);
  if (a.orgCategory !== "none" && a.orgCategory === b.orgCategory) common.push(`names a ${a.orgCategory.replace("_", " ")}`);
  if (a.urgency && b.urgency) common.push("pushes urgency");
  if (a.link !== "none" && a.link === b.link) common.push("includes a link");
  if (a.apk && b.apk) common.push("app file download");
  const score =
    w.threats * th +
    w.actions * ac +
    w.payment * (a.payment === b.payment ? 1 : 0) +
    w.orgCategory * (a.orgCategory === b.orgCategory ? 1 : 0) +
    w.urgency * (a.urgency === b.urgency ? 1 : 0) +
    w.link * (a.link === b.link ? 1 : 0) +
    w.apk * (a.apk === b.apk ? 1 : 0);
  return { score, common };
}

function neutralHost(host: string): boolean {
  return isGovHost(host) || ORGS.some((o) => officialHostFor(host, o));
}

export function sharedIdentifiers(a: Prepared, b: Prepared): { strong: SharedIdentifier[] } {
  const bKeys = new Set(b.entities.map((e) => e.key).filter(Boolean) as string[]);
  const strong: SharedIdentifier[] = [];
  for (const e of a.entities) {
    if (!e.key || !bKeys.has(e.key)) continue;
    if ((MATCH_CONFIG.weakKinds as readonly string[]).includes(e.kind)) continue;
    if (e.kind === "domain" && neutralHost(e.value)) continue;
    strong.push({ key: e.key, kind: e.kind, display: e.display });
  }
  return { strong };
}

/** Compare two prepared messages. Returns the tier, or null when there is no relationship. */
export function compare(a: Prepared, b: Prepared) {
  const { strong } = sharedIdentifiers(a, b);
  const textSim = textSimilarity(a, b);
  const tac = tacticSimilarity(a.assessment.tactics, b.assessment.tactics);
  const threatOverlap = a.assessment.tactics.threats.some((x) => b.assessment.tactics.threats.includes(x));
  let tier: "linked" | "similar" | null = null;
  if (strong.length) tier = "linked";
  else if (
    textSim >= MATCH_CONFIG.similarMinText &&
    tac.score >= MATCH_CONFIG.similarMinTactics &&
    threatOverlap &&
    a.script === b.script
  ) {
    tier = "similar";
  }
  return { tier, shared: strong, textSim, tacticSim: tac.score, common: tac.common };
}

// ---------- What stayed / what changed ----------

interface Piece {
  text: string;
  key: string | null;
  ent?: Entity;
}

function piecesOf(p: Prepared): Piece[] {
  const spans = p.entities
    .filter((e) => PLACEHOLDER[e.kind])
    .flatMap((e) => e.spans.map((s) => ({ ...s, e })))
    .sort((a, b) => a.start - b.start);
  const out: Piece[] = [];
  const tok = (s: string) => {
    for (const m of s.matchAll(/([\p{L}\p{M}\p{N}_']+)|([^\p{L}\p{M}\p{N}_']+)/gu)) {
      out.push(m[1] ? { text: m[0], key: m[1].toLowerCase() } : { text: m[0], key: null });
    }
  };
  let last = 0;
  for (const s of spans) {
    if (s.start < last) continue;
    tok(p.text.slice(last, s.start));
    out.push({ text: p.text.slice(s.start, s.end), key: `<${PLACEHOLDER[s.e.kind]}>`, ent: s.e });
    last = s.end;
  }
  tok(p.text.slice(last));
  return out;
}

const GROUPS: { label: string; kinds: EntityKind[] }[] = [
  { label: "Phone number", kinds: ["phone"] },
  { label: "UPI ID", kinds: ["upi"] },
  { label: "Email address", kinds: ["email"] },
  { label: "Bank account", kinds: ["account"] },
  { label: "Link", kinds: ["domain", "shortlink", "ip"] },
  { label: "Amount", kinds: ["amount"] },
  { label: "Date or time", kinds: ["date"] },
  { label: "Deadline wording", kinds: ["deadline"] },
];

export function computeDiff(cur: Prepared, old: Prepared): Diff {
  const A = piecesOf(old);
  const B = piecesOf(cur);
  const ai = A.map((p, i) => (p.key ? i : -1)).filter((i) => i >= 0);
  const bi = B.map((p, i) => (p.key ? i : -1)).filter((i) => i >= 0);
  const n = ai.length;
  const m = bi.length;
  const dp = new Uint16Array((n + 1) * (m + 1));
  const W = m + 1;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * W + j] =
        A[ai[i]].key === B[bi[j]].key ? dp[(i + 1) * W + j + 1] + 1 : Math.max(dp[(i + 1) * W + j], dp[i * W + j + 1]);
    }
  }
  const pairs: [number, number][] = [];
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (A[ai[i]].key === B[bi[j]].key) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (dp[(i + 1) * W + j] >= dp[i * W + j + 1]) i++;
    else j++;
  }
  const aMatched = new Map<number, number>();
  const bMatched = new Map<number, number>();
  for (const [i, j] of pairs) {
    aMatched.set(ai[i], bi[j]);
    bMatched.set(bi[j], ai[i]);
  }

  const toSegs = (P: Piece[], matched: Map<number, number>, other: Piece[]): Seg[] => {
    const status = P.map((p, idx): Seg => {
      if (!p.key) return { text: p.text, status: "plain" };
      const o = matched.get(idx);
      if (o === undefined) return { text: p.text, status: "changed", idState: p.ent ? "swapped" : undefined };
      if (p.ent) {
        const same = p.ent.value === other[o].ent?.value;
        return { text: p.text, status: same ? "kept" : "changed", idState: same ? "same" : "swapped" };
      }
      return { text: p.text, status: "kept" };
    });
    // Whitespace between two kept words stays inside the kept run.
    for (let i = 1; i < status.length - 1; i++) {
      if (!P[i].key && status[i - 1].status === "kept" && status[i + 1].status === "kept") status[i].status = "kept";
    }
    const merged: Seg[] = [];
    for (const s of status) {
      const prev = merged[merged.length - 1];
      if (prev && prev.status === s.status && prev.idState === s.idState && !s.idState) prev.text += s.text;
      else merged.push({ ...s });
    }
    return merged;
  };

  // Kept phrases: runs of words that are adjacent in both texts.
  const runs: string[] = [];
  let run: string[] = [];
  let prevPair: [number, number] | null = null;
  const flush = () => {
    if (run.length >= 2) runs.push(run.join(" "));
    run = [];
  };
  for (const [i, j] of pairs) {
    const isWord = !B[bi[j]].ent;
    const adjacent = prevPair && i === prevPair[0] + 1 && j === prevPair[1] + 1;
    if (!isWord || !adjacent) flush();
    if (isWord) run.push(B[bi[j]].text);
    prevPair = [i, j];
  }
  flush();
  const keptPhrases = [...new Set(runs)].filter((p) => p.split(" ").length >= 3).sort((a, b) => b.split(" ").length - a.split(" ").length).slice(0, 6);

  const sameIds: { label: string; value: string }[] = [];
  const changes: DiffChange[] = [];
  for (const g of GROUPS) {
    const olds = old.entities.filter((e) => g.kinds.includes(e.kind));
    const news = cur.entities.filter((e) => g.kinds.includes(e.kind));
    const restOld = [...olds];
    const restNew: Entity[] = [];
    for (const e of news) {
      const idx = restOld.findIndex((o) => o.value === e.value);
      if (idx >= 0) {
        sameIds.push({ label: g.label, value: e.display });
        restOld.splice(idx, 1);
      } else restNew.push(e);
    }
    const k = Math.max(restOld.length, restNew.length);
    for (let i = 0; i < k; i++) {
      changes.push({ label: g.label, from: restOld[i]?.display ?? null, to: restNew[i]?.display ?? null, fromKey: restOld[i]?.key ?? null });
    }
  }
  return { newSegs: toSegs(B, bMatched, A), oldSegs: toSegs(A, aMatched, B), keptPhrases, sameIds, changes };
}

// ---------- Campaign Match ----------

export function computeMatches(cur: Prepared): MatchResult {
  const seeds = preparedSeeds();
  const linked: MatchItem[] = [];
  const similar: MatchItem[] = [];
  const entityHits: MatchResult["entityHits"] = {};

  for (const { report, p } of seeds) {
    const r = compare(cur, p);
    if (r.tier) {
      const item: MatchItem = {
        reportId: report.id,
        tier: r.tier,
        shared: r.shared,
        textSim: r.textSim,
        tacticSim: r.tacticSim,
        tacticsInCommon: r.common,
        diff: computeDiff(cur, p),
      };
      (r.tier === "linked" ? linked : similar).push(item);
    }
    const keys = new Set(p.entities.map((e) => e.key).filter(Boolean) as string[]);
    for (const e of cur.entities) {
      if (e.key && keys.has(e.key)) {
        const hit = (entityHits[e.id] ??= { reportIds: [], categories: [] });
        hit.reportIds.push(report.id);
        hit.categories.push(report.categoryLabel);
      }
    }
  }
  linked.sort((a, b) => b.shared.length - a.shared.length || b.textSim - a.textSim);
  similar.sort((a, b) => b.textSim + b.tacticSim - (a.textSim + a.tacticSim));

  let note: string | null = null;
  if (!linked.length && !similar.length) {
    note =
      cur.assessment.tactics.threats.length === 0
        ? "No sample report shares an identifier or a script with this message."
        : cur.script !== "latin"
          ? "No match found. Offline matching compares wording only within the same script, so Devanagari text is compared with Devanagari reports."
          : "No match found. This script and these identifiers do not appear in the sample reports.";
  }
  return {
    linked: linked.slice(0, MATCH_CONFIG.maxPerTier),
    similar: similar.slice(0, MATCH_CONFIG.maxPerTier),
    entityHits,
    note,
  };
}

export function kindLabel(kind: EntityKind): string {
  return KIND_META[kind].label;
}
export { ORG_KINDS };
