import { toOriginal, type Normalized } from "./normalize";
import { ORGS } from "./orgs";
import type { Entity, EntityKind, EntityMeta } from "./types";

interface Cand {
  kind: EntityKind;
  s: number;
  e: number;
  value: string;
  display: string;
  key: string | null;
  pri: number;
  meta?: EntityMeta;
}

const TLDS =
  "com|in|net|org|co|io|info|xyz|top|club|online|site|live|click|link|app|apk|vip|shop|store|icu|cfd|sbs|buzz|work|support|help|example|gov|nic|edu|biz|tk|ml|ga|cf|gq|pw|page|gl|gd|bz|sh|rest|fun|pro|cloud|tech|website|space|world|today|life|news|bank";

const SHORTENERS = new Set([
  "bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "cutt.ly", "rb.gy", "shorturl.at", "ow.ly",
  "tiny.cc", "rebrand.ly", "t.ly", "s.id", "bitly.com", "buff.ly", "lnkd.in", "v.gd", "clck.ru",
]);

const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;

function trimTrailing(raw: string): string {
  return raw.replace(/[.,;:!?)\]}>'"]+$/, "");
}

function parseUrl(raw: string) {
  const m = /^((?:https?|ftp):\/\/)?([^/?#\s]*)(.*)$/i.exec(raw);
  if (!m) return null;
  const scheme = m[1] ?? "";
  let authority = m[2];
  const path = m[3] ?? "";
  let userinfo = false;
  const at = authority.lastIndexOf("@");
  if (at >= 0) {
    userinfo = true;
    authority = authority.slice(at + 1);
  }
  let host = authority.replace(/:\d{1,5}$/, "").toLowerCase().replace(/\.$/, "");
  host = host.replace(/^www\./, "");
  if (!host) return null;
  const isIp = IPV4.test(host);
  if (!isIp && !host.includes(".")) return null;
  return { scheme, host, path, userinfo, isIp };
}

function urlCandidate(raw: string, s: number, pri: number): Cand | null {
  const cleaned = trimTrailing(raw);
  const u = parseUrl(cleaned);
  if (!u) return null;
  const e = s + cleaned.length;
  const path = u.path.replace(/\/+$/, "");
  const tld = u.host.split(".").pop() ?? "";
  const meta: EntityMeta = {
    host: u.host,
    path,
    tld,
    apk: /\.apk(?:$|[?#])/i.test(u.path),
    userinfo: u.userinfo,
    punycode: u.host.includes("xn--"),
  };
  const display = `${u.scheme.toLowerCase()}${u.host}${path}`;
  if (u.isIp) return { kind: "ip", s, e, value: u.host, display, key: `ip:${u.host}`, pri, meta };
  if (SHORTENERS.has(u.host)) {
    const v = u.host + path;
    return { kind: "shortlink", s, e, value: v, display, key: path ? `shortlink:${v.toLowerCase()}` : null, pri, meta };
  }
  return { kind: "domain", s, e, value: u.host, display, key: `domain:${u.host}`, pri, meta };
}

function* all(re: RegExp, text: string) {
  for (const m of text.matchAll(re)) yield m as RegExpMatchArray & { index: number };
}

const ACCOUNT_CTX =
  /(?:a\/c|a\.c\.?|acc(?:ou)?nt|acct|ac\s*no|खाता|खाते|खात्य|beneficiary|bank\s*details|transfer\s+to|deposit\s+(?:in|to)|खाता\s*क्रमांक)[^\n]{0,40}$/i;

function parseAmount(num: string, unit?: string): string {
  let v = parseFloat(num.replace(/,/g, ""));
  if (!Number.isFinite(v)) return num;
  const u = (unit ?? "").toLowerCase();
  if (/^(lakh|lac)/.test(u)) v *= 100000;
  else if (/^crore/.test(u)) v *= 10000000;
  else if (u === "k") v *= 1000;
  else if (u === "हजार") v *= 1000;
  return String(Math.round(v));
}

export function extractEntities(n: Normalized): Entity[] {
  const t = n.text;
  const c: Cand[] = [];

  // Emails (before UPI IDs so an email is never read as a UPI ID).
  for (const m of all(/(?<![\w.%+\-])[a-z0-9][a-z0-9._%+\-]{0,63}@(?:[a-z0-9\-]+\.)+[a-z]{2,24}(?![\w@])/gi, t)) {
    const v = m[0].toLowerCase();
    c.push({ kind: "email", s: m.index, e: m.index + m[0].length, value: v, display: v, key: `email:${v}`, pri: 100 });
  }

  // Links with a scheme, then bare domains, then bare IP addresses.
  for (const m of all(/(?<![\w@])(?:https?|ftp):\/\/[^\s<>"'\u0900-\u097F]+/gi, t)) {
    const cand = urlCandidate(m[0], m.index, 95);
    if (cand) c.push(cand);
  }
  const shortAlt = [...SHORTENERS].map((h) => h.replace(/\./g, "\\.")).join("|");
  const bare = new RegExp(
    `(?<![\\w@.\\-/])(?:www\\.)?(?:(?:${shortAlt})|(?:[a-z0-9](?:[a-z0-9\\-]{0,61}[a-z0-9])?\\.)+(?:${TLDS}))(?![\\w\\-]|\\.[a-z0-9])(?::\\d{2,5})?(?:\\/[^\\s<>"'\\u0900-\\u097F]*)?`,
    "gi",
  );
  for (const m of all(bare, t)) {
    const cand = urlCandidate(m[0], m.index, 90);
    if (cand) c.push(cand);
  }
  for (const m of all(/(?<![\w.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\w]|\.\d)(?::\d+)?(?:\/[^\s<>"'\u0900-\u097F]*)?/g, t)) {
    const cand = urlCandidate(m[0], m.index, 88);
    if (cand) c.push(cand);
  }

  // UPI IDs. The handle after @ has no dot, which separates them from emails.
  for (const m of all(/(?<![\w.%+\-])[a-z0-9][a-z0-9._\-]{1,63}@[a-z][a-z0-9]{2,31}(?![\w@\-]|\.[a-z0-9])/gi, t)) {
    const v = m[0].toLowerCase();
    c.push({ kind: "upi", s: m.index, e: m.index + m[0].length, value: v, display: v, key: `upi:${v}`, pri: 92 });
  }

  // IFSC.
  for (const m of all(/(?<![A-Za-z0-9])[A-Z]{4}0[A-Z0-9]{6}(?![A-Za-z0-9])/gi, t)) {
    const v = m[0].toUpperCase();
    c.push({ kind: "ifsc", s: m.index, e: m.index + m[0].length, value: v, display: v, key: `ifsc:${v}`, pri: 85 });
  }

  // Bank account numbers need context (a/c, account, IFSC nearby).
  const ifscSpans = c.filter((x) => x.kind === "ifsc");
  for (const m of all(/(?<![\w@\-])\d(?:[ \-]?\d){8,17}(?![\d@\w])/g, t)) {
    const digits = m[0].replace(/\D/g, "");
    if (digits.length < 9 || digits.length > 18) continue;
    const before = t.slice(Math.max(0, m.index - 48), m.index);
    const nearIfsc = ifscSpans.some((x) => Math.abs(x.s - m.index) < 70);
    const hasCtx = ACCOUNT_CTX.test(before);
    if (!hasCtx && !nearIfsc) continue;
    if (!hasCtx && digits.length === 10 && /^[6-9]/.test(digits)) continue; // looks like a mobile number
    c.push({ kind: "account", s: m.index, e: m.index + m[0].length, value: digits, display: digits, key: `account:${digits}`, pri: 80 });
  }

  // Order, reference and transaction numbers.
  for (const m of all(/\b(order|awb|tracking|consignment|reference|ref|txn|transaction|utr|rrn|bill|consumer|invoice)\s*(?:no\.?|number|id|#)?\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\-]{5,19})\b/gi, t)) {
    const val = m[2];
    if ((val.match(/\d/g) ?? []).length < 4) continue;
    const s = m.index + m[0].lastIndexOf(val);
    c.push({ kind: "order", s, e: s + val.length, value: val.toUpperCase(), display: val, key: null, pri: 82, meta: { label: m[1].toLowerCase() } });
  }

  // Toll-free and helpline numbers.
  for (const m of all(/(?<![\w@\-])(?:1800|1860)[\s\-]?\d{3}[\s\-]?\d{3,4}(?!\d)/g, t)) {
    const v = m[0].replace(/\D/g, "");
    c.push({ kind: "tollfree", s: m.index, e: m.index + m[0].length, value: v, display: m[0], key: null, pri: 76 });
  }
  for (const m of all(/(?<![\d\w])(?:1930|1912)(?![\d\w])/g, t)) {
    c.push({ kind: "tollfree", s: m.index, e: m.index + 4, value: m[0], display: m[0], key: null, pri: 74 });
  }
  for (const m of all(/(?:helpline|call|dial|number|contact|कॉल|संपर्क|हेल्पलाइन)[^\n]{0,20}?(?<![\d\w])(1947)(?![\d\w])/gi, t)) {
    const s = m.index + m[0].lastIndexOf(m[1]);
    c.push({ kind: "tollfree", s, e: s + 4, value: m[1], display: m[1], key: null, pri: 74 });
  }

  // Indian mobile numbers, with spaces, dots, hyphens and +91 / 91 / 0 prefixes.
  for (const m of all(/(?<![\w@\-])(?:(?:\+|00)\s?91[\s\-.]?|91[\s\-.]?|0)?([6-9](?:[\s\-.]?\d){9})(?!\d)/g, t)) {
    const d = m[1].replace(/\D/g, "");
    const v = "+91" + d;
    c.push({ kind: "phone", s: m.index, e: m.index + m[0].length, value: v, display: v, key: `phone:${v}`, pri: 70 });
  }
  for (const m of all(/(?<![\w@\-])\+(?!91)\d{1,3}[\s\-]?\d(?:[\s\-]?\d){7,11}(?!\d)/g, t)) {
    const v = "+" + m[0].replace(/\D/g, "");
    c.push({ kind: "phone", s: m.index, e: m.index + m[0].length, value: v, display: v, key: `phone:${v}`, pri: 69, meta: { foreign: true } });
  }

  // OTPs.
  for (const m of all(/(?:otp|one[- ]time password|verification code|security code|ओटीपी)\D{0,25}?(?<![\d])(\d{4,8})(?!\d)/gi, t)) {
    const s = m.index + m[0].lastIndexOf(m[1]);
    c.push({ kind: "otp", s, e: s + m[1].length, value: m[1], display: m[1], key: null, pri: 66 });
  }
  for (const m of all(/(?<!\d)(\d{4,8})(?!\d)[^.\n]{0,12}?\b(?:is|as)\s+(?:your|the)\s+(?:otp|code|verification code)/gi, t)) {
    c.push({ kind: "otp", s: m.index, e: m.index + m[1].length, value: m[1], display: m[1], key: null, pri: 66 });
  }

  // Amounts.
  for (const m of all(/(?:₹|\brs\.?|\binr\b|रु\.?|रू\.?)\s*(\d[\d,]*(?:\.\d+)?)(?:\s*(lakhs?|lacs?|crores?|k|हजार)\b)?/gi, t)) {
    c.push({ kind: "amount", s: m.index, e: m.index + m[0].length, value: parseAmount(m[1], m[2]), display: m[0], key: null, pri: 60 });
  }
  for (const m of all(/(?<![\d,.])(\d[\d,]*(?:\.\d+)?)\s*(?:rupees|rupaye|rupaiye|रुपये|रुपए|रूपये|रुपयाँ)/gi, t)) {
    c.push({ kind: "amount", s: m.index, e: m.index + m[0].length, value: parseAmount(m[1]), display: m[0], key: null, pri: 60 });
  }

  // Dates and times.
  const dateRes = [
    /(?<![\d\w])\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}(?![\d\w])/g,
    /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?(?:\s+\d{2,4})?\b/gi,
    /(?<![\d\w])\d{1,2}[:.]\d{2}\s*(?:am|pm|बजे|वाजता)/gi,
    /(?<![\d\w:.])\d{1,2}\s*(?:am|pm|बजे|वाजता|baje)(?![\w])/gi,
  ];
  for (const re of dateRes) {
    for (const m of all(re, t)) {
      c.push({ kind: "date", s: m.index, e: m.index + m[0].length, value: m[0].toLowerCase().replace(/\s+/g, " "), display: m[0], key: null, pri: 50 });
    }
  }

  // Deadline wording.
  const deadlineRes = [
    /\b(?:within|in|next)\s+\d+\s*(?:hours?|hrs?|minutes?|mins?|days?)\b/gi,
    /\b(?:today|tonight|tomorrow|immediately|right now|asap|aaj raat|aaj hi|turant|abhi)\b/gi,
    /आज रात|आज ही|आजच|आज|तुरंत|त्वरित|ताबडतोब|अभी|लगेच|रात्री|\d+\s*(?:घंटे|घंटों|तास|मिनट)/g,
  ];
  for (const re of deadlineRes) {
    for (const m of all(re, t)) {
      c.push({ kind: "deadline", s: m.index, e: m.index + m[0].length, value: m[0].toLowerCase(), display: m[0], key: null, pri: 45 });
    }
  }

  // Organisations (lowest priority: a domain or UPI ID that contains a bank name wins).
  for (const org of ORGS) {
    for (const m of all(new RegExp(org.pattern, "gi"), t)) {
      c.push({ kind: org.kind, s: m.index, e: m.index + m[0].length, value: org.name, display: m[0], key: null, pri: 20, meta: { orgId: org.id } });
    }
  }

  return resolve(n, c);
}

/** Overlap resolution: strongest class wins, so a phone is never also an account and an email is never a UPI ID. */
function resolve(n: Normalized, cands: Cand[]): Entity[] {
  const sorted = [...cands].sort((a, b) => b.pri - a.pri || b.e - b.s - (a.e - a.s) || a.s - b.s);
  const taken: Cand[] = [];
  for (const cand of sorted) {
    if (cand.e <= cand.s) continue;
    if (!taken.some((x) => x.s < cand.e && cand.s < x.e)) taken.push(cand);
  }
  taken.sort((a, b) => a.s - b.s);

  const byKey = new Map<string, Entity>();
  const out: Entity[] = [];
  for (const cand of taken) {
    const gk = `${cand.kind}|${cand.value.toLowerCase()}`;
    const span = toOriginal(n, cand.s, cand.e);
    const existing = byKey.get(gk);
    if (existing) {
      existing.spans.push(span);
      existing.nspans.push({ start: cand.s, end: cand.e });
      continue;
    }
    const ent: Entity = {
      id: `e${out.length}`,
      kind: cand.kind,
      value: cand.value,
      display: cand.display,
      key: cand.key,
      spans: [span],
      nspans: [{ start: cand.s, end: cand.e }],
      source: "rules",
      meta: cand.meta,
    };
    byKey.set(gk, ent);
    out.push(ent);
  }
  return out;
}
