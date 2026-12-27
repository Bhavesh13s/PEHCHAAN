/**
 * Every threshold lives here so it can be tuned in one place.
 * Tune only on development messages (eval/dev-set.json), never on a held-out set.
 */
export const RISK_CONFIG = {
  /** Score needed for High. Also needs two independent non-pressure signals (or one critical signal). */
  highMin: 55,
  /** Score needed for Medium. Also needs at least one non-pressure signal. */
  mediumMin: 22,
  maxTextLength: 4000,
} as const;

export const MATCH_CONFIG = {
  /** "Similar script" needs BOTH text similarity and tactic similarity. */
  similarMinText: 0.35,
  similarMinTactics: 0.6,
  textWeights: { char: 0.5, word: 0.5 },
  tacticWeights: {
    threats: 0.35,
    actions: 0.2,
    payment: 0.1,
    orgCategory: 0.1,
    urgency: 0.1,
    link: 0.1,
    apk: 0.05,
  },
  /** Identifier kinds that never create a "Linked" match on their own. */
  weakKinds: ["ifsc"],
  maxPerTier: 4,
  charNgram: [3, 5] as const,
  wordNgram: [1, 2] as const,
} as const;

export const API_CONFIG = {
  maxTextLength: RISK_CONFIG.maxTextLength,
  timeoutMs: 7000,
  rateLimitPerMinute: 8,
} as const;
