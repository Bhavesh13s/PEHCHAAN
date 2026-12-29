# Pehchaan: scam evidence analyzer

*Pehchaan* (पहचान) means "recognition". **New number, new UPI ID, same script. We still flag the link.**

Vibe-A-Thon, Problem Statement 02: Suspicious Evidence & Scam Threat Analyzer (Round 1 micro-project).

**Live Demo:** [https://pehchaan-scamanalyzer.vercel.app/](https://pehchaan-scamanalyzer.vercel.app/)  
**Team:** What the Hack! (`Bhavesh Sukhadeo`)  
**Submission Deck:** [`docs/Pehchaan-VibeAThon-Submission.pptx`](docs/Pehchaan-VibeAThon-Submission.pptx) (6-slide official Vibe-A-Thon template) · **Demo Script:** [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md)

Paste an SMS, WhatsApp text, phishing email or transaction alert. Press **Analyze Evidence**. Pehchaan extracts identifiers, rates the risk as Low / Medium / High with a visible reason for every point, compares the message with twelve fictional sample reports, and gives a short "what to do now" checklist.

> Sample reports are **fictional**, written for this demo, with obviously fake identifiers (`90000…` numbers, `@okexample` UPI handles, `.example` domains). Nothing here comes from a real complaint.

## Signature feature: Campaign Match

- **What it is.** Two separate match tiers against past reports.
  - **Linked:** shares a normalized identifier (phone, UPI ID, account, email, link) with a past report. Strong evidence.
  - **Similar script:** no shared identifier, but similar wording *and* matching tactics. A lead, not proof. Pehchaan never says the same person sent both.
  A **What stayed / What changed** view aligns the new message with the closest report: kept phrases, swapped identifiers, changed amounts and deadlines. In the **Campaign threads** diagram, the current message anchors beside the sample reports with solid cobalt curves for shared identifiers (`Linked`), dashed bronze curves for script matches (`Similar script`), and fading ghost curves where swapped identifiers dropped away.
- **Who it helps.** A worried person who just received a message (it shows the script is a known pattern even when the number is new) and a volunteer or investigator comparing complaints.
- **Why we built it.** Scammers rotate numbers and UPI IDs cheaply but reuse scripts. A tool that only looks up identifiers misses every reworded repeat.

Damage Control (the "what to do now" checklist) is supporting UX, not a second signature feature.

## What is built (PS 02 checklist)

| Requirement | Where |
|---|---|
| Paste ingestion | `src/components/Workbench.tsx` |
| Extraction and normalization: phone, email, UPI, bank account, IFSC, domain, shortened URL, IP, banks, government bodies, couriers (plus OTP, amount, date, deadline, order no.) | `src/lib/normalize.ts`, `extract.ts`, `orgs.ts` |
| Threat assessment, Low / Medium / High with fraud patterns | `src/lib/rules.ts`, `assess.ts` |
| Cross-incident match against 12 seeded reports | `src/lib/seeds.ts`, `match.ts` |
| Sandboxing: links are plain text, never anchors, never fetched | all UI, CSP |
| **Analyze Evidence** button | `Workbench.tsx` |
| Level 1: in-browser regex and heuristics | `src/lib/*` (pure, no UI imports) |
| Level 2: LLM structured JSON with contextual reasoning | `src/server/*`, `src/app/api/analyze/route.ts` |

## Setup

```bash
npm install
cp .env.example .env.local
npm run dev              # http://localhost:3000
npm test                 # unit tests
npm run lint && npx tsc --noEmit && npm run build
npm run evaluate -- path/to/labelled.json
npm run deck             # regenerates starter deck docs/Pehchaan-deck.pptx (final 6-slide submission deck is docs/Pehchaan-VibeAThon-Submission.pptx)
```

Without a key the app works fully offline and labels results **Offline analysis**.

Add your Gemini key to `.env.local`:

```env
GEMINI_API_KEY=your_actual_gemini_key
```

The key is server-only and must never use a `NEXT_PUBLIC_` prefix. The app uses `gemini-flash-lite-latest` by default. Provider variables are optional and only needed to change to another provider or model.

### Deploy on Vercel
1. Push to a public GitHub repo and import it in Vercel (framework: Next.js, no build overrides).
2. Add `GEMINI_API_KEY` under Project → Settings → Environment Variables.
3. Deploy. The page is rendered per request because the nonce-based CSP in `src/proxy.ts` needs a fresh nonce. Pehchaan is completely stateless — no database is required, and `/api/health` returns `{ "ok": true, "mode": "stateless" }`.

## Architecture

```
 paste ──► normalize ──► extract ──► assess ──► match ──► UI
            (index map)  (overlap     (rule table,  (identifier link +
                          resolution)  score = sum    script similarity,
                                       of reasons)    what stayed/changed)
              └──────────── src/lib: pure, runs in browser AND server ───────────┘

 browser ──(text, only if AI switch is on)──► /api/analyze
    Zod in ─► rate limit ─► LLM provider (Gemini | Groq), timeout 7 s, retry once
    ─► Zod parse ─► drop anything not literally in the message ─► Zod out
 browser merges: level = max(rules, AI). AI can add evidence, never lower risk.
 any failure ─► offline result, labelled "Offline analysis"

 field data (src/lib/field.ts) ─► SVG campaign thread map (hover-synced)
```

## How scoring works

`rules.ts` is a table: `id`, `weight`, `why`, category and a detector that returns the matched spans. Score = sum of the weights of rules that fired, and each one is shown with its points and the quoted phrase. Medium needs ≥ 22 points and one non-pressure signal. High needs ≥ 55 points and two independent non-pressure signals (or one critical signal such as a "digital arrest" threat or a screen-sharing tool). "Urgent", a bank name or a debit alert alone cannot reach High. Advice such as "never share your OTP" is detected as an advisory phrase and is never scored, so it can neither raise nor lower risk (Devanagari and Hinglish negations included). Thresholds are in `src/lib/config.ts`.

## How matching works

1. Identifiers, amounts and dates are replaced by placeholders (`xphone`, `xupi`, `xamt`, …).
2. Text similarity = 0.5 × character 3–5-gram cosine + 0.5 × word 1–2-gram cosine.
3. Tactic vector: threat type(s), urgency, requested actions, payment method, organisation category, link type, app file. Weighted match score.
4. **Linked** if any strong identifier key is shared (IFSC alone and official domains never link). **Similar script** only if text similarity ≥ 0.35, tactic similarity ≥ 0.6, at least one threat type in common, and both messages use the same script (Latin or Devanagari). All thresholds are in `config.ts`; the signals are shown on each match.

## Safety and privacy

- Message text is not stored and not logged. The API never echoes it back, and error responses are generic.
- AI analysis sends the text to a third-party model; the UI says so next to a **Use AI when available / Offline only** switch.
- The pasted message is treated as hostile data: it is delimited with a random boundary, never obeyed, and the model must return JSON that passes a Zod schema. Entities, quotes and organisation names that do not literally occur in the message are discarded.
- Links, emails and phone numbers are rendered as plain text, shown with `[.]` in the identifier list, never as anchors. `format-detection` is set so phones do not auto-link. Submitted URLs are never fetched.
- Content Security Policy with a per-request nonce (`src/proxy.ts`) plus nosniff, frame, referrer and permissions headers. No `dangerouslySetInnerHTML`.

## Accessibility and motion

Keyboard operable with visible focus, generous touch targets, and clear editorial contrast on warm alabaster paper (`#FAF9F5`) with deep crimson / bronze / forest pine / cobalt accents (never orange or neon). Risk ratings always pair colour with a word and an icon. Animations run only after a user action and respect `prefers-reduced-motion`. The Campaign Thread Map is pure accessible SVG with a screen-reader list equivalent and hover/click report previews.

## Honest limitations

- Offline matching works within one script and one wording style. It does **not** match English to Marathi or Hindi, and no AI cross-language matching is implemented.
- Rules are regex and heuristics. They will miss new tricks and can flag odd genuine messages. Homoglyph attacks (for example Cyrillic letters) are not normalized.
- Only 12 fictional sample reports. "Appeared in N reports" means N sample reports.
- The in-memory rate limiter keeps counters per server instance. On serverless hosting, instances do not share them, so it slows casual abuse but is not a hard limit.
- Account numbers need context ("a/c", "account", IFSC nearby) so a bare 12-digit number is not treated as an account.
- The development set in `eval/dev-set.json` was written by the builder and used while fixing bugs, so its result is not evidence of accuracy. The held-out result is blank on purpose: ______ (to be filled by the team after a friend writes the set).
- The Gemini AI path (`gemini-flash-lite-latest`) is verified live on Vercel. The optional Groq path has been tested with fake providers in unit tests, not yet with a live Groq key.

## Verification record

Verified locally and on the public Vercel deployment:
- `npm run typecheck` — passed (0 errors)
- `npm run lint` — passed (0 errors)
- `npm test` — 28/28 passed (`tests/core.test.ts`, `tests/ai.test.ts`)
- `npm run evaluate -- eval/dev-set.json` — 15 of 15 scams caught (9 rated High), 0 of 12 genuine alerts flagged *(builder-written dev set, not a held-out evaluation)*
- `npm run build` — passed (Next.js 16.4.6 Turbopack, zero errors)
- **Live Vercel + Gemini (`https://pehchaan-scamanalyzer.vercel.app/`):** HTTP 200 public load, zero console errors, zero CSP violations; `/api/analyze` (`gemini-flash-lite-latest`) returned HTTP 200 with verified `Model notes` on *Electricity threat* (`High risk · 80 pts · Linked (3) · AI + rules`), *Reworded version* (`High risk · 72 pts · Similar (2) · AI + rules`), and *Bank alert* (`Low risk · 0 pts · None · AI + rules`).

Not yet run: live Groq API key check and a friend-written unseen held-out evaluation set.

## Vibe Log

Record only what actually happened. Gaps for the team are marked **[TEAM TO FILL]**.

| Step | Tool | What happened |
|---|---|---|
| Plan, architecture, all code, tests, README, deck script | An AI coding assistant working in a sandbox with file and shell tools | Built from the written build prompt plus review notes (build the thread field with a 2D fallback, Next.js-compatible CSP, configurable model name, Hindi/Marathi rules and seeds, AA-safe shades, no logging of message text). The thread map shipped as 2D SVG; there is no 3D. |
| Main prompts (Dec 26–28, 2026) | AI coding & review assistants | Structured build prompt (*"Pehchaan, a scam evidence analyzer — PS 02"*) specifying normalized 4-class extraction, rule-minimum risk, two-tier `Campaign Match` (`Linked` vs. `Similar script`), deterministic `Damage Control`, prompt-injection defense, and zero-orange editorial UI; followed by iterative code reviews, bug-fix pass, and official 6-slide PPTX generation. |
| Model lookup | Web search + live check | Configured `AI_MODEL` env var and updated default to `gemini-flash-lite-latest` (verified live on Vercel). |
| Screenshot checks | Headless Chromium via Playwright | Found and fixed: Analyze button below the fold on 1440×900; a Hindi "OTP शेयर न करें" advice phrase flagged as an OTP request (negation after the verb); `bit.ly` not recognised as a shortened link. |
| Review & polish pass | AI assistants | Redesigned UI into Warm Editorial dossier (zero orange, serif + sans + mono, curved-Bezier SVG map), added `pin_to_receive` and `code_readback` rules, raised `digital_arrest` to High, added delivery-OTP exception, widened SVG label boxes, cut desktop scroll delay (`2600ms → 650ms`), removed unused 3D/DB code, rebuilt official 6-slide Vibe-A-Thon PPTX with real screenshots. |
| Team deployment & live checks (Dec 28, 2026) | Vercel + manual browser check | Deployed publicly to `https://pehchaan-scamanalyzer.vercel.app/` with live `GEMINI_API_KEY`; verified public access, `AI + rules` responses, and updated team/submission details in the 6-slide deck. Unseen held-out evaluation set not yet run. |
