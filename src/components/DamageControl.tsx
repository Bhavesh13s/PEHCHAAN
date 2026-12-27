"use client";

import { useMemo, useState } from "react";
import { DAMAGE_OPTIONS, damagePlan, type DamageFlags } from "@/lib/damage";
import type { Level } from "@/lib/types";

export default function DamageControl({ level }: { level: Level }) {
  const [flags, setFlags] = useState<DamageFlags>({ clicked: false, apk: false, otp: false, money: false });
  const plan = useMemo(() => damagePlan(flags), [flags]);
  const any = Object.values(flags).some(Boolean);

  return (
    <section aria-labelledby="dc-h">
      <div className="mb-6 max-w-[68ch]">
        <h3 id="dc-h" className="font-editorial text-2xl font-medium text-ink">
          What to do now
        </h3>
        <p className="mt-1.5 text-sm text-slate">
          Tick anything that already happened to see fixed, ordered safety steps. Nothing leaves your browser and no AI is involved.
        </p>
      </div>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <fieldset>
          <legend className="border-b border-ink pb-2 w-full text-xs font-semibold uppercase tracking-wider text-ink">
            Has any of this already happened?
          </legend>
          <div className="divide-y divide-rule border-b border-rule">
            {DAMAGE_OPTIONS.map((o) => {
              const checked = flags[o.key];
              return (
                <label
                  key={o.key}
                  className={`flex min-h-14 cursor-pointer items-center gap-3.5 px-2 transition-colors ${
                    checked ? "bg-crimson-soft/70 text-ink" : "hover:bg-paper2 text-ink"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0 accent-[#9f1239]"
                    checked={checked}
                    onChange={(e) => setFlags((f) => ({ ...f, [o.key]: e.target.checked }))}
                  />
                  <span className="text-[1rem] font-medium">{o.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div aria-live="polite">
          <h4 className="border-b border-ink pb-2 text-xs font-semibold uppercase tracking-wider text-ink">
            {any ? "Follow these steps in order" : level === "low" ? "If you are still unsure" : "Before you do anything else"}
          </h4>
          <ol className="divide-y divide-rule border-b border-rule">
            {plan.steps.map((s, i) => (
              <li key={s.id} className="grid grid-cols-[2.2rem_1fr] gap-3 py-4">
                <span className={`font-editorial text-xl font-semibold leading-snug tabular-nums ${any && i === 0 ? "text-crimson" : "text-stone"}`}>
                  {i + 1}.
                </span>
                <span className="text-[1rem] leading-relaxed text-ink">{s.text}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs text-stone">{plan.note}</p>
        </div>
      </div>
    </section>
  );
}
