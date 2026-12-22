/* =========================================================
   Valentine Tide shop status
   Sets <html data-shop="live|soon"> so copy never promises a drop that
   can't be bought yet. Elements marked data-when="live" or data-when="soon"
   show only in the matching state (see styles.css). Default is "soon".
   ========================================================= */

"use strict";

window.VT_SHOP_STATUS = (async function () {
  const cfg = window.VT_CONFIG || {};
  const apiReady = !!cfg.API_BASE && !cfg.API_BASE.startsWith("REPLACE");
  let live = false;
  try {
    const res = await fetch("catalog.json", { cache: "no-cache" });
    const catalog = await res.json();
    const mapped = catalog.products.some((p) => p.active && p.variants.some((v) => v.printfulSyncVariantId));
    live = apiReady && (mapped || !!cfg.SHOP_PREVIEW);
  } catch (err) {
    console.warn("[Valentine Tide] could not read shop status", err);
  }
  document.documentElement.dataset.shop = live ? "live" : "soon";
  return live ? "live" : "soon";
})();

/* Cloudflare Web Analytics, only once a token is set in config.js. */
(function () {
  const token = (window.VT_CONFIG || {}).CF_ANALYTICS_TOKEN;
  if (!token) return;
  const s = document.createElement("script");
  s.defer = true;
  s.src = "https://static.cloudflareinsights.com/beacon.min.js";
  s.dataset.cfBeacon = JSON.stringify({ token });
  document.head.appendChild(s);
})();

/* Gift season, date driven. Dates are US Mountain time, the shop's own clock.
   The HTML says Valentine's Day, order by January 21, so that is what crawlers
   and visitors without scripts read. This script rewrites it for the rest of
   the year:
     Nov 1 to Dec 3   christmas  order by Dec 3 for Christmas
     Dec 4 to Jan 21  valentines the HTML as written
     Jan 22 to Feb 14 late       a new order arrives after Valentine's Day
     Feb 15 to Oct 31 evergreen  no order by date
   An element marked data-gift="key" takes COPY[season][key] as its content;
   null hides it, and a missing key keeps the HTML. Preview any date with
   ?vt_date=YYYY-MM-DD. */
(function () {
  let today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date());
  const forced = new URLSearchParams(location.search).get("vt_date");
  if (forced && /^\d{4}-\d{2}-\d{2}$/.test(forced)) today = forced;
  const md = today.slice(5);
  const season =
    md >= "11-01" && md <= "12-03" ? "christmas" :
    md >= "12-04" || md <= "01-21" ? "valentines" :
    md <= "02-14" ? "late" : "evergreen";
  document.documentElement.dataset.season = season;
  if (season === "valentines") return;

  const facts = () =>
    `<div><dt>Shipping</dt><dd>$5 flat, free on orders over $75, US only for now</dd></div>` +
    `<div><dt>Send it</dt><dd>Enter their address at checkout and it ships straight to them</dd></div>`;
  const orderSection = (id, heading, text, first) =>
    `<h2 class="help__heading" id="${id}">${heading}</h2>` +
    `<p>Every piece is printed to order, so it needs a little lead time. Orders leave within 5 to 10 business days, then travel for a few more.${text}</p>` +
    `<dl class="help__facts">${first || ""}${facts()}</dl>`;
  const teeLede = "Black tees and swimwear for the goth who surfs, printed to order, from $34.";
  const heartLede = "Bleeding hearts, black roses and blood red on black, printed to order, from $34.";
  const late = " The January 21 order by date for Valentine's Day has passed, so a new order arrives after February 14.";
  const nextDrop = {
    "signup-heading": "Hear about the next drop.",
    "signup-sub": "Leave your email for first look at the next drop. Only the drops, never noise.",
    "signup-button": "Sign me up",
    success: "You're in. We'll email you about the next drop."
  };

  const COPY = {
    christmas: {
      strip: null,
      "gifts-vday": null,
      "gifts-lede": `${teeLede} For Christmas in the US, order by December 3.`,
      "gifts-order": orderSection("order-by-heading", "Order by December 3 for Christmas",
        " Order by December 3 to have it in the US by Christmas.",
        "<div><dt>Order by</dt><dd>December 3 for US delivery by Christmas</dd></div>"),
      "gifts-signup-sub": "Still deciding? Leave your email and we will send one reminder before the December 3 order by date, plus first look at the next drop. Only the drops, never noise.",
      "gifts-success": "You're in. We'll email you before the December 3 order by date."
    },
    late: {
      strip: `<p><strong>Valentine's Day gifts for the goth in your life.</strong> Ordered now, they arrive after February 14. <a href="/valentines-gifts.html">See the Valentine's gift guide</a></p>`,
      "gifts-vday": `<h2 class="help__heading" id="valentines-heading">Valentine's Day gifts</h2><p>A skull and bleeding heart crop tee, a black rose one piece and matching rash guards for the two of you. Every piece is printed to order, and the January 21 order by date has passed, so a new order arrives after February 14.</p><p><a class="btn" href="/valentines-gifts.html">See the Valentine's gift guide</a></p>`,
      "gifts-lede": `${teeLede} Ordered now, it arrives after Valentine's Day.`,
      "order-toc": "Shipping time",
      "gifts-order": orderSection("order-by-heading", "Ordered now, it arrives after Valentine's Day", late),
      "v-lede": `${heartLede} Ordered now, it arrives after Valentine's Day.`,
      "v-order": orderSection("order-by-heading", "Ordered now, it arrives after Valentine's Day", late),
      ...nextDrop
    },
    evergreen: {
      strip: null,
      "gifts-vday": null,
      "gifts-lede": teeLede,
      "order-toc": "Shipping time",
      "gifts-order": orderSection("order-by-heading", "Printed to order", ""),
      "v-lede": heartLede,
      "v-order": orderSection("order-by-heading", "Printed to order", ""),
      ...nextDrop
    }
  };
  const copy = COPY[season];
  /* The signup keys are shared by both gift pages unless a page has its own. */
  const lookup = (key) => (key in copy ? copy[key] : copy[key.replace(/^(gifts|v)-/, "")]);

  document.querySelectorAll("[data-gift]").forEach((el) => {
    const value = lookup(el.dataset.gift);
    if (value === null) {
      el.hidden = true;
      el.style.display = "none";
    } else if (value !== undefined) {
      el.innerHTML = value;
    }
  });
  document.querySelectorAll("form[data-gift-success]").forEach((f) => {
    const value = lookup(f.dataset.giftSuccess);
    if (value) f.dataset.success = value;
  });

  document.querySelectorAll("[data-gift-cutoff]").forEach((el) => {
    const t = el.querySelector("[data-gift-cutoff-text]");
    if (season === "christmas") {
      el.setAttribute("href", "/gifts.html#order-by");
      if (t) t.textContent = "Order by Dec 3 for Christmas";
    } else if (season === "late") {
      if (t) t.textContent = "Ordered now, it arrives after Valentine's Day";
    } else {
      el.hidden = true;
    }
  });
})();
