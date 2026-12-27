/** Damage Control: one merged, ordered checklist. Deterministic. No LLM involved. */

export interface DamageFlags {
  clicked: boolean;
  apk: boolean;
  otp: boolean;
  money: boolean;
}

export interface DamageStep {
  id: string;
  text: string;
}

export interface DamagePlan {
  steps: DamageStep[];
  note: string;
}

export const DAMAGE_OPTIONS: { key: keyof DamageFlags; label: string }[] = [
  { key: "clicked", label: "I clicked the link" },
  { key: "apk", label: "I installed an app (APK)" },
  { key: "otp", label: "I shared an OTP or PIN" },
  { key: "money", label: "I sent money" },
];

export function damagePlan(f: DamageFlags): DamagePlan {
  const any = f.clicked || f.apk || f.otp || f.money;
  const steps: DamageStep[] = [];

  if (!any) {
    return {
      steps: [
        { id: "no-reply", text: "Do not reply, click anything or call the number in the message." },
        { id: "verify", text: "If you want to check the claim, open the official app or type the website address yourself, or call the number printed on your card or bill." },
        { id: "block", text: "Block the sender. You can report the message at cybercrime.gov.in or on the 1930 helpline." },
      ],
      note: "Tick anything that has already happened to get the steps in the right order.",
    };
  }

  if (f.apk) {
    steps.push({
      id: "disconnect",
      text: "Disconnect this phone first. Switch on airplane mode, or turn off Wi-Fi and mobile data. Do not open the app again.",
    });
  }

  if (f.apk || f.money || f.otp) {
    const lead = f.apk ? "From another phone, call" : "Call";
    const who = f.money || f.apk ? "your bank and 1930 (the cyber crime helpline)" : "your bank";
    const urgency = f.money ? " right now" : "";
    const ask = f.money || f.otp ? " Ask the bank to block or freeze the affected card or account." : "";
    steps.push({ id: "call", text: `${lead} ${who}${urgency}.${ask}` });
  }

  if (f.otp) {
    steps.push({ id: "pin", text: "Change the PIN or password you shared, and any other PIN that matches it." });
  }

  if (f.money) {
    steps.push({ id: "evidence", text: "Keep the transaction ID, screenshots and this message. Do not delete them." });
    steps.push({ id: "report", text: "Report it at cybercrime.gov.in. Type the address yourself rather than opening it from a message." });
  }

  if (f.clicked) {
    steps.push({
      id: "calm",
      text: f.apk || f.money || f.otp
        ? "If the link opened a page, close it and enter nothing on it."
        : "Stay calm. Close the page and enter nothing on it: no OTP, PIN, card or login details.",
    });
  }

  steps.push({ id: "watch", text: "Watch your account and SMS alerts over the next few days. Tell your bank about any transaction you do not recognise." });

  return {
    steps,
    note: "Acting fast helps, but nobody can promise that money will be recovered.",
  };
}
