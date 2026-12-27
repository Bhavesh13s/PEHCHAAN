"use client";

import { useMemo } from "react";
import { RISK_CONFIG } from "@/lib/config";
import { entityHoverKey } from "@/lib/field";
import { defangText } from "@/lib/format";
import {
  GROUP_LABEL,
  KIND_META,
  type AnalysisResult,
  type Entity,
  type EntityGroup,
  type Level,
} from "@/lib/types";
import { hoverProps, useHover } from "./hover";
import { IconAlert, IconCaution, IconCheck, IconInfo, IconOffline, IconSpinner } from "./icons";

export type AiStatus =
  | { state: "disabled" }
  | { state: "pending" }
  | { state: "used" }
  | { state: "unavailable"; reason: "no_key" | "timeout" | "provider_error" | "bad_output" }
  | { state: "rate_limited"; retry: number }
  | { state: "error" };

const LEVEL = {
  high: {
    word: "High risk",
    Icon: IconAlert,
    text: "text-crimson",
    bar: "bg-crimson",
    rule: "border-crimson",
    bg: "bg-crimson-soft/70",
    line: "Multiple strong scam indicators found. Do not click, call, or send money.",
  },
  medium: {
    word: "Medium risk",
    Icon: IconCaution,
    text: "text-bronze",
    bar: "bg-bronze",
    rule: "border-bronze",
    bg: "bg-bronze-soft/70",
    line: "Some warning signs found. Check through an official app or bill before acting.",
  },
  low: {
    word: "Low risk",
    Icon: IconCheck,
    text: "text-pine",
    bar: "bg-pine",
    rule: "border-pine",
    bg: "bg-pine-soft/70",
    line: "No strong scam signs found.",
  },
} as const;

const AI_REASON: Record<string, string> = {
  no_key: "No AI key is configured on this server.",
  timeout: "The AI model took too long to respond.",
  provider_error: "The AI service returned an error.",
  bad_output: "The AI output could not be verified against your message and was ignored.",
};

export function SourceText({ status }: { status: AiStatus }) {
  switch (status.state) {
    case "pending":
      return (
        <span className="inline-flex items-center gap-1.5 text-cobalt">
          <IconSpinner width={13} height={13} /> Checking with AI…
        </span>
      );
    case "used":
      return <span className="text-cobalt font-medium">AI + rules</span>;
    case "disabled":
      return <span className="text-slate">Offline rules</span>;
    case "unavailable":
    case "rate_limited":
    case "error":
      return <span className="text-bronze">Offline fallback</span>;
  }
}

function SourceLine({ status }: { status: AiStatus }) {
  const base = "mt-4 flex items-start gap-2 border-t border-rule pt-3 text-xs text-slate";
  switch (status.state) {
    case "pending":
      return (
        <p className={base}>
          <IconSpinner width={14} height={14} className="mt-0.5 shrink-0 text-cobalt" />
          <span>Offline result shown below. Waiting for the AI model to check for extra evidence…</span>
        </p>
      );
    case "used":
      return (
        <p className={base}>
          <IconInfo width={14} height={14} className="mt-0.5 shrink-0 text-cobalt" />
          <span>
            <strong className="text-ink">AI-assisted analysis.</strong> Rules set the minimum risk. The model may add verified evidence or raise the level, never lower it.
          </span>
        </p>
      );
    case "disabled":
      return (
        <p className={base}>
          <IconOffline width={14} height={14} className="mt-0.5 shrink-0 text-stone" />
          <span>
            <strong className="text-ink">Offline analysis.</strong> AI is turned off, so your message stayed on this device.
          </span>
        </p>
      );
    case "unavailable":
      return (
        <p className={base}>
          <IconOffline width={14} height={14} className="mt-0.5 shrink-0 text-bronze" />
          <span>
            <strong className="text-ink">Offline analysis.</strong> {AI_REASON[status.reason]} Results below come from built-in rules.
          </span>
        </p>
      );
    case "rate_limited":
      return (
        <p className={base}>
          <IconOffline width={14} height={14} className="mt-0.5 shrink-0 text-bronze" />
          <span>
            <strong className="text-ink">Offline analysis.</strong> Rate limit reached — try again in about {status.retry}s. Built-in rule results are complete.
          </span>
        </p>
      );
    case "error":
      return (
        <p className={base}>
          <IconOffline width={14} height={14} className="mt-0.5 shrink-0 text-bronze" />
          <span>
            <strong className="text-ink">Offline analysis.</strong> Could not reach the AI service. Built-in rule results are complete.
          </span>
        </p>
      );
  }
}

export function Verdict({ result, status }: { result: AnalysisResult; status: AiStatus }) {
  const a = result.assessment;
  const L = LEVEL[a.level];
  const barPct = Math.min(100, Math.round((a.score / 100) * 100));

  return (
    <div className={`border-l-[3px] ${L.rule} ${L.bg} py-5 pl-5 pr-4`}>
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h2 className={`font-editorial flex items-center gap-2.5 text-3xl font-semibold leading-tight sm:text-[2.4rem] ${L.text}`}>
            <L.Icon width={26} height={26} className="shrink-0" />
            {L.word}
          </h2>
          <p className="mt-2 max-w-[54ch] text-base text-ink">{L.line}</p>
        </div>
        <div className="text-right">
          <p className="font-editorial text-4xl font-semibold leading-none text-ink tabular-nums">{a.score}</p>
          <p className="mt-1 text-xs text-stone">points</p>
        </div>
      </div>

      {/* Minimal hairline scale bar */}
      <div className="mt-5">
        <div className="relative h-[5px] w-full bg-rule">
          <div className={`h-full ${L.bar} transition-all duration-500`} style={{ width: `${Math.max(3, barPct)}%` }} />
          <span
            className="absolute -top-1 h-[13px] w-px bg-ink/45"
            style={{ left: `${RISK_CONFIG.mediumMin}%` }}
            title={`Medium threshold (${RISK_CONFIG.mediumMin})`}
          />
          <span
            className="absolute -top-1 h-[13px] w-px bg-ink/70"
            style={{ left: `${RISK_CONFIG.highMin}%` }}
            title={`High threshold (${RISK_CONFIG.highMin})`}
          />
        </div>
        <div className="mono mt-1.5 flex justify-between text-[10.5px] text-stone">
          <span>0</span>
          <span>Med {RISK_CONFIG.mediumMin}</span>
          <span>High {RISK_CONFIG.highMin}+ (2 signals)</span>
          <span>100+</span>
        </div>
      </div>

      {a.level === "low" && (
        <p className="mt-3 text-sm text-slate">
          This is not a guarantee. When a message asks you to act, verify using the official app, website, or number printed on your card or bill.
        </p>
      )}
      {result.levelSource === "ai" && (
        <p className="mt-2 text-xs font-medium text-cobalt">
          Raised above the rules-only minimum by the AI model.
        </p>
      )}
      <SourceLine status={status} />
    </div>
  );
}

function excerpt(text: string, spans: { start: number; end: number }[]): string {
  const s = spans[0];
  if (!s) return "";
  const t = text.slice(s.start, s.end).replace(/\s+/g, " ");
  return t.length > 72 ? t.slice(0, 69) + "…" : t;
}

export function Reasons({ result }: { result: AnalysisResult }) {
  const { hover, setHover } = useHover();
  const a = result.assessment;

  if (a.level === "low" && a.reasons.length === 0) {
    return (
      <div className="pt-2">
        <h3 className="font-editorial text-xl font-medium text-ink">What was checked</h3>
        <ul className="mt-3 divide-y divide-rule border-y border-rule text-sm text-slate">
          {a.checked.map((c) => (
            <li key={c} className="flex items-start gap-2.5 py-2.5">
              <IconCheck width={15} height={15} className="mt-0.5 shrink-0 text-pine" />
              <span>{c}</span>
            </li>
          ))}
        </ul>
        <Advisory result={result} />
      </div>
    );
  }

  return (
    <div className="pt-2">
      <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-ink">
        <h3 className="font-editorial text-xl font-medium text-ink">Why this rating</h3>
        <span className="text-xs text-stone">{a.reasons.length} signal{a.reasons.length === 1 ? "" : "s"}</span>
      </div>
      <ol className="divide-y divide-rule border-b border-rule">
        {a.reasons.map((r, i) => {
          const key = `rule:${r.id}`;
          const on = hover === key;
          return (
            <li
              key={r.id}
              tabIndex={0}
              {...hoverProps(setHover, key)}
              className={`grid grid-cols-[1.5rem_1fr_auto] gap-x-3 py-4 transition-colors ${
                on ? "bg-paper2 px-2 -mx-2" : ""
              }`}
            >
              <span className="mono pt-0.5 text-xs font-semibold text-stone" aria-label={`Reason ${i + 1}`}>
                {i + 1}.
              </span>
              <div className="min-w-0">
                <p className="font-semibold leading-snug text-ink">{r.title}</p>
                <p className="mt-0.5 text-sm text-slate">{r.why}</p>
                {r.spans.length > 0 && (
                  <p className="mt-1.5 text-xs text-stone">
                    Quoted: <span className="italic text-ink">“{excerpt(result.text, r.spans)}”</span>
                  </p>
                )}
              </div>
              <span className="mono pt-0.5 text-xs font-semibold text-crimson whitespace-nowrap">
                +{r.points}
              </span>
            </li>
          );
        })}
      </ol>
      <Advisory result={result} />
    </div>
  );
}

function Advisory({ result }: { result: AnalysisResult }) {
  if (!result.assessment.advisory.length) return null;
  return (
    <p className="mt-4 flex gap-2 border-l-2 border-rule-strong pl-3 text-xs leading-relaxed text-slate">
      <IconInfo width={14} height={14} className="mt-0.5 shrink-0 text-stone" />
      <span>
        Contains safety wording such as “do not share your OTP”. Genuine banks use it, and scammers copy it — so Pehchaan ignores it and never lets it lower a risky rating.
      </span>
    </p>
  );
}

// ---------- Highlighted message ----------

interface Piece {
  a: number;
  b: number;
  entity?: Entity;
  reasons: number[];
  advisory: boolean;
  supFor: number[];
}

function buildPieces(result: AnalysisResult): Piece[] {
  const len = result.text.length;
  const cuts = new Set<number>([0, len]);
  const add = (s: { start: number; end: number }) => {
    cuts.add(Math.max(0, Math.min(len, s.start)));
    cuts.add(Math.max(0, Math.min(len, s.end)));
  };
  result.entities.forEach((e) => e.spans.forEach(add));
  result.assessment.reasons.forEach((r) => r.spans.forEach(add));
  result.assessment.advisory.forEach(add);
  const pts = [...cuts].sort((x, y) => x - y);
  const pieces: Piece[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (b <= a) continue;
    const entity = result.entities.find((e) => e.spans.some((s) => s.start <= a && s.end >= b));
    const reasons: number[] = [];
    const supFor: number[] = [];
    result.assessment.reasons.forEach((r, idx) => {
      if (r.spans.some((s) => s.start <= a && s.end >= b)) reasons.push(idx);
      if (r.spans.some((s) => s.end === b)) supFor.push(idx);
    });
    const advisory = result.assessment.advisory.some((s) => s.start <= a && s.end >= b);
    pieces.push({ a, b, entity, reasons, advisory, supFor });
  }
  return pieces;
}

export function MessageView({ result, playKey }: { result: AnalysisResult; playKey: number }) {
  const { hover, setHover } = useHover();
  const pieces = useMemo(() => buildPieces(result), [result]);
  const level: Level = result.assessment.level;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-ink">
        <h3 className="font-editorial text-xl font-medium text-ink">Inspected message</h3>
        <span className="text-xs text-stone">Plain text only — links disabled</span>
      </div>

      <div
        key={playKey}
        lang={result.script === "devanagari" ? "hi" : undefined}
        className={`relative mt-4 overflow-hidden border border-rule bg-sheet p-5 text-[1.06rem] leading-[2] text-ink ${result.script !== "latin" ? "deva" : ""}`}
      >
        <div className="scan-line" style={{ ["--scan-h" as string]: "220px" }} aria-hidden="true" />
        <p className="whitespace-pre-wrap break-words">
          {pieces.map((p, i) => {
            const txt = result.text.slice(p.a, p.b);
            const marked = p.entity || p.reasons.length || p.advisory;
            if (!marked) return <span key={i}>{txt}</span>;
            const eKey = p.entity ? entityHoverKey(p.entity) : null;
            const rKeys = p.reasons.map((ri) => `rule:${result.assessment.reasons[ri].id}`);
            const on = (eKey && hover === eKey) || rKeys.includes(hover ?? "");
            const cls = [
              "cursor-pointer transition-colors",
              p.entity ? (["bank", "government", "courier", "payment_app"].includes(p.entity.kind) ? "hl-org" : "hl-entity") : "",
              p.reasons.length ? `hl-rule-${level}` : "",
              !p.reasons.length && !p.entity && p.advisory ? "hl-ignored" : "",
              on ? "hl-active" : "",
            ].join(" ");
            const k = eKey ?? rKeys[0] ?? null;
            return (
              <span
                key={i}
                className={cls}
                onMouseEnter={() => k && setHover(k)}
                onMouseLeave={() => setHover(null)}
                onClick={() => k && setHover(hover === k ? null : k)}
              >
                {txt}
                {p.supFor.map((ri) => (
                  <sup key={ri} className="mono ml-0.5 text-[0.65em] font-semibold text-ink">
                    {ri + 1}
                  </sup>
                ))}
              </span>
            );
          })}
        </p>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-stone">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-3 bg-[#e8efff] border-b border-cobalt" aria-hidden="true" />
          Identifier
        </span>
        {level !== "low" && (
          <span className="flex items-center gap-1.5">
            <span
              className={`inline-block h-2.5 w-3 border-b ${
                level === "high" ? "bg-[#fde8ec] border-crimson" : "bg-[#fcf3cf] border-bronze"
              }`}
              aria-hidden="true"
            />
            Flagged phrase
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0 w-3 border-b border-dotted border-stone" aria-hidden="true" />
          Claimed org / ignored advice
        </span>
      </div>
    </div>
  );
}

// ---------- Identifiers ----------

function hitText(e: Entity, result: AnalysisResult): string | null {
  const hit = result.matches.entityHits[e.id];
  if (!hit) return null;
  const byCat = new Map<string, string[]>();
  hit.reportIds.forEach((id, i) => {
    const c = hit.categories[i].toLowerCase();
    byCat.set(c, [...(byCat.get(c) ?? []), id]);
  });
  const parts = [...byCat].map(([c, ids]) => `${c}: ${ids.join(", ")}`).join("; ");
  const n = hit.reportIds.length;
  return `Appeared in ${n} sample report${n === 1 ? "" : "s"} (${parts})`;
}

export function Identifiers({ result }: { result: AnalysisResult }) {
  const { hover, setHover } = useHover();
  const groups = (["contact", "financial", "web", "organisation", "details"] as EntityGroup[])
    .map((g) => ({ g, items: result.entities.filter((e) => KIND_META[e.kind].group === g) }))
    .filter((x) => x.items.length);
  const main = groups.filter((x) => x.g !== "details");
  const details = groups.find((x) => x.g === "details");

  const row = (e: Entity) => {
    const key = entityHoverKey(e);
    const hit = hitText(e, result);
    const org = KIND_META[e.kind].group === "organisation";
    return (
      <li
        key={e.id}
        tabIndex={0}
        {...hoverProps(setHover, key)}
        className={`grid gap-x-4 gap-y-0.5 py-2.5 sm:grid-cols-[9rem_1fr] transition-colors ${
          hover === key ? "bg-paper2 px-2 -mx-2" : ""
        }`}
      >
        <span className="text-xs text-stone pt-0.5">
          {KIND_META[e.kind].label}
          {e.source === "ai" && <span className="ml-1.5 text-cobalt">(AI)</span>}
        </span>
        <div className="min-w-0">
          <p className={`${org ? "font-medium" : "mono font-medium"} break-all text-sm text-ink`}>
            {org ? e.value : defangText(e.kind, e.display)}
          </p>
          {org && (
            <p className="text-xs text-stone">A name alone does not prove who sent the message.</p>
          )}
          {hit && <p className="mt-0.5 text-xs font-medium text-cobalt">{hit}</p>}
        </div>
      </li>
    );
  };

  return (
    <div className="pt-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-ink">
        <h3 className="font-editorial text-xl font-medium text-ink">Identifiers extracted</h3>
        <span className="text-xs text-stone">Links defanged with [.]</span>
      </div>

      {main.length === 0 ? (
        <p className="py-4 text-sm text-slate">
          No phone numbers, payment IDs, links, or organisation names were found. The rating comes from wording alone.
        </p>
      ) : (
        <div className="divide-y divide-rule-strong/60">
          {main.map(({ g, items }) => (
            <section key={g} className="py-2">
              <h4 className="py-1 text-[11px] font-semibold uppercase tracking-wider text-stone">
                {GROUP_LABEL[g]}
              </h4>
              <ul className="divide-y divide-rule">{items.map(row)}</ul>
            </section>
          ))}
        </div>
      )}

      {details && (
        <details className="mt-2 border-t border-rule pt-2">
          <summary className="flex min-h-10 cursor-pointer items-center justify-between text-sm font-medium text-slate hover:text-ink">
            <span>Other details ({details.items.length})</span>
            <span className="text-xs text-stone">amounts, dates, OTPs</span>
          </summary>
          <ul className="divide-y divide-rule border-t border-rule">{details.items.map(row)}</ul>
        </details>
      )}
    </div>
  );
}

export function AiNotes({ result }: { result: AnalysisResult }) {
  const ai = result.ai;
  if (!ai) return null;
  return (
    <div className="border-l-2 border-cobalt pl-4 py-1">
      <h3 className="font-editorial text-lg font-medium text-ink">Model notes</h3>
      <p className="text-xs text-stone">Every quote and identifier was verified against your message.</p>
      {ai.scamType && ai.scamType.toLowerCase() !== "none" && (
        <p className="mt-2 text-sm text-slate">
          Pattern: <strong className="text-ink">{ai.scamType}</strong>
        </p>
      )}
      {ai.reasoning && <p className="mt-1 text-sm leading-relaxed text-ink">{ai.reasoning}</p>}
      {ai.signals.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-slate">
          {ai.signals.map((s, i) => (
            <li key={i}>
              <span className="font-medium text-ink">{s.label}:</span>{" "}
              <span className="italic">“{s.quote}”</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
