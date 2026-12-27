"use client";

import { useMemo, useState } from "react";
import { MATCH_CONFIG } from "@/lib/config";
import { defangText, formatPct } from "@/lib/format";
import { preparedSeeds } from "@/lib/match";
import { KIND_META, type AnalysisResult, type MatchItem, type Seg } from "@/lib/types";
import { hoverProps, useHover } from "./hover";
import { IconLink, IconThread } from "./icons";

function reportOf(id: string) {
  return preparedSeeds().find((s) => s.report.id === id)?.report;
}

function defangByLabel(label: string, val: string): string {
  return label === "Link" ? defangText("domain", val) : val;
}

function SegText({ segs, deva }: { segs: Seg[]; deva: boolean }) {
  return (
    <p className={`whitespace-pre-wrap break-words text-[0.95rem] leading-[1.95] text-ink ${deva ? "deva" : ""}`}>
      {segs.map((s, i) => {
        if (s.idState === "same") {
          return (
            <span key={i} className="mono bg-[#e8efff] px-1 py-0.5 border-b border-cobalt text-[#172554]">
              {s.text}
            </span>
          );
        }
        if (s.idState === "swapped") {
          return (
            <span key={i} className="mono bg-[#fcf3cf] px-1 py-0.5 border-b border-dashed border-bronze text-bronze">
              {s.text}
            </span>
          );
        }
        if (s.status === "kept") {
          return (
            <span key={i} className="bg-[#e3f5ec] px-0.5 py-0.5 border-b border-pine/70 text-[#064e3b]">
              {s.text}
            </span>
          );
        }
        if (s.status === "changed") {
          return (
            <span key={i} className="text-stone underline decoration-dotted decoration-rule-strong underline-offset-4">
              {s.text}
            </span>
          );
        }
        return <span key={i}>{s.text}</span>;
      })}
    </p>
  );
}

function MatchRow({ m, selected, onSelect }: { m: MatchItem; selected: boolean; onSelect: () => void }) {
  const { hover, setHover } = useHover();
  const r = reportOf(m.reportId);
  if (!r) return null;
  const key = `report:${m.reportId}`;
  const isLinked = m.tier === "linked";
  const Icon = isLinked ? IconLink : IconThread;
  const active = selected || hover === key;

  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        {...hoverProps(setHover, key)}
        className={`block w-full border-l-2 py-3.5 pl-4 pr-3 text-left transition-colors ${
          active
            ? isLinked
              ? "border-cobalt bg-cobalt-soft/80"
              : "border-bronze bg-bronze-soft/80"
            : "border-transparent hover:bg-paper2"
        }`}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="flex items-center gap-2">
            <Icon width={15} height={15} className={isLinked ? "text-cobalt" : "text-bronze"} />
            <span className="mono text-xs font-semibold text-ink">{m.reportId}</span>
            <span className="text-sm font-semibold text-ink">{r.categoryLabel}</span>
          </span>
          <span className="text-[11px] text-stone">fictional sample</span>
        </div>

        <p className="mt-1 text-sm text-slate">{r.title}</p>

        {isLinked ? (
          <p className="mt-1.5 text-xs text-slate">
            <span className="font-semibold text-cobalt">Shares: </span>
            {m.shared.map((s, i) => (
              <span key={s.key}>
                {i > 0 && ", "}
                {KIND_META[s.kind].label.toLowerCase()}{" "}
                <span className="mono break-all text-ink">{defangText(s.kind, s.display)}</span>
              </span>
            ))}
          </p>
        ) : (
          <p className="mt-1.5 text-xs text-slate">
            <span className="font-semibold text-bronze">Signals: </span>
            {formatPct(m.textSim)} wording, {formatPct(m.tacticSim)} tactics
            {m.tacticsInCommon.length ? ` — ${m.tacticsInCommon.join("; ")}` : ""}
          </p>
        )}
      </button>
    </li>
  );
}

function StayedChanged({ result, m }: { result: AnalysisResult; m: MatchItem }) {
  const r = reportOf(m.reportId);
  const deva = result.script !== "latin";
  const oldDeva = /[\u0900-\u097F]/.test(r?.text ?? "");

  return (
    <div className="mt-10 border-t-2 border-ink pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="font-editorial text-2xl font-medium text-ink">
          What stayed and what changed{" "}
          <span className="text-base font-normal text-stone">vs. {m.reportId}</span>
        </h3>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-3 bg-[#e3f5ec] border-b border-pine/70" aria-hidden="true" />
            Same words
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-3 bg-[#e8efff] border-b border-cobalt" aria-hidden="true" />
            Same ID
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-3 bg-[#fcf3cf] border-b border-dashed border-bronze" aria-hidden="true" />
            Swapped ID
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0 w-3 border-b border-dotted border-stone" aria-hidden="true" />
            Reworded
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div className="border border-rule bg-sheet p-5">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-stone">
            Your message
          </p>
          <SegText segs={m.diff.newSegs} deva={deva} />
        </div>
        <div className="border border-rule bg-sheet p-5">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-stone">
            {m.reportId} · sample report
          </p>
          <SegText segs={m.diff.oldSegs} deva={oldDeva} />
        </div>
      </div>

      <div className="mt-6 grid gap-8 border-t border-rule pt-5 md:grid-cols-3">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-pine">Phrases kept</h4>
          {m.diff.keptPhrases.length ? (
            <ul className="mt-2 space-y-1.5 text-sm text-ink">
              {m.diff.keptPhrases.map((p) => (
                <li key={p} className="italic">“{p}”</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-stone">No phrase of three or more words kept verbatim.</p>
          )}
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-cobalt">Same on both</h4>
          {m.diff.sameIds.length ? (
            <ul className="mt-2 space-y-1.5 text-sm">
              {m.diff.sameIds.map((s, i) => (
                <li key={i} className="text-slate">
                  {s.label}:{" "}
                  <span className="mono break-all font-medium text-ink">
                    {defangByLabel(s.label, s.value)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-stone">No shared identifier — matched on script alone.</p>
          )}
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-bronze">Swapped or changed</h4>
          {m.diff.changes.length ? (
            <ul className="mt-2 space-y-2 text-sm">
              {m.diff.changes.map((c, i) => (
                <li key={i} className="leading-snug">
                  <span className="block text-xs text-stone">{c.label}</span>
                  {c.from && (
                    <span className="mono break-all text-stone line-through">
                      {defangByLabel(c.label, c.from)}
                    </span>
                  )}
                  {c.from && c.to && <span className="mx-1.5 text-stone">→</span>}
                  {c.to && (
                    <span className="mono break-all font-medium text-ink">
                      {defangByLabel(c.label, c.to)}
                    </span>
                  )}
                  {!c.to && <span className="ml-1 text-xs text-stone">(dropped)</span>}
                  {!c.from && <span className="ml-1 text-xs text-stone">(new)</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-stone">Nothing changed.</p>
          )}
        </div>
      </div>
    </div>
  );
}

interface Props {
  result: AnalysisResult;
  selectedReportId?: string | null;
  onSelectReport?: (id: string) => void;
}

export default function CampaignMatch({ result, selectedReportId, onSelectReport }: Props) {
  const { linked, similar, note } = result.matches;
  const all = useMemo(() => [...linked, ...similar], [linked, similar]);
  const [localSel, setLocalSel] = useState<string | null>(all[0]?.reportId ?? null);

  const activeId =
    selectedReportId && all.some((m) => m.reportId === selectedReportId) ? selectedReportId : localSel;
  const current = all.find((m) => m.reportId === activeId) ?? all[0] ?? null;

  const choose = (id: string) => {
    setLocalSel(id);
    onSelectReport?.(id);
  };

  return (
    <section aria-labelledby="cm-h">
      <div className="mb-6 max-w-[70ch]">
        <h3 id="cm-h" className="font-editorial text-2xl font-medium text-ink">
          Campaign match
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-slate">
          Scammers replace numbers and UPI IDs cheaply, yet reuse scripts. Matches are split into two honest tiers: <strong className="text-cobalt">Linked</strong> (shared identifier) and <strong className="text-bronze">Similar script</strong> (a lead, not proof — never a claim of the same sender).
        </p>
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        <div>
          <div className="flex items-baseline justify-between border-b border-ink pb-2">
            <h4 className="flex items-center gap-2 font-editorial text-lg font-medium text-ink">
              <IconLink width={16} height={16} className="text-cobalt" /> Linked ({linked.length})
            </h4>
            <span className="text-xs text-stone">Strong evidence</span>
          </div>
          {linked.length ? (
            <ul className="divide-y divide-rule border-b border-rule">
              {linked.map((m) => (
                <MatchRow
                  key={m.reportId}
                  m={m}
                  selected={current?.reportId === m.reportId}
                  onSelect={() => choose(m.reportId)}
                />
              ))}
            </ul>
          ) : (
            <p className="border-b border-rule py-4 text-sm text-stone">
              No sample report shares a phone number, UPI ID, account, email, or link with this message.
            </p>
          )}
        </div>

        <div>
          <div className="flex items-baseline justify-between border-b border-ink pb-2">
            <h4 className="flex items-center gap-2 font-editorial text-lg font-medium text-ink">
              <IconThread width={16} height={16} className="text-bronze" /> Similar script ({similar.length})
            </h4>
            <span className="text-xs text-stone">Lead, not proof</span>
          </div>
          {similar.length ? (
            <ul className="divide-y divide-rule border-b border-rule">
              {similar.map((m) => (
                <MatchRow
                  key={m.reportId}
                  m={m}
                  selected={current?.reportId === m.reportId}
                  onSelect={() => choose(m.reportId)}
                />
              ))}
            </ul>
          ) : (
            <p className="border-b border-rule py-4 text-sm text-stone">
              No sample report crosses both thresholds ({formatPct(MATCH_CONFIG.similarMinText)} wording and {formatPct(MATCH_CONFIG.similarMinTactics)} tactics).
            </p>
          )}
        </div>
      </div>

      {note && <p className="mt-5 border-l-2 border-rule-strong pl-3.5 text-sm text-slate">{note}</p>}
      {current && <StayedChanged result={result} m={current} />}
      <p className="mt-5 text-xs text-stone">
        Offline matching compares wording within one script only (Latin with Latin, Devanagari with Devanagari). It does not match English to Hindi or Marathi. All sample reports are fictional.
      </p>
    </section>
  );
}
