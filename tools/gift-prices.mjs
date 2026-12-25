#!/usr/bin/env node
/* Writes the Gifts by price block on gifts.html and valentines-gifts.html from
   catalog.json, so no price on those pages is typed by hand.
   The block lives between <!-- by-price:start --> and <!-- by-price:end -->.
   node tools/gift-prices.mjs           rewrite both pages
   node tools/gift-prices.mjs --check   exit 1 when a page is out of date
   build-shop.mjs runs it too, so a catalog change updates the gift pages. */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PAGES = ["gifts.html", "valentines-gifts.html"];
const TIERS = [
  { id: "under-40", label: "Under $40", max: 4000 },
  { id: "under-65", label: "Under $65", max: 6500 },
];
const START = "<!-- by-price:start -->";
const END = "<!-- by-price:end -->";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const money = (c) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;
const slugOf = (p) => p.slug || p.sku.replace(/^vt-/, "").replace(/-black$/, "");

function label(p, all) {
  const twins = all.filter((q) => q.name === p.name).length > 1;
  if (!twins) return p.name;
  const cut = String(p.subtitle || "").split(" ")[0].toLowerCase();
  return cut ? `${p.name}, ${cut}` : p.name;
}

/* " ($41 in 2XL, $43 in 3XL)" for the sizes that carry a surcharge. */
function larger(p) {
  const up = (p.variants || []).filter((v) => v.surchargeCents).map((v) => `${money(p.priceCents + v.surchargeCents)} in ${v.size}`);
  return up.length ? ` (${up.join(", ")})` : "";
}

export function block(catalog) {
  const products = catalog.products.filter((p) => p.active && !p.comingSoon);
  let floor = 0;
  const cards = TIERS.map((t) => {
    const items = products
      .filter((p) => p.priceCents >= floor && p.priceCents < t.max)
      .sort((a, b) => a.priceCents - b.priceCents);
    floor = t.max;
    if (!items.length) return "";
    const lis = items
      .map((p) => `              <li><a href="/shop/${slugOf(p)}/">${esc(label(p, products))}</a>, ${money(p.priceCents)}${larger(p)}</li>`)
      .join("\n");
    return `          <div class="help__card" id="${t.id}">
            <h3>${t.label}</h3>
            <ul class="help__list">
${lis}
            </ul>
          </div>`;
  }).filter(Boolean);
  return `${START}
      <section class="help__section" data-reveal id="by-price" aria-labelledby="by-price-heading">
        <h2 class="help__heading" id="by-price-heading">Gifts by price</h2>
        <div class="help__cards">
${cards.join("\n")}
        </div>
        <p class="help__meta">Shipping is ${money(catalog.shipping.flatRateCents)} flat in the US and free on orders over ${money(catalog.shipping.freeOverCents)}.</p>
      </section>
      ${END}`;
}

export function buildGiftPrices({ check = false } = {}) {
  const catalog = JSON.parse(readFileSync(join(ROOT, "catalog.json"), "utf8"));
  const next = block(catalog);
  const stale = [];
  for (const page of PAGES) {
    const path = join(ROOT, page);
    const html = readFileSync(path, "utf8");
    const a = html.indexOf(START);
    const b = html.indexOf(END);
    if (a < 0 || b < a) throw new Error(`${page}: by-price markers missing`);
    const out = html.slice(0, a) + next + html.slice(b + END.length);
    if (out === html) continue;
    stale.push(page);
    if (!check) writeFileSync(path, out);
  }
  return stale;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  const stale = buildGiftPrices({ check });
  if (check && stale.length) {
    console.error(`out of date: ${stale.join(", ")} (run node tools/gift-prices.mjs)`);
    process.exit(1);
  }
  console.log(stale.length ? `${check ? "stale" : "wrote"}: ${stale.join(", ")}` : "gift pages up to date");
}
