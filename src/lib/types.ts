/** Shared types for the Pehchaan core library. No UI imports allowed in /lib. */

export type Span = { start: number; end: number };

export type EntityKind =
  | "phone"
  | "tollfree"
  | "email"
  | "upi"
  | "account"
  | "ifsc"
  | "domain"
  | "shortlink"
  | "ip"
  | "bank"
  | "government"
  | "courier"
  | "payment_app"
  | "otp"
  | "amount"
  | "date"
  | "deadline"
  | "order";

export type EntityGroup = "contact" | "financial" | "web" | "organisation" | "details";

export const KIND_META: Record<EntityKind, { label: string; group: EntityGroup }> = {
  phone: { label: "Phone number", group: "contact" },
  tollfree: { label: "Helpline or toll-free number", group: "contact" },
  email: { label: "Email address", group: "contact" },
  upi: { label: "UPI ID", group: "financial" },
  account: { label: "Bank account number", group: "financial" },
  ifsc: { label: "IFSC code", group: "financial" },
  domain: { label: "Website address", group: "web" },
  shortlink: { label: "Shortened link", group: "web" },
  ip: { label: "IP address", group: "web" },
  bank: { label: "Bank named", group: "organisation" },
  government: { label: "Government body or utility named", group: "organisation" },
  courier: { label: "Courier named", group: "organisation" },
  payment_app: { label: "Payment app named", group: "organisation" },
  otp: { label: "OTP in message", group: "details" },
  amount: { label: "Amount", group: "details" },
  date: { label: "Date or time", group: "details" },
  deadline: { label: "Deadline wording", group: "details" },
  order: { label: "Order or reference number", group: "details" },
};

export const GROUP_LABEL: Record<EntityGroup, string> = {
  contact: "Contact details",
  financial: "Payment details",
  web: "Links and addresses",
  organisation: "Organisations named",
  details: "Other details",
};

export type EntityMeta = Record<string, string | boolean>;

export interface Entity {
  id: string;
  kind: EntityKind;
  /** Normalized value (for example +919000011122, lower-case UPI ID, host name). */
  value: string;
  /** Text to show the user. Always rendered as plain text. */
  display: string;
  /** Cross-incident matching key, or null when the entity must never link reports. */
  key: string | null;
  /** Spans in the ORIGINAL text. */
  spans: Span[];
  /** Spans in the normalized text (internal use). */
  nspans: Span[];
  source: "rules" | "ai";
  meta?: EntityMeta;
}

export type Level = "low" | "medium" | "high";

export type RuleCategory = "script" | "action" | "link" | "pressure";

export interface Reason {
  id: string;
  title: string;
  why: string;
  points: number;
  category: RuleCategory;
  /** Spans in ORIGINAL text that triggered the rule. */
  spans: Span[];
}

export type ThreatType =
  | "electricity"
  | "kyc"
  | "courier"
  | "lottery"
  | "job"
  | "investment"
  | "digital_arrest"
  | "fine"
  | "refund"
  | "apk"
  | "remote_access";

export type ActionType = "call" | "click" | "install" | "pay" | "share_secret";

export interface Tactics {
  threats: ThreatType[];
  urgency: boolean;
  actions: ActionType[];
  payment: "upi" | "account" | "none";
  orgCategory: "bank" | "government" | "courier" | "payment_app" | "none";
  link: "none" | "short" | "domain" | "ip";
  apk: boolean;
}

export type ScriptClass = "latin" | "devanagari" | "mixed";

export interface Assessment {
  level: Level;
  score: number;
  reasons: Reason[];
  /** Advice phrases such as "never share your OTP". They never change the score. */
  advisory: Span[];
  tactics: Tactics;
  checked: string[];
}

export interface SharedIdentifier {
  key: string;
  kind: EntityKind;
  display: string;
}

export type SegStatus = "kept" | "changed" | "plain";
export interface Seg {
  text: string;
  status: SegStatus;
  /** "same" = same identifier on both sides, "swapped" = identifier changed. */
  idState?: "same" | "swapped";
}

export interface DiffChange {
  label: string;
  from: string | null;
  to: string | null;
  /** Matching key of the old identifier, when it had one. */
  fromKey?: string | null;
}

export interface Diff {
  newSegs: Seg[];
  oldSegs: Seg[];
  keptPhrases: string[];
  sameIds: { label: string; value: string }[];
  changes: DiffChange[];
}

export interface MatchItem {
  reportId: string;
  tier: "linked" | "similar";
  shared: SharedIdentifier[];
  textSim: number;
  tacticSim: number;
  tacticsInCommon: string[];
  diff: Diff;
}

export interface EntityHit {
  reportIds: string[];
  categories: string[];
}

export interface MatchResult {
  linked: MatchItem[];
  similar: MatchItem[];
  /** Entity id -> sample reports containing the same normalized identifier. */
  entityHits: Record<string, EntityHit>;
  note: string | null;
}

export type AiEntityKind = Extract<EntityKind, "phone" | "email" | "upi" | "account" | "ifsc" | "domain" | "shortlink" | "ip">;

export interface AiAdvice {
  risk: Level;
  scamType: string;
  reasoning: string;
  impersonated: string[];
  entities: { kind: AiEntityKind; value: string }[];
  signals: { label: string; quote: string }[];
}

export interface AnalysisResult {
  text: string;
  script: ScriptClass;
  entities: Entity[];
  assessment: Assessment;
  matches: MatchResult;
  /** Where the final level came from. */
  levelSource: "rules" | "ai";
  ai: AiAdvice | null;
}

export interface SeedReport {
  id: string;
  category: string;
  categoryLabel: string;
  title: string;
  text: string;
}
