import type { Span } from "./types";

/**
 * Normalized text plus an index map. For every UTF-16 unit i of `text`,
 * from[i]..to[i] is the range of the ORIGINAL text it came from, so highlights
 * always point at what the user actually pasted.
 */
export interface Normalized {
  original: string;
  text: string;
  from: number[];
  to: number[];
}

const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD\u180E]/;

function digitValue(cp: number): number | null {
  if (cp >= 0x966 && cp <= 0x96f) return cp - 0x966; // Devanagari
  if (cp >= 0x660 && cp <= 0x669) return cp - 0x660; // Arabic-Indic
  if (cp >= 0x6f0 && cp <= 0x6f9) return cp - 0x6f0; // Extended Arabic-Indic
  if (cp >= 0xa66 && cp <= 0xa6f) return cp - 0xa66; // Gurmukhi
  if (cp >= 0xae6 && cp <= 0xaef) return cp - 0xae6; // Gujarati
  return null;
}

function base(original: string): Normalized {
  let text = "";
  const from: number[] = [];
  const to: number[] = [];
  let i = 0;
  for (const ch of original) {
    const start = i;
    i += ch.length;
    if (INVISIBLE.test(ch)) continue;
    const cp = ch.codePointAt(0) ?? 0;
    const dv = digitValue(cp);
    const out = dv !== null ? String(dv) : ch.normalize("NFKC");
    for (let k = 0; k < out.length; k++) {
      text += out[k];
      from.push(start);
      to.push(i);
    }
  }
  return { original, text, from, to };
}

function rewrite(n: Normalized, re: RegExp, repl: (m: RegExpExecArray) => string): Normalized {
  let text = "";
  const from: number[] = [];
  const to: number[] = [];
  let last = 0;
  const copy = (s: number, e: number) => {
    text += n.text.slice(s, e);
    for (let k = s; k < e; k++) {
      from.push(n.from[k]);
      to.push(n.to[k]);
    }
  };
  for (const m of n.text.matchAll(re)) {
    const s = m.index ?? 0;
    const e = s + m[0].length;
    const r = repl(m as RegExpExecArray);
    copy(last, s);
    if (r.length === m[0].length) {
      text += r;
      for (let k = s; k < e; k++) {
        from.push(n.from[k]);
        to.push(n.to[k]);
      }
    } else {
      const f = n.from[s];
      const t = n.to[e - 1];
      for (const c of r) {
        text += c;
        from.push(f);
        to.push(t);
      }
    }
    last = e;
  }
  copy(last, n.text.length);
  return { original: n.original, text, from, to };
}

/** Letters used to disguise digits: O/o -> 0, I/l -> 1. Only inside number-like tokens. */
function fixDigitSwaps(n: Normalized): Normalized {
  const re = /(?<![\w@.\-])[\dOoIl][\dOoIl.\-]{5,}(?![\w@])/g;
  return rewrite(n, re, (m) => {
    const tok = m[0];
    const digits = (tok.match(/\d/g) ?? []).length;
    const swaps = (tok.match(/[OoIl]/g) ?? []).length;
    if (digits < 4 || swaps === 0 || swaps > digits) return tok;
    return tok.replace(/[Oo]/g, "0").replace(/[Il]/g, "1");
  });
}

export function normalize(original: string): Normalized {
  let n = base(original);
  n = rewrite(n, /\[\s*\.\s*\]|\(\s*\.\s*\)|\{\s*\.\s*\}|[[({]\s*dot\s*[\])}]/gi, () => ".");
  n = rewrite(n, /[[({]\s*(?:at|@)\s*[\])}]/gi, () => "@");
  n = rewrite(n, /\[\s*:\s*\/\/\s*\]/g, () => "://");
  n = rewrite(n, /\[\s*:\s*\]/g, () => ":");
  n = rewrite(n, /\bh[x*]{2}p(s?)/gi, (m) => "http" + m[1]);
  n = fixDigitSwaps(n);
  return n;
}

/** Convert a span in normalized text to a span in the original text. */
export function toOriginal(n: Normalized, start: number, end: number): Span {
  const s = Math.min(Math.max(start, 0), n.from.length - 1);
  const e = Math.min(Math.max(end - 1, s), n.to.length - 1);
  if (n.from.length === 0) return { start: 0, end: 0 };
  return { start: n.from[s], end: n.to[e] };
}
