import { compare, preparedSeeds } from "./match";
import type { AnalysisResult, Entity, MatchItem } from "./types";

/**
 * Data and timeline for the campaign field. Both renderers (3D and 2D SVG) read this.
 * Every node is a sample report. Every thread is a real relationship found by the match
 * engine: a shared identifier (solid) or a similar script (dashed). Nothing is decorative.
 */
export type Vec3 = [number, number, number];

export interface FieldNode {
  id: string;
  label: string;
  categoryLabel: string;
  pos: Vec3;
  keys: string[];
}

export interface FieldThread {
  id: string;
  a: string;
  b: string;
  kind: "identifier" | "script";
  role: "seed" | "held" | "snap";
  keys: string[];
  label: string;
}

export interface FieldData {
  nodes: FieldNode[];
  threads: FieldThread[];
  hasNew: boolean;
  outcome: "idle" | "linked" | "similar" | "none";
  newStart: Vec3;
  newStage: Vec3;
  newFinal: Vec3;
  summary: string;
}

export const NEW_ID = "new";
export const entityHoverKey = (e: Pick<Entity, "id" | "key">) => (e.key ? `key:${e.key}` : `ent:${e.id}`);

const CENTERS: Record<string, Vec3> = {
  electricity: [-1.5, 0.7, 0.1],
  kyc: [1.2, 1.1, -0.5],
  courier: [1.6, -0.9, 0.4],
  lottery: [-0.2, -1.6, -0.6],
  job: [-1.9, -0.9, -0.5],
  investment: [0.1, 0.0, 1.5],
};

const LABELS: Record<string, string> = {
  electricity: "Electricity", kyc: "KYC", courier: "Courier", lottery: "Lottery", job: "Job offer", investment: "Investment",
};

let seedField: { nodes: FieldNode[]; threads: FieldThread[] } | null = null;

function seedBase() {
  if (seedField) return seedField;
  const seeds = preparedSeeds();
  const byCat = new Map<string, number>();
  for (const s of seeds) byCat.set(s.report.category, (byCat.get(s.report.category) ?? 0) + 1);
  const seen = new Map<string, number>();
  const nodes: FieldNode[] = seeds.map(({ report, p }) => {
    const i = seen.get(report.category) ?? 0;
    seen.set(report.category, i + 1);
    const count = byCat.get(report.category) ?? 1;
    const c = CENTERS[report.category] ?? [0, 0, 0];
    const ang = (2 * Math.PI * i) / Math.max(count, 1) + 0.6;
    const r = count > 1 ? 0.5 : 0;
    const pos: Vec3 = [c[0] + Math.cos(ang) * r, c[1] + Math.sin(ang) * r * 0.8, c[2] + (i % 2 ? 0.28 : -0.28) * (count > 1 ? 1 : 0)];
    return {
      id: report.id,
      label: `${report.id} · ${report.categoryLabel}`,
      categoryLabel: LABELS[report.category] ?? report.categoryLabel,
      pos,
      keys: p.entities.map((e) => e.key).filter(Boolean) as string[],
    };
  });
  const threads: FieldThread[] = [];
  for (let i = 0; i < seeds.length; i++) {
    for (let j = i + 1; j < seeds.length; j++) {
      const r = compare(seeds[i].p, seeds[j].p);
      if (!r.tier) continue;
      threads.push({
        id: `s-${seeds[i].report.id}-${seeds[j].report.id}`,
        a: seeds[i].report.id,
        b: seeds[j].report.id,
        kind: r.tier === "linked" ? "identifier" : "script",
        role: "seed",
        keys: r.shared.map((s) => s.key),
        label: r.tier === "linked" ? `Share ${r.shared.map((s) => s.kind).join(", ")}` : "Similar script",
      });
    }
  }
  seedField = { nodes, threads };
  return seedField;
}

function sum(a: Vec3, b: Vec3, k = 1): Vec3 {
  return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
}
function norm(v: Vec3): Vec3 {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function matchSummary(items: MatchItem[], tier: "linked" | "similar"): string {
  const ids = items.map((m) => m.reportId).join(", ");
  if (tier === "linked") {
    const kinds = [...new Set(items.flatMap((m) => m.shared.map((s) => s.kind)))].join(", ").replace(/_/g, " ");
    return `Your message shares ${kinds} with ${ids}. Those threads hold.`;
  }
  return `No identifier is shared, but the script matches ${ids}. The changed identifiers snap away; the script thread holds. A lead, not proof.`;
}

export function buildField(result: AnalysisResult | null): FieldData {
  const base = seedBase();
  const nodes = base.nodes;
  const threads = [...base.threads];
  const start: Vec3 = [4.8, 0.4, 1.4];
  const idle: FieldData = {
    nodes, threads, hasNew: false, outcome: "idle", newStart: start, newStage: start, newFinal: start,
    summary: `${nodes.length} sample reports in ${Object.keys(CENTERS).length} groups. Threads join reports that share an identifier (solid) or a script (dashed).`,
  };
  if (!result) return idle;

  const { linked, similar } = result.matches;
  const items = [...linked, ...similar];
  if (!items.length) {
    const rest: Vec3 = [3.1, -0.4, 0.4];
    return { ...idle, hasNew: true, outcome: "none", newFinal: rest, newStage: rest, summary: "Nothing in the sample reports shares an identifier or a script with this message, so no thread holds." };
  }

  let c: Vec3 = [0, 0, 0];
  let wsum = 0;
  for (const m of items) {
    const node = nodes.find((n) => n.id === m.reportId);
    if (!node) continue;
    const w = m.tier === "linked" ? 1 : 0.6;
    c = sum(c, node.pos, w);
    wsum += w;
  }
  c = [c[0] / wsum, c[1] / wsum, c[2] / wsum];
  const out = norm(c);
  const final = sum(c, out, 0.75);
  const stage = sum(final, out, 1.5);

  for (const m of items) {
    threads.push({
      id: `h-${m.reportId}`, a: NEW_ID, b: m.reportId,
      kind: m.tier === "linked" ? "identifier" : "script", role: "held",
      keys: m.shared.map((s) => s.key),
      label: m.tier === "linked" ? `Shares ${m.shared.map((s) => s.display).join(", ")}` : "Similar script",
    });
    m.diff.changes.forEach((ch, i) => {
      if (ch.from && ch.to && ch.fromKey) {
        threads.push({
          id: `x-${m.reportId}-${i}`, a: NEW_ID, b: m.reportId, kind: "identifier", role: "snap",
          keys: [ch.fromKey], label: `${ch.label} changed: ${ch.from} → ${ch.to}`,
        });
      }
    });
  }
  const outcome = linked.length ? "linked" : "similar";
  return {
    nodes, threads, hasNew: true, outcome, newStart: start, newStage: stage, newFinal: final,
    summary: linked.length ? matchSummary(linked, "linked") : matchSummary(similar, "similar"),
  };
}

// ---------- timeline ----------

export const TIMELINE_SECONDS = 2.0;

export interface ThreadState {
  /** 0 to 1: how far the thread has been drawn from the new message. */
  grow: number;
  /** 0 to 1: 1 means fully snapped and gone. */
  snap: number;
  /** 0 to 1: tension wobble before a snap. */
  tension: number;
  /** 0 to 1: held threads brighten as they take the pull. */
  hold: number;
}

export interface Sample {
  newPos: Vec3;
  threads: Record<string, ThreadState>;
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const lerp = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** Where everything is at time t (seconds since the user pressed Analyze). t >= 2 is the resting state. */
export function sampleTimeline(f: FieldData, t: number): Sample {
  const states: Record<string, ThreadState> = {};
  for (const th of f.threads) {
    if (th.role === "seed") {
      states[th.id] = { grow: 1, snap: 0, tension: 0, hold: 0 };
      continue;
    }
    if (f.outcome === "none") continue;
    states[th.id] = {
      grow: easeOut(clamp((t - 0.3) / 0.5)),
      snap: th.role === "snap" ? clamp((t - 1.1) / 0.3) : 0,
      tension: th.role === "snap" ? clamp((t - 0.8) / 0.3) * (t < 1.1 ? 1 : 0) : 0,
      hold: th.role === "held" ? easeOut(clamp((t - 1.0) / 0.6)) : 0,
    };
  }
  let newPos: Vec3;
  if (f.outcome === "none") newPos = lerp(f.newStart, f.newFinal, easeOut(clamp(t / 1.2)));
  else if (t < 1.3) newPos = lerp(f.newStart, f.newStage, easeOut(clamp(t / 0.8)));
  else newPos = lerp(f.newStage, f.newFinal, easeInOut(clamp((t - 1.3) / 0.7)));
  return { newPos, threads: states };
}

export function nodePosition(f: FieldData, s: Sample, id: string): Vec3 {
  if (id === NEW_ID) return s.newPos;
  return f.nodes.find((n) => n.id === id)?.pos ?? [0, 0, 0];
}

/** Fixed oblique projection used by the 2D renderer so it matches the default 3D view. */
export function project(p: Vec3, yaw = -0.55, pitch = 0.32): { x: number; y: number; z: number; s: number } {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const x1 = p[0] * cy + p[2] * sy;
  const z1 = -p[0] * sy + p[2] * cy;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const y2 = p[1] * cp - z1 * sp;
  const z2 = p[1] * sp + z1 * cp;
  const s = 1 / (1 - z2 * 0.06);
  return { x: x1 * s, y: -y2 * s, z: z2, s };
}

/** Hover helpers shared by every view. */
export function nodeActive(n: FieldNode, hover: string | null): boolean {
  if (!hover) return false;
  if (hover === `report:${n.id}`) return true;
  if (hover.startsWith("key:")) return n.keys.includes(hover.slice(4));
  return false;
}
export function threadActive(t: FieldThread, hover: string | null): boolean {
  if (!hover) return false;
  if (hover.startsWith("report:")) {
    const id = hover.slice(7);
    return t.a === id || t.b === id;
  }
  if (hover.startsWith("key:")) return t.keys.includes(hover.slice(4));
  return false;
}
