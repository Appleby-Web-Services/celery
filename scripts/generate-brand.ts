/*
  Builds every brand asset from the one mark in src/lib/mark.ts:

    public/favicon.svg, favicon-16.png, favicon-32.png
    public/apple-touch-icon.png
    public/pwa-192x192.png, pwa-512x512.png, pwa-maskable-512x512.png
    public/og-image.png

  The share image shows a real result. Its figures are not typed in here:
  they come from calculateCompensation and calculateTakeHome, the same code
  the app runs, so the image cannot quote a number the product would not
  show. It is rendered in headless Chromium with the app's own fonts, because
  a 1200x630 image of mono numerals has to be set in the real typeface.

  Usage: bun run brand
*/
import sharp from "sharp";
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MARK_COLORS, markSvg } from "../src/lib/mark";
import { TAGLINE } from "../src/lib/brand";
import { DEFAULT_STATE, type CalculatorState } from "../src/types";
import { getHolidayCount } from "../src/data/holidays-2026";
import {
  calculateCompensation,
  calculateTakeHome,
} from "../src/lib/compensation";
import { buildStub } from "../src/lib/stub";
import { formatCurrency } from "../src/lib/calculate";

const ROOT = join(import.meta.dir, "..");
const PUBLIC = join(ROOT, "public");

const png = (svg: string, size: number, file: string) =>
  sharp(Buffer.from(svg), { density: 72 * (size / 32) * 2 })
    .resize(size, size)
    .png()
    .toFile(join(PUBLIC, file))
    .then(() => console.log(`wrote ${file}`));

// ── Icons ──────────────────────────────────────────────────────────────

/* The favicon is the bare mark; its stalk lightens on a dark browser tab. */
writeFileSync(
  join(PUBLIC, "favicon.svg"),
  markSvg({ stalkDark: MARK_COLORS.stalkOnDark }) + "\n",
);
console.log("wrote favicon.svg");

await png(markSvg(), 16, "favicon-16.png");
await png(markSvg(), 32, "favicon-32.png");

/* App icons sit on the app's cream. "any" icons fill most of the square;
   the maskable one keeps the mark inside the central safe zone, because a
   launcher may crop it to a circle. */
const onCream = (fill: number) =>
  markSvg({ background: MARK_COLORS.cream, fill });
await png(onCream(0.74), 180, "apple-touch-icon.png");
await png(onCream(0.78), 192, "pwa-192x192.png");
await png(onCream(0.78), 512, "pwa-512x512.png");
await png(onCream(0.56), 512, "pwa-maskable-512x512.png");

// ── Share image ────────────────────────────────────────────────────────

const state: CalculatorState = {
  ...DEFAULT_STATE,
  country: "US",
  region: "CA",
  currency: "USD",
  holidaysPerYear: getHolidayCount("US", "CA"),
  hourlyRate: 85,
};
const calculation = calculateCompensation(state);
const identity = (n: number) => n;
const takeHome = calculateTakeHome(state, calculation, identity);
const stub = buildStub(state, calculation, takeHome, identity);
const usd = (n: number) => formatCurrency(n, "USD", { showCode: false });

const font = (path: string) =>
  `data:font/woff2;base64,${readFileSync(join(ROOT, path)).toString("base64")}`;

const rows = [
  { label: "Gross pay", amount: usd(stub.gross), strong: true },
  ...stub.deductions.map((d) => ({ ...d, strong: false })),
];

const html = `<!doctype html>
<meta charset="utf-8">
<style>
  @font-face { font-family: "JetBrains Mono"; font-weight: 100 800;
    src: url("${font("node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2")}") format("woff2"); }
  @font-face { font-family: "Satoshi"; font-weight: 300 900;
    src: url("${font("public/fonts/satoshi-variable.woff2")}") format("woff2"); }
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; background: ${MARK_COLORS.cream};
    color: ${MARK_COLORS.ink}; font-family: "Satoshi"; display: flex;
    align-items: center; gap: 64px; padding: 0 72px; }
  .mono { font-family: "JetBrains Mono"; letter-spacing: -0.02em; }
  .left { flex: 1; }
  .brand { display: flex; align-items: center; gap: 8px; }
  .brand svg { width: 92px; height: 92px; margin-left: -12px; }
  .brand span { font-size: 72px; font-weight: 800; color: ${MARK_COLORS.stalk}; }
  .tagline { margin-top: 12px; font-size: 25px; line-height: 1.3; white-space: nowrap; color: ${MARK_COLORS.soft}; }
  .line { margin-top: 56px; font-size: 44px; font-weight: 700; white-space: nowrap; }
  .line b { color: ${MARK_COLORS.stalk}; font-weight: 800; }
  .where { margin-top: 10px; font-size: 26px; color: ${MARK_COLORS.soft}; }
  .url { margin-top: 44px; font-size: 26px; font-weight: 700; color: ${MARK_COLORS.stalk}; }
  .wrap { filter: drop-shadow(0 0 1px #c1bdb5) drop-shadow(0 14px 28px rgba(60,55,30,.13)); transform: rotate(2deg); }
  .stub { width: 410px; background: #fff; padding: 40px 34px 44px;
    -webkit-mask:
      radial-gradient(circle 6px at 50% 0, #0000 calc(100% - .5px), #000) 50% 0 / 24px 100% repeat-x,
      conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% 100% / 20px 100% repeat-x;
    -webkit-mask-composite: source-in; }
  .head { display: flex; justify-content: space-between; align-items: center;
    border-bottom: 2px solid ${MARK_COLORS.ink}; padding-bottom: 14px; margin-bottom: 18px; }
  .head svg { width: 50px; height: 50px; transform: rotate(-7deg); }
  .head div { text-align: right; font-size: 17px; color: ${MARK_COLORS.soft}; line-height: 1.35; }
  .head strong { display: block; color: ${MARK_COLORS.ink}; font-size: 19px; font-weight: 600; }
  .row { display: flex; align-items: baseline; gap: 8px; font-size: 19px; line-height: 2; color: ${MARK_COLORS.soft}; }
  .row.strong { color: ${MARK_COLORS.ink}; font-weight: 500; }
  .row i { flex: 1; border-bottom: 2px dotted #d4d1ca; transform: translateY(-5px); }
  .net { border-top: 5px double ${MARK_COLORS.ink}; margin-top: 14px; padding-top: 14px; }
  .net p { font-size: 19px; font-weight: 600; }
  .net div.mono { font-size: 60px; font-weight: 800; line-height: 1.15; color: ${MARK_COLORS.stalk}; }
  .net small { display: block; font-size: 17px; color: ${MARK_COLORS.soft}; }
</style>
<div class="left">
  <div class="brand">${markSvg()}<span class="mono">celery</span></div>
  <p class="tagline">${TAGLINE}</p>
  <p class="line mono">${stub.rate} &rarr; <b>${usd(stub.net)}</b></p>
  <p class="where">take-home for a contractor in California</p>
  <p class="url mono">celery.info</p>
</div>
<div class="wrap"><div class="stub">
  <div class="head">${markSvg()}<div><strong>${stub.kind}</strong>${stub.place.split(",")[0]}, ${stub.year}</div></div>
  ${rows
    .map(
      (r) =>
        `<div class="row${r.strong ? " strong" : ""}"><span>${r.label}</span><i></i><span class="mono">${r.amount}</span></div>`,
    )
    .join("")}
  <div class="net"><p>Take-home pay</p>
    <div class="mono">${usd(stub.net)}</div>
    <small class="mono">USD /year</small></div>
</div></div>`;

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  deviceScaleFactor: 1,
});
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(PUBLIC, "og-image.png") });
await browser.close();
console.log(
  `wrote og-image.png (${stub.rate} -> ${usd(stub.net)} take-home, ${stub.place})`,
);
