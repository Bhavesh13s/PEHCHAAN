"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { analyze } from "@/lib/analyze";
import { RISK_CONFIG } from "@/lib/config";
import { AnalyzeResponseSchema } from "@/lib/schema";
import { SAMPLE_MESSAGES } from "@/lib/seeds";
import type { AnalysisResult } from "@/lib/types";
import CampaignMatch from "./CampaignMatch";
import DamageControl from "./DamageControl";
import { AiNotes, Identifiers, MessageView, Reasons, SourceText, Verdict, type AiStatus } from "./Evidence";
import CampaignField from "./field/CampaignField";
import { HoverProvider } from "./hover";
import { IconInfo, IconSpinner } from "./icons";

const MAX = RISK_CONFIG.maxTextLength;
type Tab = "evidence" | "campaign" | "damage";

export default function Workbench() {
  const [text, setText] = useState("");
  const [useAi, setUseAi] = useState(true);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatus>({ state: "disabled" });
  const [playKey, setPlayKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("evidence");
  const [selectedReport, setSelectedReport] = useState<string | null>(null);
  const token = useRef(0);
  const resultsRef = useRef<HTMLElement>(null);
  const abort = useRef<AbortController | null>(null);

  const tooLong = text.length > MAX;

  useEffect(() => () => abort.current?.abort(), []);

  const runWithText = useCallback(async (raw: string) => {
    if (!raw.trim()) {
      setNotice("Paste a message first, or choose a sample below.");
      return;
    }
    if (raw.length > MAX) return;
    setNotice(null);
    abort.current?.abort();
    const my = ++token.current;

    const offline = analyze(raw);
    setResult(offline);
    setSelectedReport(offline.matches.linked[0]?.reportId ?? offline.matches.similar[0]?.reportId ?? null);
    setTab("evidence");
    setPlayKey((k) => k + 1);
    setAiStatus(useAi ? { state: "pending" } : { state: "disabled" });

    window.setTimeout(() => {
      resultsRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    }, window.matchMedia("(min-width: 1024px)").matches ? 650 : 60); // brief pause for the thread transition without feeling sluggish

    if (!useAi) return;

    const ctrl = new AbortController();
    abort.current = ctrl;
    const timer = window.setTimeout(() => ctrl.abort(), 20000);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: raw }),
        signal: ctrl.signal,
        cache: "no-store",
      });
      const parsed = AnalyzeResponseSchema.safeParse(await res.json().catch(() => null));
      if (my !== token.current) return;
      if (!parsed.success) return setAiStatus({ state: "error" });
      const body = parsed.data;
      if (body.status === "ok") {
        setResult(analyze(raw, body.advice));
        setAiStatus({ state: "used" });
      } else if (body.status === "unavailable") setAiStatus({ state: "unavailable", reason: body.reason });
      else if (body.status === "rate_limited") setAiStatus({ state: "rate_limited", retry: body.retryAfterSeconds });
      else setAiStatus({ state: "error" });
    } catch {
      if (my === token.current) setAiStatus({ state: "error" });
    } finally {
      window.clearTimeout(timer);
    }
  }, [useAi]);

  const run = () => {
    void runWithText(text);
  };

  const clear = () => {
    abort.current?.abort();
    token.current++;
    setText("");
    setResult(null);
    setNotice(null);
    setAiStatus({ state: "disabled" });
    setSelectedReport(null);
    setPlayKey((k) => k + 1);
  };

  const jumpToReport = (reportId: string) => {
    setSelectedReport(reportId);
    setTab("campaign");
    window.setTimeout(() => {
      resultsRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    }, 40);
  };

  const idCount = result
    ? result.entities.filter(
        (e) =>
          e.kind !== "amount" &&
          e.kind !== "date" &&
          e.kind !== "deadline" &&
          e.kind !== "order" &&
          e.kind !== "otp",
      ).length
    : 0;
  const linkedCount = result?.matches.linked.length ?? 0;
  const similarCount = result?.matches.similar.length ?? 0;

  return (
    <HoverProvider>
      <div className="min-h-screen flex flex-col">
        {/* QUIET EDITORIAL MASTHEAD */}
        <header className="border-b border-rule bg-paper">
          <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
            <div className="flex items-baseline gap-3">
              <span className="font-editorial text-2xl font-semibold tracking-tight text-ink">
                Pehchaan
              </span>
              <span lang="hi" className="deva text-sm text-stone">
                पहचान
              </span>
              <span className="hidden text-xs text-stone sm:inline">
                — Scam evidence analyzer
              </span>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={useAi}
              onClick={() => setUseAi((v) => !v)}
              className="inline-flex min-h-9 items-center gap-2 text-xs font-medium text-slate hover:text-ink"
              title={
                useAi
                  ? "Text is also sent to Google Gemini or Groq when a server key is set (nothing stored)."
                  : "Everything runs locally inside your browser."
              }
            >
              <span
                className={`relative inline-block h-4 w-7 rounded-full transition-colors ${
                  useAi ? "bg-cobalt" : "bg-rule-strong"
                }`}
                aria-hidden="true"
              >
                <span
                  className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-transform ${
                    useAi ? "left-3.5" : "left-0.5"
                  }`}
                />
              </span>
              <span>{useAi ? "Use AI when available" : "Offline only"}</span>
            </button>
          </div>
        </header>

        <main className="flex-1">
          {/* OPEN WORKSPACE ABOVE THE FOLD */}
          <section
            className="mx-auto max-w-[1360px] px-5 pb-10 pt-8 sm:px-8 lg:px-10 lg:pb-14 lg:pt-10"
            aria-label="Analyze a message"
          >
            <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:items-start [&>*]:min-w-0">
              {/* Left: Editorial Headline + Clean Input */}
              <div>
                <h1 className="font-editorial text-[2.45rem] font-medium leading-[1.08] tracking-[-0.02em] text-ink sm:text-[3.1rem]">
                  New number, new UPI ID.{" "}
                  <em className="italic text-cobalt">Same script.</em>
                </h1>
                <p className="mt-3.5 max-w-[46ch] text-[0.98rem] leading-relaxed text-slate">
                  Paste an SMS, WhatsApp text, or email. Pehchaan pulls out every identifier, explains each risk signal, and checks whether the wording matches past sample reports.
                </p>

                <form
                  className="mt-7"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run();
                  }}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <label htmlFor="msg" className="text-xs font-semibold uppercase tracking-wider text-ink">
                      Message to inspect
                    </label>
                    <span className="mono text-[11px] text-stone">
                      {text.length.toLocaleString()} / {MAX.toLocaleString()}
                    </span>
                  </div>

                  <textarea
                    id="msg"
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      if (notice) setNotice(null);
                    }}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                        e.preventDefault();
                        run();
                      }
                    }}
                    rows={5}
                    spellCheck={false}
                    autoComplete="off"
                    aria-invalid={tooLong || !!notice}
                    placeholder="Paste an SMS, WhatsApp message, email, or bank alert. English, Hindi, Marathi, and Hinglish work."
                    className="mt-2 block min-h-[138px] w-full resize-y border border-rule-strong bg-sheet p-4 text-[0.98rem] leading-relaxed text-ink placeholder:text-stone/75 focus:border-ink focus:outline-none"
                  />

                  {(tooLong || notice) && (
                    <p role="alert" className="mt-2 text-xs font-medium text-crimson">
                      {tooLong
                        ? `Too long (${text.length.toLocaleString()} characters). Limit is ${MAX.toLocaleString()}.`
                        : notice}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-4">
                    <button
                      type="submit"
                      disabled={tooLong}
                      className="min-h-11 bg-ink px-6 text-sm font-semibold text-paper transition-colors hover:bg-cobalt disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Analyze Evidence
                    </button>
                    <button
                      type="button"
                      onClick={clear}
                      className="min-h-11 px-2 text-sm text-slate underline decoration-rule-strong underline-offset-4 hover:text-ink hover:decoration-ink"
                    >
                      Clear
                    </button>
                    <span className="text-xs text-stone sm:ml-auto">
                      {useAi ? "Never stored or logged" : "Stays in browser"}
                    </span>
                  </div>
                </form>

                {/* Understated text-link sample picker — zero box clutter */}
                {result && (
                  <p role="status" className="mt-4 border-l-4 border-ink pl-3 font-semibold">
                    {result.assessment.level === "high" ? "High risk" : result.assessment.level === "medium" ? "Medium risk" : "No strong scam signs found"}. Details are below.
                  </p>
                )}
                <div className="mt-7 border-t border-rule pt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-stone">
                    Sample messages
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-2">
                    {SAMPLE_MESSAGES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setText(s.text);
                          setNotice(null);
                        }}
                        title={s.note}
                        className="text-sm font-medium text-ink underline decoration-rule-strong underline-offset-4 transition-colors hover:text-cobalt hover:decoration-cobalt"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right: Clean Curved-Bezier Editorial Thread Map */}
              <CampaignField result={result} playKey={playKey} onSelectMatch={jumpToReport} />
            </div>
          </section>

          {/* OPEN EDITORIAL DOSSIER RESULTS */}
          {result && (
            <section
              ref={resultsRef}
              key={playKey}
              className="dossier-in border-t-2 border-ink bg-paper2/45 scroll-mt-4"
              aria-label="Analysis results"
            >
              <div className="mx-auto max-w-[1360px] px-5 py-10 sm:px-8 lg:px-10 lg:py-12">
                {aiStatus.state === "pending" && (
                  <p className="mb-5 flex items-center gap-2 text-xs text-cobalt" aria-live="polite">
                    <IconSpinner width={13} height={13} />
                    <span>Offline rules finished. Waiting for the AI model to add verified notes…</span>
                  </p>
                )}

                {/* Open 4-column typographic summary strip (zero card boxes!) */}
                <dl className="grid grid-cols-2 gap-x-8 gap-y-4 border-b border-rule pb-6 lg:grid-cols-4">
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-stone">
                      Verdict
                    </dt>
                    <dd
                      className={`font-editorial mt-1 text-2xl font-semibold ${
                        result.assessment.level === "high"
                          ? "text-crimson"
                          : result.assessment.level === "medium"
                            ? "text-bronze"
                            : "text-pine"
                      }`}
                    >
                      {result.assessment.level === "high"
                        ? "High risk"
                        : result.assessment.level === "medium"
                          ? "Medium risk"
                          : "Low risk"}
                      <span className="mono ml-2 text-xs font-normal text-stone">
                        {result.assessment.score} pts
                      </span>
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-stone">
                      Identifiers
                    </dt>
                    <dd className="font-editorial mt-1 text-2xl font-semibold text-ink tabular-nums">
                      {idCount}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-stone">
                      Campaign match
                    </dt>
                    <dd className="mt-1">
                      <button
                        type="button"
                        onClick={() => setTab("campaign")}
                        className={`font-editorial text-2xl font-semibold underline decoration-1 underline-offset-4 ${
                          linkedCount > 0
                            ? "text-cobalt decoration-cobalt/40 hover:decoration-cobalt"
                            : similarCount > 0
                              ? "text-bronze decoration-bronze/40 hover:decoration-bronze"
                              : "text-stone decoration-transparent cursor-default"
                        }`}
                      >
                        {linkedCount > 0
                          ? `Linked (${linkedCount})`
                          : similarCount > 0
                            ? `Similar (${similarCount})`
                            : "None"}
                      </button>
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-stone">
                      Source
                    </dt>
                    <dd className="mt-2 text-sm">
                      <SourceText status={aiStatus} />
                    </dd>
                  </div>
                </dl>

                {/* Minimal underline tabs */}
                <div
                  role="tablist"
                  aria-label="Result sections"
                  className="mt-2 flex flex-wrap gap-x-7 border-b border-rule"
                >
                  {(
                    [
                      { id: "evidence", label: "Evidence & verdict" },
                      { id: "campaign", label: `Campaign match (${linkedCount + similarCount})` },
                      { id: "damage", label: "What to do now" },
                    ] as { id: Tab; label: string }[]
                  ).map((t) => {
                    const active = tab === t.id;
                    return (
                      <button
                        key={t.id}
                        role="tab"
                        type="button"
                        aria-selected={active}
                        onClick={() => setTab(t.id)}
                        className={`-mb-px min-h-12 border-b-2 text-sm font-semibold transition-colors ${
                          active
                            ? "border-ink text-ink"
                            : "border-transparent text-stone hover:text-ink"
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                {/* Active panel */}
                <div className="pt-8">
                  {tab === "evidence" && (
                    <div className="grid gap-12 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
                      <div className="space-y-9">
                        <MessageView result={result} playKey={playKey} />
                        <Identifiers result={result} />
                      </div>
                      <div className="order-first space-y-8 lg:order-none">
                        <Verdict result={result} status={aiStatus} />
                        <Reasons result={result} />
                        <AiNotes result={result} />

                        {(linkedCount > 0 || similarCount > 0) && (
                          <div className="border-t border-rule pt-5">
                            <p className="text-sm text-slate">
                              {linkedCount > 0 ? (
                                <>
                                  <strong className="text-cobalt">Linked to {linkedCount} sample report{linkedCount === 1 ? "" : "s"}</strong> by shared identifier.
                                </>
                              ) : (
                                <>
                                  <strong className="text-bronze">Similar script found in {similarCount} sample report{similarCount === 1 ? "" : "s"}</strong> despite changed identifiers.
                                </>
                              )}
                            </p>
                            <button
                              type="button"
                              onClick={() => setTab("campaign")}
                              className="mt-2 text-sm font-semibold text-ink underline decoration-ink underline-offset-4 hover:text-cobalt hover:decoration-cobalt"
                            >
                              Compare what stayed and what changed →
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {tab === "campaign" && (
                    <CampaignMatch
                      result={result}
                      selectedReportId={selectedReport}
                      onSelectReport={setSelectedReport}
                    />
                  )}

                  {tab === "damage" && <DamageControl level={result.assessment.level} />}
                </div>
              </div>
            </section>
          )}
        </main>

        {/* QUIET FOOTER */}
        <footer className="border-t border-rule bg-paper px-5 py-6 text-xs text-stone sm:px-8 lg:px-10">
          <div className="mx-auto flex max-w-[1360px] flex-wrap items-start justify-between gap-4">
            <p className="flex max-w-[74ch] items-start gap-2 leading-relaxed">
              <IconInfo width={14} height={14} className="mt-0.5 shrink-0" />
              <span>
                Pehchaan can be wrong and is not legal advice. When unsure, call your bank using the number printed on your card, or the <strong className="text-ink">1930</strong> cyber crime helpline. Sample reports are fictional. Submitted text is never stored or logged.
              </span>
            </p>
            <span className="text-[11px] text-stone">Links never fetched · Works offline</span>
          </div>
        </footer>
      </div>
    </HoverProvider>
  );
}
