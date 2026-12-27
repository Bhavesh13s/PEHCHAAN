import { chromium } from "playwright";
const base = process.env.BASE ?? "http://localhost:3100";
const sizes = [[1440, 900, "1440"], [768, 1024, "768"], [360, 780, "360"]];
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXE || undefined,
  env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LD ?? "" },
  args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const issues = [];
for (const [w, h, tag] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) issues.push(`[${tag}] ${m.type()}: ${m.text().slice(0, 300)}`); });
  page.on("pageerror", (e) => issues.push(`[${tag}] pageerror: ${e.message.slice(0, 300)}`));
  await page.goto(base, { waitUntil: "networkidle" });
  await page.screenshot({ path: `docs/screenshots/${tag}-1-empty.png` });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  issues.push(`[${tag}] horizontal overflow px (empty): ${overflow}`);
  for (const [sample, name] of [["Electricity threat", "elec"], ["Reworded version", "reworded"], ["Bank alert", "genuine"]]) {
    await page.getByRole("button", { name: new RegExp(sample) }).click();
    await page.getByRole("switch").click().catch(() => {}); // toggle AI off for deterministic offline shots
    await page.getByRole("button", { name: "Analyze Evidence" }).click();
    await page.waitForTimeout(2800);
    await page.screenshot({ path: `docs/screenshots/${tag}-${name}-top.png` });
    await page.locator("section[aria-label=Results]").screenshot({ path: `docs/screenshots/${tag}-${name}-sheet.png` });
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    issues.push(`[${tag}] ${name} overflow: ${ov}`);
    await page.getByRole("switch").click().catch(() => {});
  }
  await ctx.close();
}
await browser.close();
console.log(issues.join("\n"));
