import pptxgen from "pptxgenjs";
const p = new pptxgen();
p.layout = "LAYOUT_WIDE";
const INK = "0B1A33", PAPER = "EEF2F7", TEXT = "14213D", BLUE = "6EA1FF";
const slide = (title, bullets, opts = {}) => {
  const s = p.addSlide();
  s.background = { color: opts.dark ? INK : PAPER };
  const fg = opts.dark ? "FFFFFF" : TEXT;
  s.addText(title, { x: 0.6, y: 0.4, w: 12, h: 0.9, fontFace: "Arial", fontSize: 32, bold: true, color: fg });
  s.addText(bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })), {
    x: 0.7, y: 1.5, w: opts.w ?? 12, h: 5.2, fontFace: "Arial", fontSize: 18, color: fg, valign: "top", paraSpaceAfter: 8,
  });
  if (opts.note) s.addText(opts.note, { x: 0.7, y: 6.8, w: 12, h: 0.4, fontSize: 12, italic: true, color: opts.dark ? BLUE : "44536E" });
  return s;
};
slide("Pehchaan: scam evidence analyzer (PS 02)", [
  "Problem: scam clues are scattered across separate complaints. Numbers and UPI IDs change, the script stays.",
  "Who it helps: a worried person who just got a message, and a volunteer comparing complaints.",
  "What it does: pull out identifiers, rate the risk with visible reasons, match against past reports, say what to do now.",
  "Line: New number, new UPI ID, same script. We still flag the link.",
], { dark: true });
slide("Demo flow", [
  "1. Paste an electricity disconnection scam: High, phrases highlighted, repeat phone and UPI ID flagged.",
  "2. Paste a reworded version with a new number and UPI ID: Similar script, What stayed / What changed, the thread moment.",
  "3. Paste a genuine bank alert: no strong scam signs found.",
  "4. Switch AI off: everything still works.",
]);
const s3 = slide("Architecture", [
  "Pure core library (/lib, no UI imports): normalize -> extract -> assess -> match. Runs in the browser and on the server.",
  "Index map keeps every highlight pointing at the original text.",
  "/api/analyze: Zod in and out, length cap, timeout, one retry, in-memory rate limit (per instance).",
  "LLM behind one provider interface (Gemini or Groq). Key and model name only in server environment variables.",
  "UI: Next.js App Router, one shared timeline feeds both the React Three Fiber scene and a 2D SVG fallback.",
]);
slide("AI workflow", [
  "Level 1 (always on): in-browser regex and heuristic engine with a rule table. Every score point has a visible reason.",
  "Level 2 (optional): LLM returns structured JSON. The message is delimited and treated as hostile data.",
  "Server drops any entity, quote or organisation that does not occur in the text.",
  "Rules set the minimum risk. The AI can add evidence or raise the level, never lower it.",
  "No key, timeout or bad output: the offline result is shown and labelled Offline analysis. Nothing is faked.",
]);
slide("Signature feature: Campaign Match", [
  "Linked: shares a normalized identifier with a past report. Strong evidence.",
  "Similar script: no shared identifier, but similar wording and tactics. A lead, not proof.",
  "Method: replace identifiers, amounts and dates with placeholders; character and word n-gram cosine plus a tactic vector. Both must pass.",
  "What stayed / What changed aligns the new message with the closest report: kept phrases, swapped identifiers, changed deadlines.",
  "Thresholds live in one config file. We never claim the same person sent both messages.",
]);
slide("Safety and privacy", [
  "Links, emails and numbers are plain text, never anchors. No submitted URL is ever fetched.",
  "Message text is not stored or logged. AI analysis sends text to a third-party model and says so; an offline-only switch is one tap.",
  "Nonce-based Content Security Policy, security headers, no dangerouslySetInnerHTML.",
  "Wording never says Safe. Low means no strong scam signs found; verify through official channels.",
]);
slide("Evaluation", [
  "Held-out set: to be written by a teammate. Results: ______ of ______ scams caught, ______ of ______ genuine alerts flagged.",
  "Development set (written by the builder, used for tuning, so not evidence of accuracy): see eval/dev-set.json.",
  "Run: npm run evaluate -- path/to/labelled.json",
], { note: "Leave the blanks empty until the held-out run is done." });
slide("What Rounds 2A and 2B could add", [
  "Screenshot OCR with redaction before anything leaves the device.",
  "Report clustering: group new reports into campaigns automatically.",
  "Investigator view: compare many complaints side by side, export evidence.",
  "More sample reports and a real, reviewed report store behind the same match interface.",
]);
await p.writeFile({ fileName: "docs/Pehchaan-deck.pptx" });
console.log("wrote docs/Pehchaan-deck.pptx");
