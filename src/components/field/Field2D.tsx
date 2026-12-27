"use client";

import { useEffect, useRef, useState } from "react";
import {
  NEW_ID,
  TIMELINE_SECONDS,
  nodeActive,
  nodePosition,
  project,
  sampleTimeline,
  threadActive,
  type FieldData,
  type Sample,
  type Vec3,
} from "@/lib/field";
import type { ClockRef } from "./clock";
import { clockSeconds } from "./clock";

interface Props {
  field: FieldData;
  clock: ClockRef;
  playKey: number;
  hover: string | null;
  setHover: (k: string | null) => void;
}

const COL = {
  node: "#8FA7D6",
  nodeMatched: "#7FB0FF",
  nodeActive: "#FFFFFF",
  newNode: "#F3F7FF",
  seedId: "#5D86E6",
  seedScript: "#9DB0D8",
  held: "#8DBBFF",
  snap: "#DDE7FF",
  label: "#B6C6E6",
};

function pt(p: Vec3) {
  const q = project(p);
  return { x: q.x, y: q.y, s: q.s, z: q.z };
}

export default function Field2D({ field, clock, playKey, hover, setHover }: Props) {
  const [t, setT] = useState(TIMELINE_SECONDS);
  const raf = useRef(0);

  useEffect(() => {
    cancelAnimationFrame(raf.current);
    const loop = () => {
      const sec = clockSeconds(clock);
      setT(Math.min(sec, TIMELINE_SECONDS));
      if (sec < TIMELINE_SECONDS) raf.current = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf.current);
  }, [playKey, clock, field.hasNew]);

  const sample: Sample = sampleTimeline(field, t);
  const matched = new Set(field.threads.filter((th) => th.role === "held").map((th) => th.b));
  const groups = Array.from(new Map(field.nodes.map((n) => [n.categoryLabel, n])).keys());
  const centers = groups.map((g) => {
    const members = field.nodes.filter((n) => n.categoryLabel === g);
    const c = members.reduce<Vec3>((a, n) => [a[0] + n.pos[0] / members.length, a[1] + n.pos[1] / members.length, a[2] + n.pos[2] / members.length], [0, 0, 0]);
    return { g, p: pt([c[0], c[1] - 0.75, c[2]]) };
  });

  return (
    <svg
      viewBox="-3.9 -2.9 7.8 5.8"
      className="h-full w-full"
      role="img"
      aria-label={field.summary}
      onMouseLeave={() => setHover(null)}
    >
      {centers.map((c) => (
        <text key={c.g} x={c.p.x} y={c.p.y} textAnchor="middle" fontSize="0.23" fill={COL.label} opacity="0.85">
          {c.g}
        </text>
      ))}

      {field.threads.map((th) => {
        const st = sample.threads[th.id];
        if (!st || st.grow <= 0) return null;
        const a = pt(nodePosition(field, sample, th.a));
        const b0 = pt(nodePosition(field, sample, th.b));
        const active = threadActive(th, hover);
        const wob = th.role === "snap" ? Math.sin(t * 90) * 0.035 * st.tension : 0;
        const bx = a.x + (b0.x - a.x) * st.grow;
        const by = a.y + (b0.y - a.y) * st.grow + wob;
        const color = th.role === "snap" ? COL.snap : th.role === "held" ? COL.held : th.kind === "identifier" ? COL.seedId : COL.seedScript;
        const width = (active ? 0.07 : th.role === "held" ? 0.035 + 0.025 * st.hold : th.role === "snap" ? 0.028 : 0.024) * (th.role === "snap" ? 1 - st.snap : 1);
        const dash = th.kind === "script" ? "0.12 0.1" : undefined;
        if (th.role === "snap" && st.snap > 0) {
          if (st.snap >= 1) return null;
          const k = st.snap * 0.5;
          const m1 = { x: a.x + (bx - a.x) * (0.5 - k), y: a.y + (by - a.y) * (0.5 - k) };
          const m2 = { x: a.x + (bx - a.x) * (0.5 + k), y: a.y + (by - a.y) * (0.5 + k) };
          return (
            <g key={th.id} stroke={color} strokeWidth={width} strokeLinecap="round" opacity={1 - st.snap}>
              <line x1={a.x} y1={a.y} x2={m1.x} y2={m1.y} />
              <line x1={m2.x} y1={m2.y} x2={bx} y2={by} />
            </g>
          );
        }
        return (
          <line
            key={th.id}
            x1={a.x}
            y1={a.y}
            x2={bx}
            y2={by}
            stroke={color}
            strokeWidth={width}
            strokeLinecap="round"
            strokeDasharray={dash}
            opacity={hover && !active ? 0.35 : 1}
          />
        );
      })}

      {[...field.nodes]
        .map((n) => ({ n, p: pt(n.pos) }))
        .sort((a, b) => a.p.z - b.p.z)
        .map(({ n, p }) => {
          const active = nodeActive(n, hover);
          const isMatch = field.hasNew && t > 1.3 && matched.has(n.id);
          const r = (active ? 0.22 : 0.15) * p.s;
          return (
            <g
              key={n.id}
              onMouseEnter={() => setHover(`report:${n.id}`)}
              onClick={() => setHover(`report:${n.id}`)}
              style={{ cursor: "pointer" }}
            >
              <circle cx={p.x} cy={p.y} r={0.34} fill="transparent" />
              <circle cx={p.x} cy={p.y} r={r} fill={active ? COL.nodeActive : isMatch ? COL.nodeMatched : COL.node} opacity={hover && !active ? 0.6 : 1} />
              {(active || isMatch) && (
                <text x={p.x} y={p.y - 0.27} textAnchor="middle" fontSize="0.24" fill="#FFFFFF" fontFamily="var(--font-plex-mono)">
                  {n.id}
                </text>
              )}
            </g>
          );
        })}

      {field.hasNew && (
        <g>
          {(() => {
            const p = pt(sample.newPos);
            const d = 0.26 * p.s;
            return (
              <>
                <path d={`M${p.x} ${p.y - d} L${p.x + d} ${p.y} L${p.x} ${p.y + d} L${p.x - d} ${p.y} Z`} fill={COL.newNode} stroke="#3D7BFF" strokeWidth="0.06" />
                <text x={p.x} y={p.y + d + 0.3} textAnchor="middle" fontSize="0.25" fill="#FFFFFF">
                  Your message
                </text>
              </>
            );
          })()}
        </g>
      )}
      <title>{NEW_ID}</title>
    </svg>
  );
}
