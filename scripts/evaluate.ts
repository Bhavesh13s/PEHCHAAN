/**
 * Usage: npm run evaluate -- path/to/labelled.json
 * File format: [{ "text": "...", "label": "scam" | "genuine", "note": "optional" }]
 * A scam counts as "caught" when the level is Medium or High.
 * A genuine message counts as "flagged" when the level is Medium or High.
 * Prints plain counts and every failure. Never tune thresholds on a held-out set.
 */
import { readFileSync } from "node:fs";
import { analyze } from "../src/lib/analyze";

interface Item {
  text: string;
  label: "scam" | "genuine";
  note?: string;
}

const file = process.argv[2] ?? "eval/dev-set.json";
const items = JSON.parse(readFileSync(file, "utf8")) as Item[];
const scams = items.filter((i) => i.label === "scam");
const genuine = items.filter((i) => i.label === "genuine");
const level = (t: string) => analyze(t).assessment.level;

const missed = scams.filter((s) => level(s.text) === "low");
const flagged = genuine.filter((g) => level(g.text) !== "low");
const high = scams.filter((s) => level(s.text) === "high").length;

console.log(`File: ${file}`);
console.log(`${scams.length - missed.length} of ${scams.length} scams caught (${high} rated High), ${flagged.length} of ${genuine.length} genuine alerts flagged`);
const show = (title: string, list: Item[]) => {
  if (!list.length) return;
  console.log(`\n${title}:`);
  for (const i of list) console.log(`- [${level(i.text)}] ${i.note ?? ""} ${i.text.replace(/\s+/g, " ").slice(0, 110)}`);
};
show("Scams missed (rated Low)", missed);
show("Genuine messages flagged (rated Medium or High)", flagged);
process.exit(0);
