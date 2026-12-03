// Link preview image (og:image): public/og-image.png, 1200x630.
// Builds an HTML page with the brand fonts embedded, screenshots it with a local
// Chrome or Edge in headless mode, and checks/compresses the PNG with sharp.
// Run: node scripts/make-og-image.mjs   (CHROME_PATH=... to pick the browser)
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { brlShort, CATEGORIES, HISTORY, OCT_SPENT } from "../src/pages/landing/demo-data.js";
import { SEED_A } from "../src/components/layout/cacau-wordmark.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "og-image.png");
const W = 1200;
const H = 630;

const font = (pkg, file) =>
  `data:font/woff2;base64,${readFileSync(join(ROOT, "node_modules", pkg, "files", file)).toString("base64")}`;
const logo = `data:image/svg+xml;base64,${readFileSync(join(ROOT, "public", "logo-sticker.svg")).toString("base64")}`;

// Charcoal and lime from the dark theme.
const C = { bg: "#222222", lime: "200 242 90", limeHex: "#C8F25A", creme: "#F4EDE0" };
const balanceColor = "#A5E3B1";

// Background tile: the banknote from the landing page (src/pages/landing/note-sprite.js: frame, inner
// frame, value, R$ and the $ watermark) and cacao beans. Kept very faint and faded behind the text.
const NOTE_INK = "226 226 218";
const note = (x, y, rot, value) => `<g transform="translate(${x} ${y}) rotate(${rot})">
  <rect width="64" height="30" rx="3" fill="rgb(${NOTE_INK} / 0.07)" stroke="rgb(${NOTE_INK} / 0.5)" stroke-width="1.4"/>
  <rect x="3" y="3" width="58" height="24" rx="2" fill="none" stroke="rgb(${NOTE_INK} / 0.28)" stroke-width="0.9"/>
  <circle cx="44.8" cy="15" r="8.1" fill="rgb(${NOTE_INK} / 0.05)" stroke="rgb(${NOTE_INK} / 0.35)" stroke-width="1"/>
  <text x="44.8" y="18" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="8" fill="rgb(${NOTE_INK} / 0.45)">$</text>
  <text x="6" y="12.5" font-family="Arial, sans-serif" font-weight="800" font-size="9" fill="rgb(${NOTE_INK} / 0.5)">${value}</text>
  <text x="6" y="25" font-family="Arial, sans-serif" font-weight="600" font-size="6.5" fill="rgb(${NOTE_INK} / 0.38)">R$</text></g>`;
const bean = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})">
  <ellipse rx="17" ry="10.5" fill="#8B5A3C"/><path d="M-14 1 C -4 -4 4 4 14 -1" fill="none" stroke="#A5714C" stroke-width="2.2" stroke-linecap="round"/></g>`;
const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="180" viewBox="0 0 260 180">
  ${note(14, 28, -10, "50")}${bean(196, 40, -30)}${note(140, 112, 8, "100")}${bean(62, 140, 24)}</svg>`;
const pattern = `data:image/svg+xml;base64,${Buffer.from(tile).toString("base64")}`;

// Static rendition of RadialTicks from Reports, using the landing page's sample categories.
const categoryColors = [C.limeHex, "#82DCBC", "#8FCBF2", "#C4ABF1", "#F0A7BE"];
const categories = CATEGORIES.map((category, index) => ({
  ...category,
  color: categoryColors[index % categoryColors.length],
}));
const tickCount = 64;
const chartSize = 198;
const center = chartSize / 2;
const innerRadius = chartSize * 0.3;
let firstTick = 0;
let runningTotal = 0;
const chartTicks = categories.map(({ cents, color }) => {
  runningTotal += cents;
  const endTick = Math.round((runningTotal / OCT_SPENT) * tickCount);
  const marks = Array.from({ length: endTick - firstTick }, (_, offset) => {
    const index = firstTick + offset;
    const angle = ((index + 0.5) / tickCount) * 360;
    const noise = Math.sin(index * 12.9898) * 43758.5453;
    const length = chartSize * (0.09 + (noise - Math.floor(noise)) * 0.1);
    const start = center - innerRadius;
    return `<line x1="${center}" x2="${center}" y1="${start}" y2="${start - length}" transform="rotate(${angle} ${center} ${center})"/>`;
  }).join("");
  firstTick = endTick;
  return `<g stroke="${color}">${marks}</g>`;
}).join("");

// The bar and line charts share the same five months and their landing-page data.
const monthly = HISTORY.slice(-5);
const latestMonth = monthly.at(-1);
const baseline = 83;
const maxSpent = Math.max(...monthly.map(({ spent }) => spent));
const maxLeft = Math.max(...monthly.map(({ left }) => left));
const bars = monthly.map(({ spent }, index) => {
  const height = spent / maxSpent * 68;
  const fill = index === monthly.length - 1 ? C.limeHex : "#849B55";
  return `<rect x="${10 + index * 44}" y="${baseline - height}" width="20" height="${height}" rx="3" fill="${fill}"/>`;
}).join("");
const points = monthly.map(({ left }, index) => [20 + index * 44, baseline - left / maxLeft * 68]);
const balanceLine = points.map(([x, y]) => `${x},${y}`).join(" ");
const monthLabels = monthly.map(({ m }) => `<span>${m}</span>`).join("");
const grid = `<path d="M0 20H216 M0 51H216 M0 83H216" fill="none" stroke="#75836F" stroke-opacity=".48" stroke-dasharray="3 5"/>`;

const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
@font-face { font-family: "Major Mono Display"; src: url(${font("@fontsource/major-mono-display", "major-mono-display-latin-400-normal.woff2")}) format("woff2"); }
@font-face { font-family: "Geist"; font-weight: 100 900; src: url(${font("@fontsource-variable/geist", "geist-latin-wght-normal.woff2")}) format("woff2"); }
* { margin: 0; box-sizing: border-box; }
html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${C.bg}; }
.card { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; font-family: "Geist", sans-serif; color: ${C.creme};
  background: radial-gradient(ellipse 410px 390px at 900px 242px, rgb(${C.lime} / 0.095), transparent),
    radial-gradient(ellipse 500px 340px at 278px 510px, #292d25, transparent), ${C.bg}; }
.card::before { content: ""; position: absolute; inset: 0; pointer-events: none; opacity: 0.17;
  background: url(${pattern}) -40px -30px / 260px 180px;
  mask-image: radial-gradient(ellipse 370px 330px at 891px 304px, transparent 38%, #000 100%); }

/* The radial chart leads the report. The two time series share a row below it. */
.report { position: absolute; left: 59px; top: 56px; width: 550px; display: grid; gap: 17px;
  grid-template-columns: repeat(2, 1fr); color: ${C.creme}; }
.panel { border: 1px solid #4c594a; border-radius: 13px; background: linear-gradient(145deg, #30382e, #252b25);
  box-shadow: inset 0 1px rgb(255 255 255 / 0.04), 0 18px 40px rgb(0 0 0 / 0.36); }
.month { grid-column: 1 / -1; padding: 19px 25px 14px; }
.month header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 12px; border-bottom: 1px solid #485345; }
.month h2 { font-size: 26px; font-weight: 735; letter-spacing: -0.04em; }
.period { color: #bccbae; font-size: 15px; font-weight: 660; }
.breakdown { display: grid; grid-template-columns: 206px 1fr; align-items: center; gap: 17px; padding: 8px 0 0; }
.chart { position: relative; width: ${chartSize}px; height: ${chartSize}px; }
.chart svg { width: 100%; height: 100%; }
.chart-total { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
.chart-total strong { font-size: 26px; font-weight: 730; line-height: 1.1; letter-spacing: -0.045em; }
.chart-total small { margin-top: 3px; color: #bdc7b7; font-size: 13px; }
.legend { padding: 0 0 0 18px; border-left: 1px solid #485345; list-style: none; font-size: 16px; font-weight: 550; }
.legend li { display: flex; align-items: center; gap: 9px; padding: 7px 0; }
.legend li + li { border-top: 1px solid #404b3e; }
.legend li::before { content: ""; flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--swatch); }
.legend b { margin-left: auto; color: #d7ddce; font-weight: 600; font-variant-numeric: tabular-nums; }
.series { padding: 15px 18px 15px; }
.spending { --ink-amount: ${C.limeHex}; transform: translate(5px, 3px) rotate(-1.4deg); }
.balance { --ink-amount: ${balanceColor}; transform: translate(8px, -3px) rotate(1.6deg); }
.series header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.series h3 { font-size: 16px; letter-spacing: -0.025em; font-weight: 680; }
.series strong { display: block; margin-top: 3px; font-size: 27px; line-height: 1.1; letter-spacing: -0.045em;
  font-weight: 745; color: var(--ink-amount); }
.money-icon { display: block; width: 48px; height: 42px; flex: none; color: var(--ink-amount); }
.series > svg { display: block; width: 100%; height: auto; margin-top: 7px; }
.months { display: grid; grid-template-columns: repeat(5, 1fr); margin-top: 4px; color: #bdc7b7; text-align: center; font-size: 13px; font-weight: 570; }
.months span:last-child { color: var(--ink-amount); font-weight: 750; }

/* Option B in brand/cacau-semente.html: the brown bean forms the second A's crossbar. */
.brand { position: absolute; left: 640px; top: 65px; width: 500px; text-align: center; }
.emblem { display: grid; place-items: center; width: 246px; height: 237px; margin: 0 auto; }
.emblem img { width: auto; height: 236px; }
.word { display: inline-flex; align-items: baseline; gap: 2px; margin-top: 13px; color: ${C.creme};
  font-weight: 840; font-size: 57px; line-height: 1; letter-spacing: -0.066em; }
.word svg { width: .70em; height: .74em; flex: none; }
.word .last { margin-inline-start: -4px; }
.sig { margin-top: 6px; font-family: "Major Mono Display", monospace; font-size: 17px; white-space: nowrap;
  -webkit-text-stroke: .56px currentColor; paint-order: stroke fill; }
.sig .dim { color: #aaa99c; } .sig .by { color: #c2ce9e; }
.head { margin-top: 37px; font-weight: 720; font-size: 38px; line-height: 1.14; letter-spacing: -0.04em; color: #fff; }
.head em { font-style: normal; color: ${C.limeHex}; }
</style></head><body><main class="card">
  <section class="report" aria-label="Relatórios do Cacau">
    <div class="panel month">
      <header><h2>Gastos por categoria</h2><span class="period">Outubro</span></header>
      <div class="breakdown">
        <div class="chart">
          <svg viewBox="0 0 ${chartSize} ${chartSize}" stroke-width="${chartSize / 70}" stroke-linecap="round" aria-hidden="true">${chartTicks}</svg>
          <div class="chart-total"><strong>R$ ${brlShort(OCT_SPENT)}</strong><small>total no mês</small></div>
        </div>
        <ul class="legend">${categories.map(({ name, color, cents }) => `<li style="--swatch: ${color}">${name}<b>R$ ${brlShort(cents)}</b></li>`).join("")}</ul>
      </div>
    </div>
    <div class="panel series spending">
      <header>
        <div><h3>Gastos mensais</h3><strong>R$ ${brlShort(latestMonth.spent)}</strong></div>
        <svg class="money-icon" viewBox="0 0 48 42" aria-hidden="true">
          <rect x="8" y="7" width="37" height="23" rx="3.5" transform="rotate(-12 26 19)" fill="#526734" stroke="#94ae63" stroke-width="1.5"/>
          <rect x="3" y="14" width="40" height="23" rx="3.5" fill="currentColor"/>
          <path d="M12 17.5h22a5.5 5.5 0 0 0 5.5 5.5v5a5.5 5.5 0 0 0-5.5 5.5H12A5.5 5.5 0 0 0 6.5 28v-5a5.5 5.5 0 0 0 5.5-5.5Z"
            fill="none" stroke="#526734" stroke-width="1.15"/>
          <text x="23" y="30" text-anchor="middle" font-size="13" font-weight="820" fill="#283320">R$</text>
        </svg>
      </header>
      <svg viewBox="0 0 216 86" aria-hidden="true">${grid}${bars}</svg>
      <div class="months">${monthLabels}</div>
    </div>
    <div class="panel series balance">
      <header>
        <div><h3>Saldo após os gastos</h3><strong>R$ ${brlShort(latestMonth.left)}</strong></div>
        <svg class="money-icon" viewBox="0 0 48 42" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M19 12h24v17c0 3.3-5.4 6-12 6s-12-2.7-12-6Z" fill="#355c44" stroke="currentColor" stroke-width="1.6"/>
          <path d="M19 18c0 3.3 5.4 6 12 6s12-2.7 12-6m-24 6c0 3.3 5.4 6 12 6s12-2.7 12-6" stroke="currentColor" stroke-width="1.4"/>
          <ellipse cx="31" cy="12" rx="12" ry="6" fill="currentColor"/>
          <ellipse cx="31" cy="12" rx="7.5" ry="2.7" stroke="#355c44" stroke-width="1.2"/>
          <circle cx="15" cy="28" r="10.3" fill="#355c44" stroke="currentColor" stroke-width="2"/>
          <circle cx="15" cy="28" r="6.6" stroke="currentColor" stroke-width="1.1"/>
          <path d="m15 24.5-2.2 2.1m2.2-2.1v7" stroke="currentColor" stroke-width="1.4"/>
        </svg>
      </header>
      <svg viewBox="0 0 216 86" aria-hidden="true">
        <defs><linearGradient id="saldo" x2="0" y2="1"><stop stop-color="${balanceColor}" stop-opacity=".29"/><stop offset="1" stop-color="${balanceColor}" stop-opacity="0"/></linearGradient></defs>
        ${grid}
        <polygon points="20,83 ${balanceLine} 196,83" fill="url(#saldo)"/>
        <polyline points="${balanceLine}" fill="none" stroke="${balanceColor}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
        ${points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="#2B372C" stroke="${balanceColor}" stroke-width="2"/>`).join("")}
      </svg>
      <div class="months">${monthLabels}</div>
    </div>
  </section>
  <section class="brand">
    <div class="emblem">
      <img src="${logo}" alt="">
    </div>
    <p class="word" role="img" aria-label="CACAU">
      CAC<svg viewBox="${SEED_A.viewBox}" aria-hidden="true">
        <path d="${SEED_A.letter}" fill="currentColor"/>
        <path d="${SEED_A.seed}" fill="${SEED_A.seedColor}"/>
        <path d="${SEED_A.crease}" fill="none" stroke="${SEED_A.creaseColor}" stroke-width="1.35" stroke-linecap="round"/>
      </svg><span class="last">U</span>
    </p>
    <p class="sig"><span class="dim">&lt;</span><span class="by">by</span>cauazin<span class="dim">/&gt;</span></p>
    <h1 class="head">Seu <em>dinheiro</em>,<br>organizado e <em>sem planilha.</em></h1>
  </section>
</main></body></html>`;

// Fonts are inline data URLs and the shot waits out a 5 s virtual-time budget,
// so every face is loaded before the screenshot (no fallback-font frame).

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error("Chrome or Edge not found: set CHROME_PATH");
  return found;
}

const dir = mkdtempSync(join(tmpdir(), "cacau-og-"));
try {
  const page = join(dir, "og.html");
  const shot = join(dir, "shot.png");
  writeFileSync(page, html);
  execFileSync(findBrowser(), [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    `--user-data-dir=${join(dir, "profile")}`,
    `--window-size=${W},${H}`,
    "--virtual-time-budget=5000",
    `--screenshot=${shot}`,
    pathToFileURL(page).href,
  ], { stdio: "ignore" });

  const img = sharp(shot);
  const { width, height } = await img.metadata();
  if (width !== W || height < H) throw new Error(`unexpected screenshot size ${width}x${height}`);
  await img.extract({ left: 0, top: 0, width: W, height: H }).png({ compressionLevel: 9, palette: false }).toFile(OUT);
  console.log(`og-image: ${OUT} (${W}x${H})`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
