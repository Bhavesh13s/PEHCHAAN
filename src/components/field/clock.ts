import type { MutableRefObject } from "react";

/** The playback clock starts when the user presses Analyze. `skipped` jumps to the end state. */
export interface Clock {
  start: number;
  skipped: boolean;
}
export type ClockRef = MutableRefObject<Clock>;

export function clockSeconds(ref: ClockRef): number {
  if (ref.current.skipped) return 99;
  return (performance.now() - ref.current.start) / 1000;
}
