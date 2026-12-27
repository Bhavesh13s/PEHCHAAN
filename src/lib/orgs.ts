import type { EntityKind } from "./types";

/**
 * Organisations that scammers commonly name. Naming one is only a claim:
 * Pehchaan cannot tell whether the sender is real, so wording says "named", not "fake".
 * Latin patterns use \b; Devanagari patterns are plain substrings.
 */
export interface OrgDef {
  id: string;
  name: string;
  kind: Extract<EntityKind, "bank" | "government" | "courier" | "payment_app">;
  pattern: string;
  /** Domains this organisation is known to use. Used for a "different website" check. */
  official?: string[];
}

export const ORGS: OrgDef[] = [
  { id: "sbi", name: "SBI", kind: "bank", pattern: "\\b(?:sbi|state bank of india|yono)\\b|एसबीआई|भारतीय स्टेट बैंक|स्टेट बँक|स्टेट बैंक", official: ["sbi.co.in", "onlinesbi.sbi", "sbi.bank.in", "yonosbi.com"] },
  { id: "hdfc", name: "HDFC Bank", kind: "bank", pattern: "\\bhdfc(?: bank)?\\b|एचडीएफसी", official: ["hdfcbank.com", "hdfc.com"] },
  { id: "icici", name: "ICICI Bank", kind: "bank", pattern: "\\bicici(?: bank)?\\b|आईसीआईसीआई", official: ["icicibank.com"] },
  { id: "axis", name: "Axis Bank", kind: "bank", pattern: "\\baxis bank\\b|\\baxis\\b(?=[^.\\n]{0,30}\\b(?:bank|a\\/c|account|card)\\b)|ऍक्सिस बँक|एक्सिस बैंक", official: ["axisbank.com"] },
  { id: "pnb", name: "Punjab National Bank", kind: "bank", pattern: "\\bpnb\\b|punjab national bank|पंजाब नैशनल बैंक", official: ["pnbindia.in"] },
  { id: "kotak", name: "Kotak Mahindra Bank", kind: "bank", pattern: "\\bkotak(?: mahindra)?(?: bank)?\\b|कोटक", official: ["kotak.com"] },
  { id: "bob", name: "Bank of Baroda", kind: "bank", pattern: "\\bbank of baroda\\b|\\bbob\\b|बँक ऑफ बडोदा|बैंक ऑफ बड़ौदा", official: ["bankofbaroda.in", "bankofbaroda.com"] },
  { id: "canara", name: "Canara Bank", kind: "bank", pattern: "\\bcanara(?: bank)?\\b|केनरा", official: ["canarabank.com"] },
  { id: "union", name: "Union Bank of India", kind: "bank", pattern: "\\bunion bank(?: of india)?\\b", official: ["unionbankofindia.co.in"] },
  { id: "yes", name: "Yes Bank", kind: "bank", pattern: "\\byes bank\\b", official: ["yesbank.in"] },
  { id: "indiapost", name: "India Post", kind: "courier", pattern: "\\bindia ?post\\b|\\bspeed post\\b|भारतीय डाक|डाक विभाग|इंडिया पोस्ट|भारतीय टपाल|टपाल खाते", official: ["indiapost.gov.in"] },
  { id: "dtdc", name: "DTDC", kind: "courier", pattern: "\\bdtdc\\b|डीटीडीसी" },
  { id: "bluedart", name: "Blue Dart", kind: "courier", pattern: "\\bblue ?dart\\b" },
  { id: "delhivery", name: "Delhivery", kind: "courier", pattern: "\\bdelhivery\\b" },
  { id: "fedex", name: "FedEx", kind: "courier", pattern: "\\bfedex\\b" },
  { id: "dhl", name: "DHL", kind: "courier", pattern: "\\bdhl\\b" },
  { id: "ecom", name: "Ecom Express", kind: "courier", pattern: "\\becom express\\b|\\bxpressbees\\b" },
  { id: "electricity", name: "Electricity board", kind: "government", pattern: "\\b(?:mahavitaran|msedcl|mseb|mahadiscom|bses|tata power|adani electricity|electricity (?:board|department|office)|vidyut vibhag|bijli vibhag|power department)\\b|महावितरण|विद्युत (?:विभाग|वितरण)|बिजली विभाग|बिजली बोर्ड|वीज वितरण|वीज मंडळ", official: ["mahadiscom.in", "mahavitaran.com", "bsesdelhi.com", "tatapower.com"] },
  { id: "incometax", name: "Income Tax Department", kind: "government", pattern: "income[- ]tax|\\bitr\\b|आयकर|इन्कम टॅक्स|इनकम टैक्स", official: ["incometax.gov.in"] },
  { id: "uidai", name: "UIDAI / Aadhaar", kind: "government", pattern: "\\buidai\\b|\\baadhaar\\b|\\baadhar\\b|आधार", official: ["uidai.gov.in"] },
  { id: "rbi", name: "RBI", kind: "government", pattern: "\\brbi\\b|reserve bank of india|रिज़र्व बैंक|रिझर्व्ह बँक" },
  { id: "police", name: "Police or cyber cell", kind: "government", pattern: "\\b(?:cyber ?(?:crime|cell)|police|cbi|narcotics|ncb|enforcement directorate)\\b|पुलिस|पोलीस|सीबीआई" },
  { id: "trai", name: "TRAI / Telecom department", kind: "government", pattern: "\\btrai\\b|department of telecom" },
  { id: "customs", name: "Customs", kind: "government", pattern: "\\bcustoms\\b|सीमा शुल्क|सीमाशुल्क" },
  { id: "epfo", name: "EPFO", kind: "government", pattern: "\\bepfo\\b|\\bpf office\\b" },
  { id: "transport", name: "Transport department (e-challan)", kind: "government", pattern: "\\be-?challan\\b|\\bparivahan\\b|\\brto\\b|ई-?चालान" },
  { id: "paytm", name: "Paytm", kind: "payment_app", pattern: "\\bpaytm\\b|पेटीएम" },
  { id: "phonepe", name: "PhonePe", kind: "payment_app", pattern: "\\bphone ?pe\\b|फोनपे" },
  { id: "gpay", name: "Google Pay", kind: "payment_app", pattern: "\\bgoogle ?pay\\b|\\bgpay\\b" },
  { id: "bhim", name: "BHIM", kind: "payment_app", pattern: "\\bbhim\\b" },
];

export function officialHostFor(host: string, org: OrgDef): boolean {
  return (org.official ?? []).some((d) => host === d || host.endsWith("." + d));
}

export function isGovHost(host: string): boolean {
  return /(?:^|\.)(?:gov|nic)\.in$/.test(host);
}
