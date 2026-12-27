"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

/**
 * One shared hover/focus key lights up the same item everywhere:
 *   key:<normalized identifier>   an identifier (phone, UPI ID, link...)
 *   ent:<entity id>               an entity without a matching key
 *   report:<id>                   a sample report
 *   rule:<rule id>                a fraud-pattern reason
 */
interface HoverCtx {
  hover: string | null;
  setHover: (k: string | null) => void;
}

const Ctx = createContext<HoverCtx>({ hover: null, setHover: () => {} });

export function HoverProvider({ children }: { children: ReactNode }) {
  const [hover, setHover] = useState<string | null>(null);
  const value = useMemo(() => ({ hover, setHover }), [hover]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useHover = () => useContext(Ctx);

/** Props to spread on any element that takes part in hover sync. */
export function hoverProps(setHover: (k: string | null) => void, key: string) {
  return {
    onMouseEnter: () => setHover(key),
    onMouseLeave: () => setHover(null),
    onFocus: () => setHover(key),
    onBlur: () => setHover(null),
  };
}
