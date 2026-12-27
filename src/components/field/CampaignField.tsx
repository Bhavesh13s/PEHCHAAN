"use client";

import { useMemo, useState } from "react";
import { NEW_ID, buildField, type FieldThread } from "@/lib/field";
import { defangText, formatPct } from "@/lib/format";
import { preparedSeeds } from "@/lib/match";
import type { AnalysisResult, Level } from "@/lib/types";
import { hoverProps, useHover } from "../hover";

interface Pos {
  x: number;
  y: number;
}

const NODE_POS: Record<string, Pos> = {
  // Electricity (left-upper arc)
  "R-101": { x: 108, y: 120 },
  "R-102": { x: 222, y: 84 },
  "R-103": { x: 122, y: 212 },
  "R-104": { x: 244, y: 192 },
  // KYC & APK (right-upper arc)
  "R-105": { x: 642, y: 92 },
  "R-106": { x: 768, y: 132 },
  "R-107": { x: 690, y: 214 },
  // Courier (right-lower)
  "R-108": { x: 632, y: 332 },
  "R-109": { x: 758, y: 338 },
  // Singletons (lower arc)
  "R-110": { x: 132, y: 336 },
  "R-111": { x: 288, y: 348 },
  "R-112": { x: 452, y: 356 },
};

const GROUP_LABELS: { label: string; x: number; y: number }[] = [
  { label: "ELECTRICITY", x: 176, y: 42 },
  { label: "KYC & APK", x: 702, y: 42 },
  { label: "COURIER", x: 696, y: 286 },
  { label: "LOTTERY", x: 132, y: 294 },
  { label: "JOB OFFER", x: 288, y: 306 },
  { label: "INVESTMENT", x: 452, y: 314 },
];

const YOU_IDLE: Pos = { x: 438, y: 168 };

const LEVEL_HEX: Record<Level, string> = {
  high: "#9f1239",
  medium: "#854d0e",
  low: "#065f46",
};

/** Smooth gentle cubic-bezier curve between two points. */
function curveBetween(a: Pos, b: Pos, bend = 0.14): { d: string; mid: Pos } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const off = Math.min(44, len * bend);
  const cx = (a.x + b.x) / 2 + nx * off;
  const cy = (a.y + b.y) / 2 + ny * off;
  return {
    d: `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`,
    mid: {
      x: 0.25 * a.x + 0.5 * cx + 0.25 * b.x,
      y: 0.25 * a.y + 0.5 * cy + 0.25 * b.y,
    },
  };
}

function edgeText(th: FieldThread): string {
  const raw = th.label.replace(/^Shares\s+/i, "");
  return raw.length > 26 ? `${raw.slice(0, 24)}…` : raw;
}

interface Props {
  result: AnalysisResult | null;
  playKey: number;
  onSelectMatch?: (reportId: string) => void;
}

export default function CampaignField({ result, playKey, onSelectMatch }: Props) {
  const { hover, setHover } = useHover();
  const field = useMemo(() => buildField(result), [result]);
  const seeds = useMemo(() => preparedSeeds(), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const seedMap = useMemo(() => {
    const m = new Map<string, (typeof seeds)[number]>();
    for (const s of seeds) m.set(s.report.id, s);
    return m;
  }, [seeds]);

  const youPos = useMemo<Pos>(() => {
    if (!result) return YOU_IDLE;
    const items = [...result.matches.linked, ...result.matches.similar];
    if (!items.length) return { x: 438, y: 170 };
    let sx = 0;
    let sy = 0;
    let wsum = 0;
    for (const m of items) {
      const p = NODE_POS[m.reportId];
      if (!p) continue;
      const w = m.tier === "linked" ? 1 : 0.7;
      sx += p.x * w;
      sy += p.y * w;
      wsum += w;
    }
    if (!wsum) return YOU_IDLE;
    const cx = sx / wsum;
    const cy = sy / wsum;
    return {
      x: cx + (438 - cx) * 0.52,
      y: cy + (182 - cy) * 0.32,
    };
  }, [result]);

  const linkedIds = useMemo(() => new Set(result?.matches.linked.map((m) => m.reportId) ?? []), [result]);
  const similarIds = useMemo(() => new Set(result?.matches.similar.map((m) => m.reportId) ?? []), [result]);

  const inspectedId = hover?.startsWith("report:") ? hover.slice(7) : selectedId;
  const inspected = inspectedId ? seedMap.get(inspectedId) : null;
  const inspectedMatch = useMemo(() => {
    if (!result || !inspectedId) return null;
    return (
      result.matches.linked.find((m) => m.reportId === inspectedId) ??
      result.matches.similar.find((m) => m.reportId === inspectedId) ??
      null
    );
  }, [result, inspectedId]);

  const seedThreads = useMemo(() => field.threads.filter((t) => t.role === "seed"), [field]);
  const heldThreads = useMemo(() => field.threads.filter((t) => t.role === "held"), [field]);
  const snapThreads = useMemo(() => field.threads.filter((t) => t.role === "snap"), [field]);

  const posOf = (id: string): Pos => (id === NEW_ID ? youPos : NODE_POS[id] ?? YOU_IDLE);
  const youHex = result ? LEVEL_HEX[result.assessment.level] : "#161618";

  return (
    <figure className="min-w-0 flex h-full flex-col bg-sheet border border-rule">
      {/* Quiet top caption */}
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule px-5 py-3">
        <div>
          <span className="font-editorial text-lg font-medium text-ink">Campaign threads</span>
          <span className="ml-2.5 text-xs text-stone">
            {field.nodes.length} fictional sample reports
          </span>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-slate">
          <span className="flex items-center gap-1.5">
            <svg width="18" height="6" aria-hidden="true">
              <line x1="0" y1="3" x2="18" y2="3" stroke="#1e40af" strokeWidth="1.75" />
            </svg>
            Shared identifier
          </span>
          <span className="flex items-center gap-1.5">
            <svg width="18" height="6" aria-hidden="true">
              <line x1="0" y1="3" x2="18" y2="3" stroke="#854d0e" strokeWidth="1.75" strokeDasharray="4 3" />
            </svg>
            Similar script
          </span>
        </div>
      </figcaption>

      {/* Open drafting SVG — zero rectangle clutter */}
      <div className="relative flex-1 min-w-0 overflow-x-auto bg-sheet min-h-[290px] sm:min-h-[360px]">
        <svg
          key={playKey}
          viewBox="0 0 880 410"
          className="min-w-[520px] h-full w-full select-none"
          role="img"
          aria-label={field.summary}
        >
          {/* Very faint horizontal editorial guide lines */}
          <line x1="36" y1="262" x2="844" y2="262" stroke="#f0ede6" strokeWidth="1" />
          <line x1="438" y1="34" x2="438" y2="254" stroke="#f3f0ea" strokeWidth="1" strokeDasharray="2 6" />

          {/* Clean typographic region labels (no boxes!) */}
          {GROUP_LABELS.map((g) => (
            <text
              key={g.label}
              x={g.x}
              y={g.y}
              textAnchor="middle"
              fill="#8b857b"
              fontSize="12"
              fontWeight="600"
              letterSpacing="1.6"
            >
              {g.label}
            </text>
          ))}

          {/* Base curved threads between sample reports */}
          {seedThreads.map((th, idx) => {
            const a = posOf(th.a);
            const b = posOf(th.b);
            const { d } = curveBetween(a, b, idx % 2 === 0 ? 0.14 : -0.14);
            const active =
              hover === `report:${th.a}` ||
              hover === `report:${th.b}` ||
              (hover?.startsWith("key:") && th.keys.includes(hover.slice(4)));
            const dim = Boolean(result) && !active;
            return (
              <path
                key={th.id}
                d={d}
                fill="none"
                stroke={active ? (th.kind === "identifier" ? "#1e40af" : "#854d0e") : "#d8d2c6"}
                strokeWidth={active ? 1.8 : 1.05}
                strokeDasharray={th.kind === "script" ? "4 4" : undefined}
                opacity={active ? 0.95 : dim ? 0.55 : 0.85}
              />
            );
          })}

          {/* Snapped swapped-identifier ghost curves */}
          {snapThreads.slice(0, 4).map((th) => {
            const a = posOf(th.a);
            const b = posOf(th.b);
            const { d } = curveBetween(a, b, -0.24);
            return (
              <path
                key={th.id}
                d={d}
                fill="none"
                stroke="#9f1239"
                strokeWidth="1"
                strokeDasharray="2 5"
                className="edge-snap"
              />
            );
          })}

          {/* Active held curved threads from current message */}
          {heldThreads.map((th, i) => {
            const a = posOf(th.a);
            const b = posOf(th.b);
            const isId = th.kind === "identifier";
            const { d, mid } = curveBetween(a, b, i % 2 === 0 ? 0.12 : -0.12);
            const label = isId ? edgeText(th) : ""; // legend and dashes already say "similar"
            const active = hover === `report:${th.b}` || (hover?.startsWith("key:") && th.keys.includes(hover.slice(4)));
            const halfW = Math.min(label.length * 4.0 + 12, 114);
            return (
              <g key={th.id} opacity={hover && !active && hover.startsWith("report:") ? 0.5 : 1}>
                <path
                  d={d}
                  fill="none"
                  stroke={isId ? "#1e40af" : "#854d0e"}
                  strokeWidth={active ? 2.6 : 1.85}
                  strokeDasharray={isId ? undefined : "6 4"}
                  className={isId ? undefined : "edge-draw"}
                />
                {isId && i < 3 && (
                  <g transform={`translate(${mid.x}, ${mid.y})`}>
                    <rect
                      x={-halfW}
                      y={-11}
                      width={halfW * 2}
                      height={22}
                      fill="#ffffff"
                      stroke={isId ? "#c7d7fe" : "#e7d39c"}
                      strokeWidth="1"
                    />
                    <text
                      textAnchor="middle"
                      y="4"
                      fill={isId ? "#1e40af" : "#854d0e"}
                      fontSize="12"
                      fontWeight="600"
                      className="mono"
                    >
                      {label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Minimal circular report nodes */}
          {field.nodes.map((node) => {
            const p = NODE_POS[node.id];
            if (!p) return null;
            const isLinked = linkedIds.has(node.id);
            const isSimilar = similarIds.has(node.id);
            const isMatch = isLinked || isSimilar;
            const key = `report:${node.id}`;
            const isHovered =
              hover === key ||
              selectedId === node.id ||
              (hover?.startsWith("key:") && node.keys.includes(hover.slice(4)));
            const dim = Boolean(result) && !isMatch && !isHovered;

            const fill = isLinked
              ? "#1e40af"
              : isSimilar
                ? "#854d0e"
                : isHovered
                  ? "#161618"
                  : "#ffffff";
            const stroke = isLinked
              ? "#1e40af"
              : isSimilar
                ? "#854d0e"
                : isHovered
                  ? "#161618"
                  : "#8f897e";

            return (
              <g
                key={node.id}
                transform={`translate(${p.x}, ${p.y})`}
                opacity={dim ? 0.6 : 1}
                style={{ cursor: "pointer", transition: "opacity 220ms ease" }}
                role="button"
                tabIndex={0}
                aria-label={`${node.label}. Click to inspect sample report.`}
                onClick={() => {
                  setSelectedId(selectedId === node.id ? null : node.id);
                  if (isMatch && onSelectMatch) onSelectMatch(node.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId(selectedId === node.id ? null : node.id);
                    if (isMatch && onSelectMatch) onSelectMatch(node.id);
                  }
                }}
                {...hoverProps(setHover, key)}
              >
                {/* Invisible generous hit target */}
                <circle r={24} fill="transparent" />
                {isHovered && (
                  <circle r={13} fill="none" stroke={stroke} strokeWidth="1" opacity="0.4" />
                )}
                <circle r={isMatch || isHovered ? 7.5 : 5.5} fill={fill} stroke={stroke} strokeWidth="1.6" />
                <text
                  y={21}
                  textAnchor="middle"
                  fill={isMatch || isHovered ? "#161618" : "#5e5951"}
                  fontSize="13"
                  fontWeight={isMatch || isHovered ? "700" : "500"}
                  className="mono"
                >
                  {node.id}
                </text>
              </g>
            );
          })}

          {/* Current message diamond anchor */}
          {result && (
            <g
              transform={`translate(${youPos.x}, ${youPos.y})`}
              style={{ transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)" }}
            >
              <circle r={16} fill="#ffffff" />
              <rect
                x={-8.5}
                y={-8.5}
                width={17}
                height={17}
                transform="rotate(45)"
                fill={youHex}
                stroke="#ffffff"
                strokeWidth="2"
              />
              <rect
                x={-60}
                y={-37}
                width={120}
                height={22}
                fill="#161618"
              />
              <text
                textAnchor="middle"
                y={-22}
                fill="#faf9f5"
                fontSize="12"
                fontWeight="600"
                letterSpacing="0.8"
              >
                THIS MESSAGE
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Single quiet footnote below drawing */}
      <div className="border-t border-rule bg-paper/60 px-5 py-3 text-xs leading-relaxed">
        {inspected ? (
          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-ink">
                <span className="mono font-semibold">{inspected.report.id}</span>
                <span className="mx-1.5 text-stone">·</span>
                <span className="font-semibold">{inspected.report.title}</span>
                <span className="ml-2 text-stone">({inspected.report.categoryLabel}, fictional)</span>
              </p>
              {inspectedMatch && (
                <span className={`text-[11px] font-semibold ${inspectedMatch.tier === "linked" ? "text-cobalt" : "text-bronze"}`}>
                  {inspectedMatch.tier === "linked"
                    ? "Linked by shared identifier"
                    : `Similar script · ${formatPct(inspectedMatch.textSim)} wording`}
                </span>
              )}
            </div>
            <p className="line-clamp-2 text-slate">{inspected.report.text}</p>
            {inspected.p.entities.some((e) => e.key) && (
              <p className="mono text-[11px] text-cobalt">
                {inspected.p.entities
                  .filter((e) => e.key)
                  .slice(0, 4)
                  .map((e) => defangText(e.kind, e.display))
                  .join("  ·  ")}
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-slate" aria-live="polite">{field.summary}</p>
            <span className="text-[11px] text-stone shrink-0">Hover any dot to read the report</span>
          </div>
        )}
      </div>

      {/* Screen-reader text equivalent */}
      <ul className="sr-only-list" aria-label="Sample reports and links between them">
        {field.nodes.map((n) => (
          <li key={n.id}>
            {n.label}
            {field.threads
              .filter((t) => t.role !== "snap" && (t.a === n.id || t.b === n.id))
              .map((t) => ` ${t.kind === "identifier" ? "shares an identifier" : "has a similar script"} with ${t.a === n.id ? t.b : t.a}.`)
              .join("")}
          </li>
        ))}
      </ul>
    </figure>
  );
}
