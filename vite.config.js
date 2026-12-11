import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

const root = import.meta.dirname;
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

/** A value still holding a bracketed token from the brief counts as "not set". */
const isSet = (v) => typeof v === 'string' && v.trim() !== '' && !/^\[.*\]$/.test(v.trim());
const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const urlIsSet = (u) => isSet(u) && !/\.example\/?$/.test(u.trim());

function formatPrice(price, site) {
  if (price == null || price === '') return '';
  if (isSet(site.currency)) {
    try {
      return new Intl.NumberFormat(site.locale || 'en', {
        style: 'currency',
        currency: site.currency,
        maximumFractionDigits: Number.isInteger(price) ? 0 : 2,
      }).format(price);
    } catch {
      /* fall through to the plain number */
    }
  }
  return String(price);
}

function groupMenu(menu) {
  const groups = new Map();
  for (const item of menu.items) {
    const key = item.category || 'Menu';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return groups;
}

function productsHtml(menu, site) {
  const total = String(menu.items.length).padStart(2, '0');
  return menu.items
    .map((item, i) => {
      const price = formatPrice(item.price, site);
      return `
          <article class="product" data-product="${esc(item.id)}">
            <p class="product__index label" data-reveal><span>${String(i + 1).padStart(2, '0')}</span> / ${total}</p>
            <h3 class="product__name" data-reveal>${esc(item.name)}</h3>
            <p class="product__desc" data-reveal>${esc(item.description)}</p>
            ${price ? `<p class="product__price" data-reveal>${esc(price)}</p>` : ''}
          </article>`;
    })
    .join('');
}

function menuHtml(menu, site) {
  let out = '';
  for (const [name, items] of groupMenu(menu)) {
    out += `
        <div class="menu__group">
          <h3 class="label">${esc(name)}</h3>
          <ul class="menu__list">${items
            .map((item) => {
              const price = formatPrice(item.price, site);
              return `
            <li class="menu__item">
              <div class="menu__row">
                <span class="menu__name">${esc(item.name)}</span>
                ${price ? `<span class="menu__price">${esc(price)}</span>` : ''}
              </div>
              <p class="menu__desc">${esc(item.description)}</p>
            </li>`;
            })
            .join('')}
          </ul>
        </div>`;
  }
  return out;
}

function contactHtml(site) {
  const phone = isSet(site.phone)
    ? `<a href="tel:${esc(site.phone.replace(/[^\d+]/g, ''))}">${esc(site.phone)}</a>`
    : esc(site.phone);
  const email = isSet(site.email) ? `<a href="mailto:${esc(site.email)}">${esc(site.email)}</a>` : esc(site.email);
  const insta = isSet(site.instagram)
    ? `<a href="${esc(site.instagram)}" rel="noopener">Instagram</a>`
    : `Instagram: ${esc(site.instagram)}`;
  return { phone, email, insta };
}

function mapHtml(site, manifest) {
  const inner = manifest.map
    ? `<img src="./${esc(manifest.map.file)}" width="${manifest.map.w}" height="${manifest.map.h}" alt="Map showing where to find ${esc(site.name)}" loading="lazy" decoding="async">`
    : `<span class="map__standin"><svg width="24" height="24" aria-hidden="true"><use href="#i-pin"/></svg><span>${esc(site.address)}</span><span class="ph-chip">PLACEHOLDER: map image</span></span>`;
  if (isSet(site.mapUrl)) {
    return `<a class="map" href="${esc(site.mapUrl)}" target="_blank" rel="noopener">${inner}<span class="map__cta label">Open in Maps <svg width="20" height="20" aria-hidden="true"><use href="#i-arrow"/></svg></span></a>`;
  }
  return `<div class="map">${inner}<span class="map__cta label">Map link not set</span></div>`;
}

function jsonLd(site, menu) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'CafeOrCoffeeShop',
    name: site.name,
    description: site.description,
    slogan: site.concept,
    servesCuisine: 'Coffee',
  };
  if (urlIsSet(site.url)) {
    data.url = site.url;
    data.image = new URL('og.jpg', site.url).href;
  }
  if (isSet(site.address)) data.address = { '@type': 'PostalAddress', streetAddress: site.address };
  if (isSet(site.phone)) data.telephone = site.phone;
  if (Array.isArray(site.openingHoursSpecification) && site.openingHoursSpecification.length) {
    data.openingHoursSpecification = site.openingHoursSpecification.map((s) => ({
      '@type': 'OpeningHoursSpecification',
      ...s,
    }));
  } else if (isSet(site.hours)) {
    data.openingHours = site.hours;
  }
  if (isSet(site.mapUrl)) data.hasMap = site.mapUrl;
  if (isSet(site.instagram)) data.sameAs = [site.instagram];
  data.hasMenu = {
    '@type': 'Menu',
    hasMenuSection: [...groupMenu(menu)].map(([name, items]) => ({
      '@type': 'MenuSection',
      name,
      hasMenuItem: items.map((item) => {
        const entry = { '@type': 'MenuItem', name: item.name, description: item.description };
        if (item.price != null && isSet(site.currency)) {
          entry.offers = { '@type': 'Offer', price: String(item.price), priceCurrency: site.currency };
        }
        return entry;
      }),
    })),
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

/** Fills index.html from src/data/site.json and src/data/menu.json at build and dev time. */
function siteHtml() {
  return {
    name: 'site-html',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const site = readJson('src/data/site.json');
        const menu = readJson('src/data/menu.json');
        const manifest = readJson('src/data/assets.manifest.json');
        const c = contactHtml(site);
        const hasUrl = urlIsSet(site.url);
        const head = [
          `<title>${esc(site.name)} | Specialty coffee</title>`,
          `<meta name="description" content="${esc(site.description)}">`,
          hasUrl ? `<link rel="canonical" href="${esc(site.url)}">` : '',
          `<meta property="og:type" content="website">`,
          `<meta property="og:title" content="${esc(site.name)} | ${esc(site.concept)}">`,
          `<meta property="og:description" content="${esc(site.description)}">`,
          hasUrl ? `<meta property="og:url" content="${esc(site.url)}">` : '',
          `<meta property="og:image" content="${hasUrl ? esc(new URL('og.jpg', site.url).href) : 'og.jpg'}">`,
          `<meta property="og:image:width" content="1200">`,
          `<meta property="og:image:height" content="630">`,
          `<meta name="twitter:card" content="summary_large_image">`,
          jsonLd(site, menu),
        ]
          .filter(Boolean)
          .join('\n    ');
        const brand = manifest.logo
          ? `<img class="wordmark__img" src="./${esc(manifest.logo.file)}" alt="${esc(site.name)}">`
          : esc(site.name);
        const map = {
          brand,
          name: esc(site.name),
          concept: esc(site.concept),
          description: esc(site.description),
          address: esc(site.address),
          hours: esc(site.hours),
          phone: c.phone,
          email: c.email,
          instagram: c.insta,
          mapHref: isSet(site.mapUrl) ? esc(site.mapUrl) : '',
          whatsapp: isSet(site.whatsapp) ? esc(site.whatsapp.replace(/\D/g, '')) : '',
          itemCount: String(menu.items.length),
        };
        return html
          .replace('<!--@head-->', head)
          .replace('<!--@products-->', productsHtml(menu, site))
          .replace('<!--@menu-->', menuHtml(menu, site))
          .replace('<!--@map-->', mapHtml(site, manifest))
          .replace(/\{\{(\w+)\}\}/g, (m, key) => (key in map ? map[key] : m));
      },
    },
  };
}

/** Adds a preload for the display font so the LCP headline swaps early. */
function fontPreload() {
  return {
    name: 'font-preload',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const font = Object.keys(ctx.bundle).find((f) => /fraunces.*\.woff2$/.test(f));
        if (!font) return html;
        return html.replace(
          '</title>',
          `</title>\n    <link rel="preload" href="./${font}" as="font" type="font/woff2" crossorigin>`
        );
      },
    },
  };
}

/** sitemap.xml and robots.txt from site.json. */
function seoFiles() {
  return {
    name: 'seo-files',
    generateBundle() {
      const site = readJson('src/data/site.json');
      const url = site.url.endsWith('/') ? site.url : site.url + '/';
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${esc(url)}</loc><changefreq>monthly</changefreq><priority>1.0</priority></url>\n</urlset>\n`,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${url}sitemap.xml\n`,
      });
    },
  };
}

/** Vite cannot run PHP. This stands in for public/api/reserve.php in dev and preview. */
function devApi() {
  const handler = (req, res, next) => {
    if (!req.url || !req.url.split('?')[0].endsWith('/api/reserve.php')) return next();
    const send = (code, body) => {
      res.statusCode = code;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(body));
    };
    if (req.method === 'GET') return send(200, { ok: true, ts: Math.floor(Date.now() / 1000), sig: 'dev-mock' });
    if (req.method !== 'POST') return send(405, { ok: false, error: 'method' });
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      let body = {};
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return send(400, { ok: false, error: 'bad_json' });
      }
      const errors = {};
      if (!body.name || String(body.name).trim().length < 2) errors.name = 'Enter your name.';
      if (!/^[+\d][\d\s().-]{6,19}$/.test(String(body.phone || ''))) errors.phone = 'Enter a valid phone number.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.date || ''))) errors.date = 'Choose a date.';
      if (!/^\d{2}:\d{2}$/.test(String(body.time || ''))) errors.time = 'Choose a time.';
      const guests = Number(body.guests);
      if (!Number.isInteger(guests) || guests < 1 || guests > 12) errors.guests = 'Guests must be 1 to 12.';
      if (Object.keys(errors).length) return send(422, { ok: false, error: 'validation', fields: errors });
      console.log('[dev api] reservation (mock, not sent):', body);
      send(200, { ok: true, mock: true });
    });
  };
  return {
    name: 'dev-api',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [siteHtml(), fontPreload(), seoFiles(), devApi()],
  build: {
    outDir: 'dist',
    target: 'es2022',
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 900,
  },
  server: { host: true },
});
