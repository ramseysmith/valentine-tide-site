#!/usr/bin/env node
/* Renders a 1200x630 link preview card per product into assets/og/<slug>.jpg:
   the product photo inside the thorn arch, name, cut and price.
   "guides" draws only the gift and swimwear guide cards, assets/og/guide-<name>.jpg.
   Needs Playwright with Chromium (present in Claude cloud sessions; on the Mac set
   PLAYWRIGHT_PATH to the driver/package folder of the Python Playwright):
     node tools/og-cards.mjs && node tools/build-shop.mjs
     node tools/og-cards.mjs guides */

import { readFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, extname } from "node:path";
import { createServer } from "node:http";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
let chromium;
for (const p of [process.env.PLAYWRIGHT_PATH || "playwright", "/opt/npm-tools/node_modules/playwright"]) {
  try {
    ({ chromium } = require(p));
    break;
  } catch {}
}
if (!chromium) throw new Error("Playwright is not installed");

const catalog = JSON.parse(readFileSync(join(ROOT, "catalog.json"), "utf8"));
const slugOf = (p) => p.slug || p.sku.replace(/^vt-/, "").replace(/-black$/, "");
const money = (c) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;
// Served over a throwaway local server: CSS masks refuse file URLs.
const server = createServer((req, res) => {
  const path = join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
  try {
    const body = readFileSync(path);
    const type = { ".svg": "image/svg+xml", ".html": "text/html", ".woff2": "font/woff2", ".png": "image/png" }[extname(path)] || "image/jpeg";
    res.writeHead(200, { "Content-Type": type }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const base = `http://localhost:${server.address().port}`;
const file = (rel) => `${base}/${rel}`;

// Square product crops whose full portrait lives under another name.
const PORTRAITS = { "rash-womens-rocks.jpg": "assets/lifestyle/rash-guard-dusk.jpg" };

const card = (p) => {
  const g = p.gallery && p.gallery.length ? p.gallery : [{ src: p.image }];
  // A worn photo reads better small than a flat product shot; the shoreline shots most of all.
  let photo = (g.find((x) => /lifestyle-/.test(x.src)) || g.find((x) => /model-front|model-1|model\.jpg/.test(x.src)) || g[0]).src;
  // Prefer the uncropped portrait of a shoreline shot, so heads clear the arch.
  const m = photo.match(/lifestyle-(.+\.jpg)$/);
  const tall = m && [`assets/lifestyle/${m[1]}`, ...(PORTRAITS[m[1]] ? [PORTRAITS[m[1]]] : [])].find((f) => existsSync(join(ROOT, f)));
  if (tall) photo = tall;
  return `<!doctype html><html><head><style>
  @font-face { font-family: Pirata; src: url(${file("assets/fonts/pirata-one.woff2")}); }
  @font-face { font-family: Archivo; src: url(${file("assets/fonts/archivo-var.woff2")}); font-weight: 100 900; font-stretch: 62% 125%; }
  * { margin: 0; box-sizing: border-box; }
  body { width: 1200px; height: 630px; overflow: hidden; background: #161616; color: #f5f0e8; font-family: Archivo;
    background: radial-gradient(520px 420px at 300px 330px, rgba(139,0,0,.45), transparent 70%), #161616; display: flex; align-items: center; }
  .arch { position: relative; width: 420px; height: 567px; margin: 30px 50px 0 90px; flex: none; }
  .arch img.photo { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 6%; background: #f3eee6;
    -webkit-mask: url(${file("assets/illustrations/arch-mask.svg")}) center / 100% 100% no-repeat; }
  .arch img.frame { position: absolute; inset: 0; width: 100%; height: 100%; }
  .copy { flex: 1; padding-right: 70px; }
  .wm { width: 300px; }
  h1 { font-family: Pirata; font-weight: 400; font-size: 84px; line-height: .92; margin-top: 34px; }
  .sub { margin-top: 18px; font-size: 27px; color: rgba(245,240,232,.72); font-stretch: 85%; }
  .price { margin-top: 26px; display: inline-block; padding: 10px 18px; background: #8b0000; font-size: 34px; font-weight: 700; font-stretch: 85%; }
  .fine { margin-top: 26px; font-size: 22px; color: rgba(245,240,232,.6); font-stretch: 85%; }
  </style></head><body>
  <div class="arch"><img class="photo" src="${file(photo)}"><img class="frame" src="${file("assets/illustrations/hero-arch.svg")}"></div>
  <div class="copy">
    <img class="wm" src="${file("assets/wordmark.png")}">
    <h1>${p.name}</h1>
    <p class="sub">${p.subtitle}</p>
    <p class="price">${money(p.priceCents)}</p>
    <p class="fine">Printed to order. Free US shipping over ${money(catalog.shipping.freeOverCents)}.</p>
  </div></body></html>`;
};

// Guide pages: one real shoreline photo and a title big enough to read at 300 px wide.
// No prices or dates, because link previews are cached long after they change.
const GUIDES = [
  { name: "valentines-gifts", title: "Goth<br>Valentine's<br>Gifts", sub: "For the one who surfs at night", photo: "heartbreak-crop-rocks.jpg", pos: "50% 18%" },
  { name: "gifts", title: "Goth<br>Surf<br>Gifts", sub: "For the ones who surf at night", photo: "wordmark-tee-rocks.jpg", pos: "50% 18%" },
  { name: "goth-swimwear", title: "Goth<br>Swimwear", sub: "Made for real water", photo: "one-piece-rocks.jpg", pos: "50% 22%" },
  { name: "goth-swimwear-guide", title: "Goth<br>Swimwear<br>Guide", sub: "What to look for and where to buy", photo: "rash-guard-dusk.jpg", pos: "50% 25%" },
];

const guideCard = (g) => `<!doctype html><html><head><style>
  @font-face { font-family: Pirata; src: url(${file("assets/fonts/pirata-one.woff2")}); }
  @font-face { font-family: Archivo; src: url(${file("assets/fonts/archivo-var.woff2")}); font-weight: 100 900; font-stretch: 62% 125%; }
  * { margin: 0; box-sizing: border-box; }
  body { width: 1200px; height: 630px; overflow: hidden; position: relative; background: #161616; color: #f5f0e8; font-family: Archivo; }
  .photo { position: absolute; right: 0; top: 0; width: 620px; height: 630px; object-fit: cover; object-position: ${g.pos}; }
  .fade { position: absolute; left: 579px; top: 0; width: 240px; height: 630px; background: linear-gradient(90deg, #161616 4%, transparent); }
  .copy { position: absolute; left: 68px; top: 0; height: 630px; display: flex; flex-direction: column; justify-content: center; }
  .wm { width: 300px; }
  h1 { font-family: Pirata; font-weight: 400; font-size: 132px; line-height: .9; margin-top: 40px; }
  .sub { margin-top: 30px; font-size: 32px; font-stretch: 85%; color: rgba(245,240,232,.8); }
  </style></head><body>
  <img class="photo" src="${file(`assets/lifestyle/${g.photo}`)}"><div class="fade"></div>
  <div class="copy"><img class="wm" src="${file("assets/wordmark.png")}"><h1>${g.title}</h1><p class="sub">${g.sub}</p></div>
  </body></html>`;

mkdirSync(join(ROOT, "assets/og"), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const jobs = GUIDES.map((g) => [`guide-${g.name}`, () => guideCard(g)]);
if (!process.argv.includes("guides"))
  jobs.push(...catalog.products.filter((x) => x.active).map((p) => [slugOf(p), () => card(p)]));
for (const [name, html] of jobs) {
  const tmp = join(ROOT, "assets/og", `.${name}.html`);
  (await import("node:fs")).writeFileSync(tmp, html());
  await page.goto(file(`assets/og/.${name}.html`), { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(ROOT, "assets/og", `${name}.jpg`), type: "jpeg", quality: 86 });
  (await import("node:fs")).unlinkSync(tmp);
  console.log(`assets/og/${name}.jpg`);
}
await browser.close();
server.close();
