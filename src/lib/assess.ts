import { RISK_CONFIG } from "./config";
import { toOriginal, type Normalized } from "./normalize";
import { RULES, findAdvisory } from "./rules";
import type { ActionType, Assessment, Entity, Level, Reason, Tactics, ThreatType } from "./types";

const THREAT_BY_RULE: Record<string, ThreatType> = {
  electricity_disconnect: "electricity",
  kyc_expiry: "kyc",
  courier_fee: "courier",
  lottery_prize: "lottery",
  job_task: "job",
  investment_returns: "investment",
  digital_arrest: "digital_arrest",
  fine_challan: "fine",
  refund_reward: "refund",
  apk_install: "apk",
  apk_link_file: "apk",
  remote_access: "remote_access",
};

const CHECKED = [
  "Phone numbers, emails, UPI IDs, bank accounts and IFSC codes",
  "Links, website names, shortened links and IP addresses",
  "Requests for an OTP, PIN, password or card details",
  "Fraud scripts: electricity, KYC, courier, lottery, job, investment, fines, police threats",
  "App downloads (APK files) and screen-sharing tools",
  "Whether a link matches the organisation the message names",
];

export function levelRank(l: Level): number {
  return l === "high" ? 2 : l === "medium" ? 1 : 0;
}
export function maxLevel(a: Level, b: Level): Level {
  return levelRank(a) >= levelRank(b) ? a : b;
}

function buildTactics(reasons: Reason[], entities: Entity[]): Tactics {
  const ids = new Set(reasons.map((r) => r.id));
  const threats = [...new Set(reasons.map((r) => THREAT_BY_RULE[r.id]).filter(Boolean))] as ThreatType[];
  const actions: ActionType[] = [];
  if (ids.has("contact_personal_number")) actions.push("call");
  if (ids.has("click_link") || ids.has("shortened_link") || ids.has("apk_link_file")) actions.push("click");
  if (ids.has("apk_install") || ids.has("apk_link_file") || ids.has("remote_access")) actions.push("install");
  if (ids.has("pay_to_payee")) actions.push("pay");
  if (ids.has("otp_request") || ids.has("sensitive_info")) actions.push("share_secret");
  const hasUpi = entities.some((e) => e.kind === "upi");
  const hasAcct = entities.some((e) => e.kind === "account");
  const orgKinds = entities.map((e) => e.kind);
  const orgCategory = orgKinds.includes("bank")
    ? "bank"
    : orgKinds.includes("government")
      ? "government"
      : orgKinds.includes("courier")
        ? "courier"
        : orgKinds.includes("payment_app")
          ? "payment_app"
          : "none";
  const link = entities.some((e) => e.kind === "ip")
    ? "ip"
    : entities.some((e) => e.kind === "shortlink")
      ? "short"
      : entities.some((e) => e.kind === "domain")
        ? "domain"
        : "none";
  return {
    threats,
    urgency: ids.has("urgency"),
    actions,
    payment: hasUpi ? "upi" : hasAcct ? "account" : "none",
    orgCategory,
    link,
    apk: ids.has("apk_install") || ids.has("apk_link_file"),
  };
}

export function assess(n: Normalized, entities: Entity[]): Assessment {
  const ctx = { n, t: n.text, entities };
  const reasons: Reason[] = [];
  let criticalCount = 0;
  for (const rule of RULES) {
    const spans = rule.detect(ctx);
    if (!spans.length) continue;
    if (rule.critical) criticalCount++;
    reasons.push({
      id: rule.id,
      title: rule.title,
      why: rule.why,
      points: rule.weight,
      category: rule.category,
      spans: spans.map((s) => toOriginal(n, s.start, s.end)),
    });
  }
  reasons.sort((a, b) => b.points - a.points);
  const score = reasons.reduce((a, r) => a + r.points, 0);
  const independent = reasons.filter((r) => r.category !== "pressure").length + criticalCount;
  let level: Level = "low";
  if (score >= RISK_CONFIG.highMin && independent >= 2) level = "high";
  else if (score >= RISK_CONFIG.mediumMin && independent >= 1) level = "medium";

  return {
    level,
    score,
    reasons,
    advisory: findAdvisory(n.text).map((s) => toOriginal(n, s.start, s.end)),
    tactics: buildTactics(reasons, entities),
    checked: CHECKED,
  };
}
