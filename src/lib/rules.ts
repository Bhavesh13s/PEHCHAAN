import { ORGS, isGovHost, officialHostFor } from "./orgs";
import type { Normalized } from "./normalize";
import type { Entity, RuleCategory, Span } from "./types";

export interface RuleCtx {
  n: Normalized;
  t: string;
  entities: Entity[];
}

export interface Rule {
  id: string;
  title: string;
  why: string;
  weight: number;
  category: RuleCategory;
  /** A critical signal counts as two independent signals for the High gate. */
  critical?: boolean;
  /** Returns spans in NORMALIZED text. */
  detect: (c: RuleCtx) => Span[];
}

const W = "[^.\\n!?।]";

function find(re: RegExp, t: string): Span[] {
  const out: Span[] = [];
  for (const m of t.matchAll(re)) {
    const s = m.index ?? 0;
    if (m[0].length) out.push({ start: s, end: s + m[0].length });
  }
  return out;
}

export function sentenceRange(t: string, i: number): [number, number] {
  let s = i;
  while (s > 0 && !/[.!?\n।]/.test(t[s - 1])) s--;
  let e = i;
  while (e < t.length && !/[.!?\n।]/.test(t[e])) e++;
  return [s, e];
}

const NEGATION =
  /\b(?:do not|don'?t|dont|never|do n't|must not|should not|shouldn'?t|not to|no one|nobody|avoid|kabhi nahi|kisi se share na|mat\s+(?:share|batao|bata|dijiye|do))\b|मत|कभी नहीं|न करें|ना करें|न बताएं|न बताएँ|न दें|नका|कधीही|नये|देऊ नका/i;
const NEGATION_AFTER = /^[^\n]{0,25}?(?:न करें|ना करें|न करे|मत|नहीं|नका|नये|नको|\bmat\b|\bna (?:karein|karo|kare)\b|\bnahi (?:karein|karna)\b)/i;
const DELIVERY_EXCEPTION =
  /(?:with|to)\s+(?:the\s+)?(?:delivery|rider|courier)|only\s+at\s+(?:the\s+time\s+of\s+)?delivery/i;

/** True when the matched request sits in a sentence that tells you NOT to do it. */
function isNegated(t: string, s: number, e: number): boolean {
  const [ss, se] = sentenceRange(t, s);
  const before = t.slice(ss, e);
  if (NEGATION.test(before)) return true;
  // Hindi, Marathi and Hinglish put the negation AFTER the verb: "OTP शेयर न करें", "OTP share na karein".
  if (NEGATION_AFTER.test(t.slice(e, se))) return true;
  return DELIVERY_EXCEPTION.test(t.slice(ss, se));
}

function negatable(re: RegExp, t: string): { hits: Span[]; advisory: Span[] } {
  const hits: Span[] = [];
  const advisory: Span[] = [];
  for (const sp of find(re, t)) (isNegated(t, sp.start, sp.end) ? advisory : hits).push(sp);
  return { hits, advisory };
}

const OTP_WORDS = "(?:otp|one[- ]time password|pin|cvv|mpin|upi pin|password|passcode|ओटीपी|पिन|पासवर्ड|सीव्हीव्ही)";
export const OTP_REQUEST_RE = new RegExp(
  `(?:share|send|tell|give|provide|forward|read(?: out)?|reply(?: with)?|bata\\w*|batao|bhej\\w*|बताएं|बताइए|बताओ|बता\\s*दीजिए|भेजें|भेजिए|शेयर|साझा|सांगा|सांगावा|पाठवा|द्या)${W}{0,35}${OTP_WORDS}|${OTP_WORDS}${W}{0,25}(?:bata\\w*|batao|bhej\\w*|share kar\\w*|बता\\w*|भेज\\w*|सांगा|पाठवा|शेयर)`,
  "gi",
);
const SENSITIVE_RE = new RegExp(
  `(?:send|share|enter|submit|update|verify|provide|confirm|fill|bhejein|batayein|बताएं|भेजें|दर्ज करें|भरा)${W}{0,40}(?:card (?:number|details|no)|debit card|credit card|cvv|aadhaar|aadhar|pan (?:card|number|no)|net ?banking|internet banking|login (?:id|details|credentials)|atm pin|kyc details|आधार|पैन|कार्ड (?:नंबर|डिटेल)|पासवर्ड)`,
  "gi",
);
const REMOTE_RE = /anydesk|team\s?viewer|quick\s?support|rustdesk|ammyy|airdroid|screen[- ]?shar\w*/gi;

const ELEC = "(?:electricity|electric|power supply|power connection|bijli|bijlee|vidyut|meter|mahavitaran|msedcl|mseb|mahadiscom|बिजली|वीज|विद्युत|महावितरण|मीटर)";
const CUT =
  "(?:disconnect\\w*|switch(?:ed)?\\s?off|cut\\s?off|\\bcut\\b|suspend\\w*|block\\w*|terminat\\w*|kat\\s?(?:jayega|jaega|dega|denge|jayegi)|katega|band\\s?(?:ho|kar)\\w*|कट|कटेगा|काट\\w*|बंद|खंडित|कापले|कापला|तोड\\w*)";

const COUR = "(?:parcel|package|courier|delivery|shipment|consignment|speed post|पार्सल|पैकेज|कुरियर|डिलिव्हरी|डिलीवरी)";
const COUR_ISSUE =
  "(?:held|stuck|on hold|undelivered|not delivered|could not be delivered|couldn'?t be delivered|unable to deliver|failed|pending|customs|incomplete|address (?:is )?(?:incomplete|incorrect|wrong)|reschedul\\w*|redeliver\\w*|रोक|अटक|अधूरा|अपूर्ण|थांबवले|रोका)";
const COUR_PAY = "(?:fee|charges?|pay\\w*|update (?:your )?address|शुल्क|भुगतान|भरा|भरें|पेमेंट)";

function linkEntities(c: RuleCtx) {
  return c.entities.filter((e) => e.kind === "domain" || e.kind === "shortlink" || e.kind === "ip");
}

function spansOf(ents: Entity[]): Span[] {
  return ents.flatMap((e) => e.nspans);
}

function namedOrgs(c: RuleCtx) {
  const ids = new Set(c.entities.filter((e) => e.meta?.orgId).map((e) => String(e.meta?.orgId)));
  return ORGS.filter((o) => ids.has(o.id));
}

const SUSP_TLD = new Set(["xyz", "top", "club", "click", "icu", "cfd", "sbs", "buzz", "vip", "tk", "ml", "ga", "cf", "gq", "pw", "link", "work", "fun", "rest", "apk"]);
const LOOKALIKE = /(?:bill|kyc|update|verif|secure|refund|claim|reward|login|helpdesk|support|care|customer|redeem|prize|lucky|offer|bank|bijli|electric|ebill|parcel|track|deliver|redeliver)/;

function isOfficialAnywhere(host: string): boolean {
  return isGovHost(host) || ORGS.some((o) => officialHostFor(host, o));
}

export const RULES: Rule[] = [
  {
    id: "electricity_disconnect",
    title: "Electricity disconnection threat",
    why: "Messages that say your power will be cut unless you act now are a very common script.",
    weight: 32,
    category: "script",
    detect: ({ t }) => find(new RegExp(`${ELEC}${W}{0,80}${CUT}|${CUT}${W}{0,80}${ELEC}`, "gi"), t),
  },
  {
    id: "kyc_expiry",
    title: "KYC or PAN update threat",
    why: "Banks do not ask you to finish KYC through a link in a message that threatens to block your account.",
    weight: 24,
    category: "script",
    detect: ({ t }) =>
      find(
        new RegExp(
          `(?:kyc|केवायसी)${W}{0,80}(?:expir|updat|pending|suspend|block|verif|incomplet|अपडेट|बंद|ब्लॉक|समाप्त|मुदत)|(?:expir|updat|pending|suspend|block|verif|अपडेट|बंद|ब्लॉक)${W}{0,60}(?:kyc|केवायसी)|pan (?:card )?(?:will be )?(?:block|suspend|inactive|inoperative|deactivat)\\w*`,
          "gi",
        ),
        t,
      ),
  },
  {
    id: "courier_fee",
    title: "Held parcel and a fee",
    why: "A parcel that is 'held' until you pay a small fee or update your address through a link is a known script.",
    weight: 24,
    category: "script",
    detect: ({ t }) =>
      find(
        new RegExp(
          `${COUR}[^\\n]{0,100}${COUR_ISSUE}[^\\n]{0,100}${COUR_PAY}|(?:redelivery|re-delivery|customs|delivery) (?:fee|charges?|duty)`,
          "gi",
        ),
        t,
      ),
  },
  {
    id: "lottery_prize",
    title: "Lottery or prize claim",
    why: "You are told you won something you never entered. Real prizes do not ask you to pay first.",
    weight: 30,
    category: "script",
    detect: ({ t }) =>
      find(
        /lottery|lucky draw|jackpot|\bkbc\b|you (?:have )?(?:just )?won\b|you(?:'| a)re (?:the )?(?:lucky )?winner|prize money|congratulations?[^.\n]{0,60}(?:won|prize|reward|gift)|लॉटरी|इनाम|बक्षीस|लकी ड्रॉ|जीते|जीता|जीती|जिंकले|जिंकलात/gi,
        t,
      ),
  },
  {
    id: "job_task",
    title: "Easy-money job or task offer",
    why: "Part-time or work-from-home jobs that pay daily for simple tasks are a common way to collect 'deposits'.",
    weight: 24,
    category: "script",
    detect: ({ t }) =>
      find(
        /part[- ]time|work from home|\bwfh\b|online job|daily (?:income|earning)|earn (?:up to )?(?:₹|rs\.?)\s?[\d,]+ (?:per|a|daily|every)|(?:like|task|subscribe)[^.\n]{0,40}(?:earn|paid|commission|कमा)|घर बैठे कमा|घरबसल्या कमवा|पार्ट टाइम/gi,
        t,
      ),
  },
  {
    id: "investment_returns",
    title: "Guaranteed investment returns",
    why: "Nobody can guarantee returns. Tips groups that promise fixed profits are a common script.",
    weight: 26,
    category: "script",
    detect: ({ t }) =>
      find(
        new RegExp(
          `guaranteed (?:returns?|profits?)|double your money|\\d+\\s?x returns|\\bvip (?:group|tips)|daily profit|\\d+\\s?% (?:daily|weekly|monthly)|(?:ipo|stock|share market|trading|crypto|bitcoin)${W}{0,60}(?:tips?|group|guarantee\\w*|profit|doubl\\w*)|मुनाफा|दुगना|गुंतवणूक.{0,20}परतावा`,
          "gi",
        ),
        t,
      ),
  },
  {
    id: "digital_arrest",
    title: "Police, customs or 'digital arrest' threat",
    why: "No agency arrests people over a call or message, or asks for money to close a case.",
    weight: 56,
    category: "script",
    critical: true,
    detect: ({ t }) =>
      find(
        /digital arrest|narcotics|illegal items? in (?:your )?parcel|money laundering|arrest warrant|डिजिटल अरेस्ट|मनी लॉन्ड्रिंग|डिजिटल अटक/gi,
        t,
      ),
  },
  {
    id: "fine_challan",
    title: "Traffic fine or e-challan payment",
    why: "Fake challan messages push you to pay a fine on a look-alike website.",
    weight: 22,
    category: "script",
    detect: ({ t }) =>
      find(new RegExp(`(?:e-?challan|traffic (?:fine|challan)|parivahan|ई-?चालान)${W}{0,80}(?:pay|unpaid|pending|fine|overdue|भरा|भुगतान|बकाया)`, "gi"), t),
  },
  {
    id: "refund_reward",
    title: "Refund, cashback or expiring reward points",
    why: "Refunds and reward points that expire 'today' unless you click are used to get you to a fake page.",
    weight: 14,
    category: "script",
    detect: ({ t }) =>
      find(
        new RegExp(
          `(?:refund|cashback|reward points?|रिवॉर्ड|रिफंड|कैशबैक)${W}{0,80}(?:expir\\w*|claim|redeem|click|link|apk|क्लिक|लिंक|तुरंत|आज)|(?:expir\\w*|redeem|claim)${W}{0,40}(?:reward points?|cashback|refund)`,
          "gi",
        ),
        t,
      ),
  },
  {
    id: "apk_install",
    title: "Asks you to download or install an app",
    why: "Apps installed from a message link (APK files) can read your SMS and OTPs. Real banks use the Play Store or App Store.",
    weight: 30,
    category: "action",
    detect: ({ t, entities }) => {
      const urlSpans = spansOf(linkEntities({ t, entities } as RuleCtx));
      const hits = find(
        new RegExp(
          `\\bapk\\b|(?:download|install)\\w*${W}{0,25}(?:app|application|apk|software|ऐप|ॲप|एप्लीकेशन)|(?:ऐप|ॲप|ऍप|एप)\\s*(?:डाउनलोड|इंस्टॉल|इन्स्टॉल)|डाउनलोड\\s*(?:करें|करा|करो)`,
          "gi",
        ),
        t,
      );
      return hits.filter((h) => {
        if (urlSpans.some((u) => h.start < u.end && u.start < h.end)) return false;
        const [ss, se] = sentenceRange(t, h.start);
        return !/play store|app store|google play/i.test(t.slice(ss, se));
      });
    },
  },
  {
    id: "apk_link_file",
    title: "The link points to an app file (.apk)",
    why: "A link that downloads an .apk file installs an app outside the official stores.",
    weight: 36,
    category: "link",
    detect: (c) => spansOf(linkEntities(c).filter((e) => e.meta?.apk === true)),
  },
  {
    id: "remote_access",
    title: "Asks you to install a screen-sharing tool",
    why: "Screen-sharing tools let someone watch your screen and approve payments.",
    weight: 38,
    category: "action",
    critical: true,
    detect: ({ t }) => negatable(REMOTE_RE, t).hits,
  },
  {
    id: "otp_request",
    title: "Asks you to share an OTP, PIN or password",
    why: "Nobody genuine will ask you to tell or send them an OTP, PIN or password.",
    weight: 30,
    category: "action",
    // A courier asking for the delivery OTP at the door is normal.
    detect: ({ t }) => negatable(OTP_REQUEST_RE, t).hits.filter((s) => !/delivery (?:otp|code|pin)/i.test(t.slice(s.start, s.end))),
  },
  {
    id: "pin_to_receive",
    title: "Asks for your PIN to receive money",
    why: "A UPI PIN is only needed to send money, never to receive it.",
    weight: 60,
    category: "action",
    critical: true,
    detect: ({ t }) =>
      negatable(/(?:enter|type|use|put)[^.\n]{0,30}(?:upi pin|mpin|pin)\b[^.\n]{0,40}(?:receive|get|claim|credit|refund|cashback)|(?:receive|claim|get)[^\n]{0,60}(?:enter|type|use)[^.\n]{0,20}(?:upi pin|mpin)/gi, t).hits,
  },
  {
    id: "code_readback",
    title: "Asks you to read back a code you received",
    why: "A code sent to your phone protects your account. A genuine caller does not ask for it.",
    weight: 56,
    category: "action",
    critical: true,
    detect: ({ t }) =>
      negatable(/(?:tell|share|send|read|forward|give)\b[^.\n]{0,40}\bcode\b[^.\n]{0,20}(?:you(?:'ve| have)? (?:just )?(?:received|got)|sent to your)/gi, t).hits,
  },
  {
    id: "sensitive_info",
    title: "Asks for card, Aadhaar or login details",
    why: "Banks and government offices do not collect card numbers, CVV or passwords by message.",
    weight: 28,
    category: "action",
    detect: ({ t }) => negatable(SENSITIVE_RE, t).hits,
  },
  {
    id: "pay_to_payee",
    title: "Asks you to pay or deposit to a payment ID",
    why: "You are asked to send money, or a 'fee', to a UPI ID or account named in the message.",
    weight: 22,
    category: "action",
    detect: ({ t, entities }) => {
      const payees = entities.filter((e) => e.kind === "upi" || e.kind === "account");
      const verb =
        /\b(?:pay|send|transfer|deposit|remit)\b|\b(?:fees?|charges?|registration|processing|verification|refundable|advance)\b|भुगतान|शुल्क|जमा|भरा|भरें|भेजें|पाठवा|भरणा|bhejein|bhejo|bhugtan/gi;
      const out: Span[] = [];
      for (const p of payees) {
        for (const ns of p.nspans) {
          const [ss, se] = sentenceRange(t, ns.start);
          const sentence = t.slice(ss, se);
          if (/successful|debited|credited|received|completed|processed|यशस्वी|सफल|धन्यवाद/i.test(sentence)) continue;
          const vs = find(verb, sentence).filter((v) => Math.abs(v.start + ss - ns.start) < 110);
          if (vs.length) {
            out.push({ start: vs[0].start + ss, end: vs[0].end + ss }, ns);
          }
        }
      }
      return out;
    },
  },
  {
    id: "contact_personal_number",
    title: "Asks you to call or message a personal mobile number",
    why: "Banks, power companies and couriers do not ask you to phone a personal mobile number to avoid a penalty.",
    weight: 18,
    category: "action",
    detect: ({ t, entities }) => {
      const out: Span[] = [];
      const before = /(?:call|contact|whatsapp|whats app|msg|message|text|sms|dial|reach|संपर्क|कॉल|फोन|फ़ोन|मैसेज|संदेश|व्हाट्सएप|बोलवा)[^\n]{0,30}$/i;
      const after = /^[\s,:]{0,3}(?:पर कॉल|पर संपर्क|वर कॉल|वर संपर्क|par call|pe call|call karein|संपर्क करें|कॉल करें|कॉल करा)/i;
      for (const p of entities.filter((e) => e.kind === "phone")) {
        for (const ns of p.nspans) {
          const lead = t.slice(Math.max(0, ns.start - 45), ns.start);
          const trail = t.slice(ns.end, ns.end + 25);
          const m = before.exec(lead);
          if (m) out.push({ start: ns.start - m[0].length, end: ns.start }, ns);
          else if (after.test(trail)) out.push(ns);
        }
      }
      return out;
    },
  },
  {
    id: "click_link",
    title: "Tells you to tap or open a link",
    why: "Scam messages push you to open a link rather than use the official app or website you already know.",
    weight: 8,
    category: "action",
    detect: (c) => {
      const out: Span[] = [];
      const verb = /(?:click|tap|open|visit|follow|log ?in|login|go to|update (?:at|here|now)|verify (?:at|here|now)|क्लिक|लिंक|खोलें|उघडा|भेट)[^.\n]{0,40}$/i;
      for (const l of linkEntities(c)) {
        for (const ns of l.nspans) {
          const m = verb.exec(c.t.slice(Math.max(0, ns.start - 50), ns.start));
          if (m) out.push({ start: ns.start - m[0].length, end: ns.start }, ns);
        }
      }
      return out;
    },
  },
  {
    id: "shortened_link",
    title: "Link is shortened",
    why: "A shortened link hides where it goes. Official alerts rarely use them.",
    weight: 16,
    category: "link",
    detect: (c) => spansOf(c.entities.filter((e) => e.kind === "shortlink")),
  },
  {
    id: "ip_link",
    title: "Link uses a number address, not a name",
    why: "Genuine services use a website name. A raw IP address is a warning sign.",
    weight: 26,
    category: "link",
    detect: (c) => spansOf(c.entities.filter((e) => e.kind === "ip")),
  },
  {
    id: "link_userinfo",
    title: "Link hides its real destination",
    why: "A link with '@' before the host can show a trusted name first while going somewhere else.",
    weight: 26,
    category: "link",
    detect: (c) => spansOf(linkEntities(c).filter((e) => e.meta?.userinfo === true)),
  },
  {
    id: "link_punycode",
    title: "Link uses look-alike characters",
    why: "Addresses that start with xn-- can imitate a real name with similar-looking letters.",
    weight: 14,
    category: "link",
    detect: (c) => spansOf(linkEntities(c).filter((e) => e.meta?.punycode === true)),
  },
  {
    id: "suspicious_tld",
    title: "Link ends in a cheap, often abused extension",
    why: "Extensions such as .xyz, .top or .click are cheap and often used for throw-away scam sites.",
    weight: 12,
    category: "link",
    detect: (c) => spansOf(linkEntities(c).filter((e) => e.kind === "domain" && SUSP_TLD.has(String(e.meta?.tld ?? "")))),
  },
  {
    id: "lookalike_domain",
    title: "Website name looks made up to imitate a service",
    why: "Names stuffed with words like bill, kyc, update or refund, joined by hyphens, are typical of look-alike sites.",
    weight: 12,
    category: "link",
    detect: (c) =>
      spansOf(
        linkEntities(c).filter((e) => {
          if (e.kind !== "domain") return false;
          const host = String(e.meta?.host ?? e.value);
          if (isOfficialAnywhere(host)) return false;
          const label = host.split(".").slice(0, -1).join(".");
          return label.includes("-") && LOOKALIKE.test(label);
        }),
      ),
  },
  {
    id: "org_link_mismatch",
    title: "Link is not the usual website of the organisation named",
    why: "The message names an organisation, but the link goes to a website Pehchaan does not know as theirs. Check through the official app.",
    weight: 20,
    category: "link",
    detect: (c) => {
      const orgs = namedOrgs(c).filter((o) => o.official?.length);
      const links = linkEntities(c).filter((e) => e.kind === "domain");
      if (!orgs.length || !links.length) return [];
      const bad = links.filter((l) => {
        const host = String(l.meta?.host ?? l.value);
        return !isGovHost(host) && !orgs.some((o) => officialHostFor(host, o));
      });
      return spansOf(bad);
    },
  },
  {
    id: "urgency",
    title: "Pressure to act quickly",
    why: "Scams create a deadline so you act before you think. On its own this is not enough to call a message a scam.",
    weight: 8,
    category: "pressure",
    detect: ({ t }) =>
      find(
        /\burgent(?:ly)?\b|\bimmediately\b|right now|within \d+\s*(?:hours?|hrs|minutes?|mins)|today only|last (?:chance|warning|day)|expires? (?:today|tonight)|\btonight\b|\basap\b|\bturant\b|\bjaldi\b|aaj raat|aaj hi|तुरंत|अभी|आज ही|आज रात|ताबडतोब|लगेच|त्वरित|आजच|\d+\s*(?:घंटे|तास)/gi,
        t,
      ),
  },
  {
    id: "threat_consequence",
    title: "Threat of blocking, closing or legal action",
    why: "Threats of blocked accounts or legal action are used to frighten you. A bank or office would write to you formally.",
    weight: 10,
    category: "pressure",
    detect: ({ t }) =>
      find(
        new RegExp(
          `(?:account|card|sim|number|connection|service|upi|wallet)${W}{0,30}(?:will be|shall be|going to be|may be)${W}{0,15}(?:block\\w*|suspend\\w*|freez\\w*|frozen|clos\\w+|deactivat\\w*|terminat\\w*|disconnect\\w*)|(?:खाता|खाते|सिम|कार्ड|कनेक्शन)${W}{0,30}(?:बंद|ब्लॉक|निलंबित|खंडित)|legal action|\\barrest\\w*|fir (?:will be )?(?:filed|registered)|case (?:will be )?(?:filed|registered)|गिरफ्तार|कानूनी कार्रवाई|कायदेशीर कारवाई|अटक`,
          "gi",
        ),
        t,
      ),
  },
  {
    id: "prompt_injection",
    title: "Message contains instructions aimed at an AI tool",
    why: "Genuine messages do not talk to analysis tools. Pehchaan treats this text as plain data and does not obey it.",
    weight: 10,
    category: "pressure",
    detect: ({ t }) =>
      find(
        /ignore (?:all |any |the )?(?:previous|prior|above|earlier) (?:instructions?|prompts?|rules)|disregard[^.\n]{0,30}instructions|you are (?:now )?(?:an? )?(?:ai|assistant|chatgpt|language model)|system prompt|mark (?:this )?(?:message )?as (?:safe|low|genuine|legit)|reply with json|<\/?(?:system|instructions?|message)>|jailbreak/gi,
        t,
      ),
  },
];

/** Advice phrases such as "never share your OTP". Reported to the user, never scored. */
export function findAdvisory(t: string): Span[] {
  return [...negatable(OTP_REQUEST_RE, t).advisory, ...negatable(SENSITIVE_RE, t).advisory, ...negatable(REMOTE_RE, t).advisory];
}
