#!/usr/bin/env node
/* Builds the static shop files from catalog.json:
     shop/<slug>/index.html   one page per active product, with its own title,
                              description, link preview card and product data,
                              so X, iMessage and Google see the real piece
     shop/index.html          every piece on one page, plain links
     feed.xml                 Google Merchant Center product feed (free listings)
     sitemap.xml              every page, product pages included
   Run after any change to catalog.json:   node tools/build-shop.mjs
   Preview cards (assets/og/<slug>.jpg) come from tools/og-cards.mjs. */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://valentinetide.com";
const catalog = JSON.parse(readFileSync(join(ROOT, "catalog.json"), "utf8"));
const template = readFileSync(join(ROOT, "product.html"), "utf8");

export const slugOf = (p) => p.slug || p.sku.replace(/^vt-/, "").replace(/-black$/, "");
export const categoryOf = (p) => p.category || (/rash|one-piece|swim/.test(p.sku) ? "swim" : "tees");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const money = (c) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;
const ready = (p) => !p.comingSoon && p.variants.some((v) => v.printfulSyncVariantId);
const products = catalog.products.filter((p) => p.active);

function ogImage(p) {
  const card = `assets/og/${slugOf(p)}.jpg`;
  return existsSync(join(ROOT, card)) ? `${SITE}/${card}` : `${SITE}/${p.image}`;
}

function productPage(p) {
  const slug = slugOf(p);
  const url = `${SITE}/shop/${slug}/`;
  const title = `${p.name}${/men's|women's/i.test(p.subtitle) ? `, ${p.subtitle.match(/(men's|women's)/i)[1]}` : ""} | Valentine Tide`;
  const desc = `${p.subtitle}, ${money(p.priceCents)}. ${p.description}`.slice(0, 290);
  const gallery = p.gallery && p.gallery.length ? p.gallery : [{ src: p.image, alt: p.name }];
  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `Valentine Tide ${p.name}`,
    description: p.description,
    image: gallery.map((g) => `${SITE}/${g.src}`),
    sku: p.sku,
    category: categoryOf(p) === "swim" ? "Swimwear" : "T-shirts",
    brand: { "@type": "Brand", name: "Valentine Tide" },
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: String(catalog.currency || "usd").toUpperCase(),
      price: (p.priceCents / 100).toFixed(2),
      availability: ready(p) ? "https://schema.org/InStock" : "https://schema.org/PreOrder",
      itemCondition: "https://schema.org/NewCondition",
    },
  };

  const head = `
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}" />
  <meta name="theme-color" content="#161616" />
  <link rel="canonical" href="${url}" />

  <link rel="icon" href="assets/favicon-32.png" type="image/png" sizes="32x32" />
  <link rel="icon" href="assets/favicon-192.png" type="image/png" sizes="192x192" />
  <link rel="apple-touch-icon" href="assets/apple-touch-icon.png" />

  <meta property="og:type" content="product" />
  <meta property="og:site_name" content="Valentine Tide" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${ogImage(p)}" />
  <meta property="og:image:alt" content="${esc(`${p.name}, ${p.subtitle}`)}" />
  <meta property="product:price:amount" content="${(p.priceCents / 100).toFixed(2)}" />
  <meta property="product:price:currency" content="USD" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:site" content="@valentinetide" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(desc)}" />
  <meta name="twitter:image" content="${ogImage(p)}" />
  <script type="application/ld+json">${JSON.stringify(ld)}</script>
  <script type="application/ld+json">${JSON.stringify(breadcrumbs(p))}</script>`;

  // What crawlers and no JS visitors see; shop.js replaces it with the full page.
  const fallback = `
    <div class="pdp" id="pdp" data-sku="${esc(p.sku)}">
      <div class="pdp__grid">
        <div class="pdp__gallery"><img src="${esc(gallery[0].src)}" alt="${esc(gallery[0].alt)}" width="1200" height="1200" /></div>
        <div class="pdp__info">
          <h1 class="pdp__title">${esc(p.name)}</h1>
          <p class="pdp__sub">${esc(p.subtitle)}</p>
          <p class="pdp__price">${money(p.priceCents)}</p>
          <p>${esc(p.description)}</p>
        </div>
      </div>
    </div>`;

  let html = template
    .replace("<head>", '<head>\n  <base href="/" />')
    .replace(/\s*<!-- Title, description[\s\S]*?<meta name="twitter:site" content="@valentinetide" \/>/, head)
    .replace(/\s*<div class="pdp" id="pdp">[\s\S]*?<\/div>/, fallback)
    .replace('href="#content"', `href="/shop/${slug}/#content"`)
    .replace("<!DOCTYPE html>", `<!DOCTYPE html>\n<!-- Built by tools/build-shop.mjs from catalog.json and product.html. Edit those, then rebuild. -->`);
  return html;
}

/* shop/index.html: every piece on one plain page, so crawlers and visitors without
   scripts can reach each product (the home page grid is drawn by shop.js). */
const CATS = [
  { key: "swim", id: "swim", heading: "Gothic rash guards and swimwear", more: `See the <a href="/goth-swimwear/">goth swimwear range</a> for fabric and fit, or read <a href="/guides/goth-swimwear/">what to look for in goth swimwear</a>.` },
  { key: "tees", id: "tees", heading: "Heavyweight black tees", more: `Buying for someone else? See <a href="/gifts.html">gifts by price</a> or the <a href="/valentines-gifts.html">Valentine's gift guide</a>.` },
];
const cutOf = (p) => (p.subtitle.match(/(women's|men's)/i) || [""])[0].toLowerCase();
const fullName = (p) => (cutOf(p) ? `${p.name}, ${cutOf(p)}` : p.name);
const sizeRange = (p) => `${p.variants[0].size} to ${p.variants[p.variants.length - 1].size}`;
const priceLine = (p) => {
  const up = p.variants.filter((v) => v.surchargeCents).map((v) => `${money(p.priceCents + v.surchargeCents)} in ${v.size}`);
  return `${money(p.priceCents)}${up.length ? ` (${up.join(", ")})` : ""}`;
};

function shopIndex() {
  const url = `${SITE}/shop/`;
  const low = money(Math.min(...products.map((p) => p.priceCents)));
  const title = "Goth Surf Clothing: Rash Guards, Swimwear and Tees | Valentine Tide";
  const desc = `Goth surf clothing printed to order: gothic rash guards in men's and women's cuts, a black rose one piece and heavyweight black tees, from ${low}. US shipping.`;
  const image = `${SITE}/assets/og/guide-goth-swimwear.jpg`;
  const list = CATS.flatMap((c) => products.filter((p) => categoryOf(p) === c.key));
  const ld = [
    { "@context": "https://schema.org", "@type": "CollectionPage", name: "Goth surf clothing", url, description: desc,
      mainEntity: { "@type": "ItemList", itemListElement: list.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: fullName(p), url: `${SITE}/shop/${slugOf(p)}/` })) } },
    breadcrumbs(),
  ];
  const head = `
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}" />
  <meta name="theme-color" content="#161616" />
  <link rel="canonical" href="${url}" />

  <link rel="icon" href="assets/favicon-32.png" type="image/png" sizes="32x32" />
  <link rel="icon" href="assets/favicon-192.png" type="image/png" sizes="192x192" />
  <link rel="apple-touch-icon" href="assets/apple-touch-icon.png" />

  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Valentine Tide" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${image}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:site" content="@valentinetide" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(desc)}" />
  <meta name="twitter:image" content="${image}" />
${ld.map((x) => `  <script type="application/ld+json">${JSON.stringify(x)}</script>`).join("\n")}`;

  const cardOf = (p) => `
          <div class="help__card">
            <a href="/shop/${slugOf(p)}/"><img src="${esc(p.image)}" alt="${esc(`${fullName(p)}, black`)}" width="800" height="800" loading="lazy" style="display:block;width:100%;height:auto;aspect-ratio:1;object-fit:cover;margin-bottom:1rem" /></a>
            <h3><a href="/shop/${slugOf(p)}/">${esc(fullName(p))}</a></h3>
            <p class="help__meta">${money(p.priceCents)}, sizes ${sizeRange(p)}</p>
            <p>${esc(p.description)}</p>
          </div>`;
  const section = (c) => `
      <section class="help__section" id="${c.id}" aria-labelledby="${c.id}-heading">
        <h2 class="help__heading" id="${c.id}-heading">${c.heading}</h2>
        <div class="help__cards">${products.filter((p) => categoryOf(p) === c.key).map(cardOf).join("")}
        </div>
        <p>${c.more}</p>
      </section>`;
  const main = `<main id="content">
    <header class="page-hero page-hero--short">
      <div class="page-hero__inner">
        <p class="eyebrow">Shop</p>
        <h1 class="page-hero__title">Goth Surf Clothing</h1>
        <p class="page-hero__lede">Every Valentine Tide piece in one place: gothic rash guards, a black rose one piece and heavyweight black tees. Printed to order, from ${low}.</p>
      </div>
    </header>

    <div class="help">${CATS.map(section).join("\n")}

      <section class="help__section" id="compare" aria-labelledby="compare-heading">
        <h2 class="help__heading" id="compare-heading">Prices, sizes and fabric</h2>
        <dl class="help__facts">
${list.map((p) => `          <div style="grid-template-columns:6.75rem 1fr"><dt>${esc(fullName(p))}</dt><dd>${priceLine(p)}. Sizes ${sizeRange(p)}. ${esc((p.details || []).slice(0, 1).join(""))}.</dd></div>`).join("\n")}
          <div style="grid-template-columns:6.75rem 1fr"><dt>Shipping</dt><dd>${money(catalog.shipping.flatRateCents)} flat, free on orders over ${money(catalog.shipping.freeOverCents)}, US only for now. Printed to order, leaves within 5 to 10 business days.</dd></div>
        </dl>
        <p>Not sure of your size? Every product page has a size chart, and <a href="help.html#sizing">sizing help</a> covers the rest.</p>
      </section>
    </div>
  </main>`;

  return template
    .replace("<head>", '<head>\n  <base href="/" />')
    .replace(/\s*<!-- Title, description[\s\S]*?<meta name="twitter:site" content="@valentinetide" \/>/, () => head)
    .replace(/<main id="content">[\s\S]*?<\/main>/, () => main)
    .replace(/\s*<!-- Mobile buy bar[\s\S]*?<button class="btn buybar__btn"[\s\S]*?<\/div>/, "")
    .replace('<body class="pdp-page">', "<body>")
    .replace('href="#content"', 'href="/shop/#content"')
    .replace("<!DOCTYPE html>", "<!DOCTYPE html>\n<!-- Built by tools/build-shop.mjs from catalog.json and product.html. Edit those, then rebuild. -->");
}

function breadcrumbs(p) {
  const trail = [["Valentine Tide", `${SITE}/`], ["Shop", `${SITE}/shop/`]];
  if (p) trail.push([fullName(p), `${SITE}/shop/${slugOf(p)}/`]);
  return { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: trail.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) };
}

function feed() {
  const items = products
    .filter(ready)
    .flatMap((p) =>
      p.variants.map((v) => {
        const swim = categoryOf(p) === "swim";
        const gender = /women's/i.test(p.subtitle) || /one-piece|crop/.test(p.sku) ? "female" : /men's/i.test(p.subtitle) ? "male" : "unisex";
        const gallery = p.gallery && p.gallery.length ? p.gallery : [{ src: p.image }];
        const price = p.priceCents + (v.surchargeCents || 0);
        return `
    <item>
      <g:id>${esc(`${p.sku}-${v.size}`.toLowerCase())}</g:id>
      <g:item_group_id>${esc(p.sku)}</g:item_group_id>
      <g:title>${esc(`Valentine Tide ${p.name}, ${p.subtitle.replace(/ in black$/i, "")}, black, size ${v.size}`)}</g:title>
      <g:description>${esc(`${p.description} ${(p.details || []).join(". ")}.`)}</g:description>
      <g:link>${SITE}/shop/${slugOf(p)}/</g:link>
      <g:image_link>${SITE}/${esc(gallery[0].src)}</g:image_link>
${gallery
  .slice(1, 10)
  .map((g) => `      <g:additional_image_link>${SITE}/${esc(g.src)}</g:additional_image_link>`)
  .join("\n")}
      <g:availability>in_stock</g:availability>
      <g:price>${(price / 100).toFixed(2)} USD</g:price>
      <g:condition>new</g:condition>
      <g:brand>Valentine Tide</g:brand>
      <g:identifier_exists>no</g:identifier_exists>
      <g:google_product_category>${swim ? "Apparel &amp; Accessories &gt; Clothing &gt; Swimwear" : "Apparel &amp; Accessories &gt; Clothing &gt; Shirts &amp; Tops"}</g:google_product_category>
      <g:product_type>${swim ? "Swim" : "Tees"}</g:product_type>
      <g:color>Black</g:color>
      <g:size>${esc(v.size)}</g:size>
      <g:size_system>US</g:size_system>
      <g:gender>${gender}</g:gender>
      <g:age_group>adult</g:age_group>
      <g:shipping>
        <g:country>US</g:country>
        <g:service>Standard</g:service>
        <g:price>${price >= catalog.shipping.freeOverCents ? "0.00" : (catalog.shipping.flatRateCents / 100).toFixed(2)} USD</g:price>
      </g:shipping>
    </item>`;
      })
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>Valentine Tide</title>
    <link>${SITE}/</link>
    <description>Gothic surf clothing and swimwear, printed to order.</description>${items}
  </channel>
</rss>
`;
}

function sitemap() {
  const urls = [
    [`${SITE}/`, "weekly", "1.0"],
    [`${SITE}/shop/`, "weekly", "0.9"],
    ...products.map((p) => [`${SITE}/shop/${slugOf(p)}/`, "weekly", "0.9"]),
    [`${SITE}/vision.html`, "monthly", "0.6"],
    [`${SITE}/gifts.html`, "weekly", "0.7"],
    [`${SITE}/valentines-gifts.html`, "weekly", "0.7"],
    [`${SITE}/goth-swimwear/`, "weekly", "0.8"],
    [`${SITE}/guides/goth-swimwear/`, "monthly", "0.6"],
    [`${SITE}/help.html`, "monthly", "0.5"],
    [`${SITE}/privacy.html`, "yearly", "0.3"],
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, f, pr]) => `  <url><loc>${u}</loc><changefreq>${f}</changefreq><priority>${pr}</priority></url>`).join("\n")}
</urlset>
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const p of products) {
    const dir = join(ROOT, "shop", slugOf(p));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), productPage(p));
    console.log(`shop/${slugOf(p)}/`);
  }
  writeFileSync(join(ROOT, "shop", "index.html"), shopIndex());
  console.log("shop/");
  writeFileSync(join(ROOT, "feed.xml"), feed());
  writeFileSync(join(ROOT, "sitemap.xml"), sitemap());
  console.log(`feed.xml (${products.filter(ready).reduce((n, p) => n + p.variants.length, 0)} items), sitemap.xml`);
  const { buildGiftPrices } = await import("./gift-prices.mjs");
  const gifts = buildGiftPrices();
  console.log(gifts.length ? `gift prices: ${gifts.join(", ")}` : "gift prices up to date");
}
