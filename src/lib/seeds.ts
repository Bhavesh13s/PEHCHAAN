import type { SeedReport } from "./types";

/**
 * SAMPLE DATA. Twelve fictional past reports written for this demo.
 * Identifiers are deliberately fake: phone numbers start 90000, UPI handles are
 * @okexample or @fakebank, domains end in .example, the IFSC is EXMP0000123.
 * Nothing here comes from a real complaint. Entities are extracted from the
 * text at runtime by the same engine that analyses user messages.
 */
export const SEED_REPORTS: SeedReport[] = [
  {
    id: "R-101",
    category: "electricity",
    categoryLabel: "Electricity",
    title: "Power cut tonight, pay a small fee",
    text: "Dear consumer, your electricity connection will be disconnected tonight at 9:30 PM because last month's bill was not updated. Call Officer Rao on 90000 11122 immediately. Pay Rs 10 verification fee to bijli.support@okexample. - Electricity Department",
  },
  {
    id: "R-102",
    category: "electricity",
    categoryLabel: "Electricity",
    title: "Power supply cut, send screenshot",
    text: "URGENT: Power supply to your premises will be cut at 10 PM today as the previous bill payment is pending. Pay Rs 10 to bijli.support@okexample and send the screenshot to 9000033344 to stop it.",
  },
  {
    id: "R-103",
    category: "electricity",
    categoryLabel: "Electricity",
    title: "Bijli connection, Hinglish",
    text: "Priya grahak, aapka bijli connection aaj raat 9:30 baje kat jayega. Bill update nahi hua hai. Turant 9000011122 par call karein ya bijli.support@okexample par Rs 10 bhejein. - Bijli Vibhag",
  },
  {
    id: "R-104",
    category: "electricity",
    categoryLabel: "Electricity",
    title: "वीज कनेक्शन खंडित, मराठी",
    text: "महावितरण: आपले वीज कनेक्शन आज रात्री ९:३० वाजता खंडित केले जाईल. मागील बिल अपडेट केलेले नाही. त्वरित ९०००० ७७८८८ वर कॉल करा.",
  },
  {
    id: "R-105",
    category: "kyc",
    categoryLabel: "KYC and app file",
    title: "KYC app file from a look-alike site",
    text: "SBI Alert: Your YONO account will be blocked today. Update KYC now by installing the SBI KYC app: http://sbi-kyc-verify.example/SBI_KYC.apk. Call 9000055566 for help.",
  },
  {
    id: "R-106",
    category: "kyc",
    categoryLabel: "KYC",
    title: "KYC expired, click to update PAN",
    text: "Your HDFC Bank KYC has expired. Account will be suspended within 24 hours. Click http://hdfc-kyc-update.example/login to update PAN and avoid penalty.",
  },
  {
    id: "R-107",
    category: "kyc",
    categoryLabel: "KYC",
    title: "खाता बंद, KYC लिंक, हिंदी",
    text: "आपका एसबीआई खाता KYC अपडेट न होने के कारण आज बंद हो जाएगा। तुरंत लिंक पर क्लिक करें: http://sbi-kyc-verify.example/update",
  },
  {
    id: "R-108",
    category: "courier",
    categoryLabel: "Courier",
    title: "Parcel held, redelivery fee",
    text: "India Post: Your parcel is held at the depot because the address is incomplete. Pay Rs 25 redelivery fee at http://indiapost-redeliver.example/track to get it delivered.",
  },
  {
    id: "R-109",
    category: "courier",
    categoryLabel: "Courier",
    title: "Package undelivered, update address",
    text: "DTDC: Package 4471920 could not be delivered. Update your address and pay Rs 30 charges at indiapost-redeliver.example/fee within 12 hours or it will be returned.",
  },
  {
    id: "R-110",
    category: "lottery",
    categoryLabel: "Lottery",
    title: "Lucky draw win, processing fee",
    text: "Congratulations! You have won Rs 25,00,000 in the KBC lucky draw. To claim your prize pay Rs 5,000 processing fee to kbc.claim@okexample and WhatsApp 9000099900.",
  },
  {
    id: "R-111",
    category: "job",
    categoryLabel: "Job offer",
    title: "Part-time job, registration deposit",
    text: "Part time job: earn Rs 3,000 daily by liking videos from home. Pay Rs 500 registration to jobs.hr@fakebank to join. Contact 9000022200 on WhatsApp.",
  },
  {
    id: "R-112",
    category: "investment",
    categoryLabel: "Investment",
    title: "VIP tips group, guaranteed returns",
    text: "VIP stock tips group. Guaranteed returns of 30% every week. Deposit your amount to account 100200300400, IFSC EXMP0000123, then WhatsApp 9000044411 for the next tip.",
  },
];

export interface SampleMessage {
  id: string;
  label: string;
  note: string;
  text: string;
}

/** The four buttons under the paste box. These are ordinary text, analysed by the real engine. */
export const SAMPLE_MESSAGES: SampleMessage[] = [
  {
    id: "elec",
    label: "Electricity threat",
    note: "Reuses a phone number and UPI ID from sample reports",
    text: "Dear customer, your electricity will be disconnected tonight at 9:30 PM due to unpaid bill. Call 90000 11122 immediately or pay Rs 10 to bijli.support@okexample to keep your connection. - Electricity Department",
  },
  {
    id: "reworded",
    label: "Reworded version",
    note: "New number, new UPI ID, same script",
    text: "MSEDCL NOTICE: Your meter will be switched off at 8:45 PM today. The last bill is still unpaid. To stop this, call Mr. Patil on 9000066677 or pay a Rs 10 verification charge to vidyut.helpdesk@okexample.",
  },
  {
    id: "genuine",
    label: "Bank alert",
    note: "A normal debit alert",
    text: "Rs 2,500.00 debited from A/c XX4321 on 12-03-25 via UPI. Ref 412345678901. Avl bal Rs 10,240.55. If not you, call 1800 111 000. Do not share OTP, PIN or CVV with anyone. - Example Bank",
  },
  {
    id: "kyc",
    label: "KYC app link",
    note: "App file from a look-alike website",
    text: "Dear customer, your HDFC Bank KYC is pending and your account will be blocked today. Download the KYC app from http://hdfc-secure-kyc.example/HDFC_KYC.apk and enter your card details. Call 9000088899 if you need help.",
  },
];
