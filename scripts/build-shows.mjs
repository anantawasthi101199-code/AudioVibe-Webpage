// Builds /shows/, /shows/<id>/ and sitemap.xml from data/shows.json plus the
// public episode and series lists on api.audiovibe.co. It also fills the show
// grid and the footer of index.html between their marker comments.
//
//   node scripts/build-shows.mjs            fetch live data, then build
//   node scripts/build-shows.mjs --offline  build from the last fetch (data/live.json)
//
// Only public, logged-out data is read: the share pages and the API sitemap,
// which already leave out mature content, private and banned accounts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://audiovibe.co';
const API = 'https://api.audiovibe.co';
const PLAY = 'https://play.google.com/store/apps/details?id=co.audiovibe&referrer=utm_source%3Dwebsite%26utm_medium%3Dshow%26utm_campaign%3D';
const IOS = 'https://apps.apple.com/app/id6773122040';
const shows = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/shows.json'), 'utf8'));
const LIVE = path.join(ROOT, 'data/live.json');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dec = (s) => s.replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
// JSON inside <script>: "<" escaped so no value can close the tag.
const ld = (o) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...o }).replace(/</g, '\\u003c')}</script>`;

async function fetchLive() {
  const get = async (u) => {
    const r = await fetch(u, { headers: { 'User-Agent': 'audiovibe-site-build' } });
    if (!r.ok) throw new Error(`${u} ${r.status}`);
    return r.text();
  };
  const sitemap = await get(`${API}/sitemap.xml`);
  const live = {};
  for (const s of shows) {
    const page = await get(`${API}/@${s.handle}`);
    const episodes = [...page.matchAll(new RegExp(`ac-title" href="${API}/@${s.handle}/audio/([0-9a-f-]{36})">([^<]*)<`, 'g'))]
      .map((m) => ({ url: `${API}/@${s.handle}/audio/${m[1]}`, title: dec(m[2]) }))
      .filter((e, i, a) => a.findIndex((x) => x.url === e.url) === i);
    const ogImage = (page.match(/<meta property="og:image" content="([^"]+)"/) || [])[1] || '';
    const series = [];
    for (const [, url] of sitemap.matchAll(new RegExp(`<loc>(${API}/@${s.handle}/series/[0-9a-f-]{36})</loc>`, 'g'))) {
      const html = await get(url);
      const block = (html.match(/<script type="application\/ld\+json">([^<]*)<\/script>/) || [])[1];
      const data = block ? JSON.parse(block.replace(/\\u003c/g, '<')) : {};
      const n = (html.match(/([0-9,]+) episodes?</) || [])[1];
      const desc = data.description || '';
      // Descriptions that only restate the title and channel blurb add nothing.
      series.push({ url, title: data.name || 'Series', description: desc.startsWith((data.name || '') + ', from ') ? '' : desc, episodes: n ? Number(n.replace(/,/g, '')) : null });
    }
    series.sort((a, b) => (b.episodes || 0) - (a.episodes || 0));
    live[s.id] = { episodes, series, ogImage };
    console.log(`${s.id}: ${episodes.length} episodes, ${series.length} series`);
  }
  fs.writeFileSync(LIVE, JSON.stringify({ fetchedAt: new Date().toISOString(), shows: live }, null, 1) + '\n');
  return live;
}

const live = process.argv.includes('--offline') ? JSON.parse(fs.readFileSync(LIVE, 'utf8')).shows : await fetchLive();

const ICON = {
  play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 3.5v17l15-8.5z"/></svg>',
  apple: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6c1.2-2.2 3-3.4 5-3.3.2 2-.6 3.7-1.9 4.9"/><path d="M18.7 16.5c-.7 1.7-1.6 3.3-2.9 4.4-.9.8-2 .9-3 .4-1-.5-2.1-.5-3.1 0-1 .5-2.1.4-3-.4C4.4 18.7 3 15.3 3 12.4 3 9.2 5.1 7.4 7.4 7.4c1.1 0 2 .4 2.8.7.6.2 1 .2 1.6 0 .8-.3 1.8-.7 3-.7 1.7 0 3.2.8 4.1 2.1-2 1.3-2.4 4.2-.2 5.7z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  tri: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12-7.5z"/></svg>',
};

const head = ({ title, description, url, image, alt, extra = '' }) => `<!DOCTYPE html>
<html lang="en-GB" class="no-js">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${url}" />
  <link rel="icon" href="/assets/av-icon.png" type="image/png" />
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png" />
  <meta name="theme-color" content="#050a14" />
  <meta property="og:site_name" content="AudioVibe" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${esc(image)}" />
  <meta property="og:image:alt" content="${esc(alt || title)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${esc(image)}" />
  <link rel="preload" href="/assets/fonts/nunito.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="/assets/base.css" />
  <link rel="stylesheet" href="/assets/shows.css" />
  <script>document.documentElement.classList.replace('no-js', 'js');</script>
  <script type="module" src="/assets/site.js"></script>
  ${extra}
</head>`;

const nav = (current) => `
<a class="skip" href="#main">Skip to content</a>
<header class="nav">
  <div class="wrap nav-in">
    <a class="brand" href="/" aria-label="AudioVibe home"><img src="/assets/av-icon.png" alt="" width="32" height="32" /><span>Audio<span class="grad">Vibe</span></span></a>
    <nav aria-label="Main">
      <ul class="nav-links" id="links">
        <li><a href="/shows/"${current === 'hub' ? ' aria-current="page"' : ''}>Shows</a></li>
        <li><a href="/#app">The app</a></li>
        <li><a href="/#creators">For creators</a></li>
        <li><a href="/support.html">Support</a></li>
      </ul>
    </nav>
    <a class="btn small" href="#download">Get the app</a>
    <button class="menu-btn" type="button" aria-label="Menu" aria-expanded="false" aria-controls="links">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
    </button>
  </div>
</header>`;

// The site footer, shared with index.html.
const footer = `<footer class="foot">
  <div class="wrap">
    <div class="foot-grid">
      <div>
        <a class="brand" href="/" aria-label="AudioVibe home"><img src="/assets/av-icon.png" alt="" width="32" height="32" loading="lazy" /><span>Audio<span class="grad">Vibe</span></span></a>
        <p>A feed you listen to, for the hours you can't look at a screen.</p>
      </div>
      <div>
        <h3>Listen</h3>
        <ul>
          <li><a href="${PLAY}footer" data-store="play" target="_blank" rel="noopener">Android app</a></li>
          <li><a href="${IOS}" data-store="ios" target="_blank" rel="noopener">iPhone app</a></li>
          <li><a href="/shows/">Shows</a></li>
        </ul>
      </div>
      <div>
        <h3>Help</h3>
        <ul>
          <li><a href="/support.html">Support</a></li>
          <li><a href="/#creators">For creators</a></li>
          <li><a href="mailto:generalinquiries@audiovibe.co">Contact us</a></li>
        </ul>
      </div>
      <div>
        <h3>Legal</h3>
        <ul>
          <li><a href="/privacy.html">Privacy</a></li>
          <li><a href="/terms.html">Terms</a></li>
          <li><a href="/delete-account.html">Delete account</a></li>
        </ul>
      </div>
    </div>
    <small>&copy; ${new Date().getFullYear()} Alpha Tech Labs Ltd. Registered in England and Wales.</small>
  </div>
</footer>`;

// Install button that follows phone readers; site.js points it at the right store.
const getbar = (campaign) => `
<div class="getbar" id="getbar">
  <img src="/assets/av-icon.png" alt="" width="40" height="40" loading="lazy" />
  <div><b>AudioVibe</b><span>Free short audio stories</span></div>
  <a class="btn small" id="getbar-link" data-store="play" href="${esc(PLAY + campaign)}" target="_blank" rel="noopener">Get the app</a>
</div>`;

const colors = (s) => `--c1:${s.colors[0]};--c2:${s.colors[1]}`;
const art = (s) => `/assets/channels/${s.id}.webp`;

// Bars shaped by the show's name: the same show always draws the same print.
function voiceprint(seed, n = 64) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
  return Array.from({ length: n }, (_, i) => {
    const env = Math.sin((Math.PI * (i + 0.5)) / n);
    const v = Math.round(12 + 88 * env * (0.35 + 0.65 * rand()));
    return `<i style="--h:${v};--i:${i}"></i>`;
  }).join('');
}

const BADGE_PLAY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M5 3.5v17l15-8.5z"/><path d="M5 3.5l10 11M5 20.5l10-11"/></svg>';
const BADGE_APPLE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6c1.2-2.2 3-3.4 5-3.3.2 2-.6 3.7-1.9 4.9"/><path d="M18.7 16.5c-.7 1.7-1.6 3.3-2.9 4.4-.9.8-2 .9-3 .4-1-.5-2.1-.5-3.1 0-1 .5-2.1.4-3-.4C4.4 18.7 3 15.3 3 12.4 3 9.2 5.1 7.4 7.4 7.4c1.1 0 2 .4 2.8.7.6.2 1 .2 1.6 0 .8-.3 1.8-.7 3-.7 1.7 0 3.2.8 4.1 2.1-2 1.3-2.4 4.2-.2 5.7z"/></svg>';
function storeButtons(campaign) {
  return `<div class="badges">
        <a class="badge" data-store="play" href="${esc(PLAY + campaign)}" target="_blank" rel="noopener">${BADGE_PLAY}<span><small>GET IT ON</small><b>Google Play</b></span></a>
        <a class="badge" data-store="ios" href="${IOS}" target="_blank" rel="noopener">${BADGE_APPLE}<span><small>Download on the</small><b>App Store</b></span></a>
      </div>`;
}

// Closing install section for the show pages and the hub.
const cta = (heading, text, campaign) => `
  <section class="section" id="download" aria-labelledby="download-title">
    <div class="wrap">
      <div class="cta">
        <img class="icon" src="/assets/av-icon.png" alt="" width="72" height="72" loading="lazy" />
        <h2 id="download-title">${heading}</h2>
        <p>${text}</p>
        ${storeButtons(campaign)}
      </div>
    </div>
  </section>`;

function showPage(s) {
  const l = live[s.id] || { episodes: [], series: [], ogImage: '' };
  const url = `${SITE}/shows/${s.id}/`;
  const title = `${s.name}: ${s.genre} | AudioVibe Originals`;
  const description = `${s.tagline} ${s.intro}`.slice(0, 158).replace(/\s+\S*$/, '') + '.';
  const image = l.ogImage || `${SITE}${art(s)}`;
  const others = shows.filter((o) => o.id !== s.id);
  const epCount = l.series.reduce((n, x) => n + (x.episodes || 0), 0) + l.episodes.length;

  const episodes = l.episodes.length
    ? `<div>
        <h2 class="rise">Play an episode now</h2>
        <p class="lede rise">Short episodes from ${esc(s.name)}. Each one plays in your browser, no app needed.</p>
        <ul class="eps">${l.episodes.slice(0, 8).map((e) => `
          <li class="rise"><a href="${esc(e.url)}"><span class="play" aria-hidden="true">${ICON.tri}</span><b>${esc(e.title)}</b><small>Plays in browser</small></a></li>`).join('')}
        </ul>
      </div>` : '';
  const series = l.series.length
    ? `<div>
        <h2 class="rise">Series</h2>
        <p class="lede rise">Longer stories told in episodes. Follow one in the app and the next episode starts by itself.</p>
        <ul class="series">${l.series.map((x) => `
          <li class="rise"><a href="${esc(x.url)}"><b>${esc(x.title)}</b>${x.description ? `<span>${esc(x.description)}</span>` : ''}${x.episodes ? `<em>${x.episodes} ${x.episodes === 1 ? 'episode' : 'episodes'}</em>` : ''}</a></li>`).join('')}
        </ul>
      </div>` : '';
  const listen = episodes || series
    ? `<section class="block"><div class="wrap two">${episodes}${series}</div></section>`
    : `<section class="block"><div class="wrap"><h2 class="rise">Listen in the app</h2>
        <p class="lede rise">Every episode of ${esc(s.name)} is in the AudioVibe app, free. Follow the show and new episodes come to you.</p>
        <div class="actions">${storeButtons(s.id)}</div></div></section>`;

  const data = [
    ld({
      '@type': 'PodcastSeries', name: s.name, description: `${s.tagline} ${s.intro}`, url, image: `${SITE}${art(s)}`,
      genre: s.genre, inLanguage: 'en',
      author: { '@type': 'Organization', name: 'AudioVibe Originals', url: `${SITE}/shows/` },
      publisher: { '@type': 'Organization', name: 'AudioVibe', url: SITE, logo: `${SITE}/assets/av-icon.png` },
      sameAs: [`${API}/@${s.handle}`],
      ...(l.episodes.length ? { hasPart: l.episodes.slice(0, 8).map((e) => ({ '@type': 'PodcastEpisode', name: e.title, url: e.url })) } : {}),
    }),
    ld({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'AudioVibe', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Shows', item: `${SITE}/shows/` },
        { '@type': 'ListItem', position: 3, name: s.name, item: url },
      ],
    }),
  ].join('\n  ');

  return `${head({ title, description, url, image, alt: `${s.name} show artwork`, extra: data })}
<body class="show" style="--a1:${s.colors[0]};--a2:${s.colors[1]}">
${nav('show')}
<main id="main">
  <header class="show-hero">
    <div class="wrap">
      <div class="show-grid">
        <div class="art"><img src="${art(s)}" alt="${esc(s.name)} show artwork" width="320" height="320" style="view-transition-name:art-${s.id}" /><span class="ai" title="Written and voiced with AI">AI</span></div>
        <div>
          <ol class="crumbs"><li><a href="/">AudioVibe</a></li><li><a href="/shows/">Shows</a></li></ol>
          <h1><span class="tint">${esc(s.name)}</span></h1>
          <p class="tagline">${esc(s.tagline)}</p>
          <p class="intro">${esc(s.intro)}</p>
          <ul class="facts">
            <li>${esc(s.genre)}</li><li>Hosted by ${esc(s.host)}</li>${epCount ? `<li>${epCount} episodes to play</li>` : ''}<li>Free to listen</li>
          </ul>
          <div class="actions">${storeButtons(s.id)}</div>
        </div>
      </div>
      <div class="voiceprint" aria-hidden="true">${voiceprint(s.name)}</div>
    </div>
  </header>
  ${listen}
  <section class="block">
    <div class="wrap two">
      <div>
        <h2 class="rise">About the show</h2>
        <p class="note rise">${esc(s.format)}</p>
        <p class="note rise">${esc(s.name)} is an AudioVibe Original: written and voiced with AI, and checked by people before it is published. ${esc(s.host)} is the show's AI host, and every episode carries an AI label in the app.</p>
        <p class="note rise">Looking for ${esc(s.keyword)} to hear on a commute, a walk or before sleep? Download AudioVibe, follow ${esc(s.name)} and new episodes appear in your feed. You can also <a href="${API}/@${s.handle}">open the channel in your browser</a>.</p>
      </div>
      <div>
        <h2 class="rise">How it fits your day</h2>
        <p class="note rise">AudioVibe is a feed you listen to. Press play and it keeps going, one story after another, with lock screen and headphone controls. Download episodes into folders for listening with no signal, and set a sleep timer that fades out on its own.</p>
      </div>
    </div>
  </section>
  <section class="block">
    <div class="wrap">
      <h2 class="rise">More AudioVibe Originals</h2>
      <ul class="more">${others.map((o) => `
        <li class="rise" style="${colors(o)}"><a href="/shows/${o.id}/"><img src="${art(o)}" alt="" width="320" height="320" loading="lazy" style="view-transition-name:art-${o.id}" /><b>${esc(o.name)}</b><span>${esc(o.genre)}</span></a></li>`).join('')}
      </ul>
    </div>
  </section>
  ${cta(`Hear ${esc(s.name)} <span class="tint">free</span>`, `Follow ${esc(s.name)} in AudioVibe and new episodes come to you. Free on Android and iPhone.`, s.id + '_end')}
</main>
${footer}
${getbar(s.id + '_bar')}
</body>
</html>
`;
}

function hubPage() {
  const url = `${SITE}/shows/`;
  const title = 'AudioVibe Originals: true crime, history, myths and more';
  const description = 'Ten free audio shows from AudioVibe: true crime, unexplained mysteries, history, myths and legends, geopolitics, business, science, psychology, health and fantasy drama.';
  const data = [
    ld({
      '@type': 'CollectionPage', name: 'AudioVibe Originals', url, description,
      mainEntity: { '@type': 'ItemList', itemListElement: shows.map((s, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/shows/${s.id}/`, name: s.name })) },
    }),
    ld({ '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'AudioVibe', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Shows', item: url },
    ] }),
  ].join('\n  ');
  return `${head({ title, description, url, image: `${SITE}/og/share.jpg`, extra: data })}
<body>
${nav('hub')}
<main id="main">
  <header class="hub-head">
    <div class="wrap">
      <h1>Ten shows to <span class="grad">hear, not watch</span></h1>
      <p>AudioVibe Originals are made in our own studio, written and voiced with AI and checked by people. Every one is free in the app, and many episodes play right here in your browser.</p>
    </div>
  </header>
  <div class="wrap">
    <ol class="rows">${shows.map((s) => `
      <li><a class="row rise" style="${colors(s)}" href="/shows/${s.id}/">
        <img src="${art(s)}" alt="" width="320" height="320" style="view-transition-name:art-${s.id}" />
        <div><span class="genre">${esc(s.genre)}</span><h2><span>${esc(s.name)}</span></h2><p>${esc(s.tagline)} ${esc(s.intro.split('. ')[0].replace(/[.]$/, ''))}.</p></div>
        <span class="go" aria-hidden="true">${ICON.arrow}</span>
      </a></li>`).join('')}
    </ol>
  </div>
  ${cta('Every show, <span class="grad">free in the app</span>', 'Follow a show and new episodes come to you. Free on Android and iPhone.', 'hub')}
</main>
${footer}
${getbar('hub_bar')}
</body>
</html>
`;
}

function write(rel, html) {
  const file = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}
write('shows/index.html', hubPage());

// The home page's show grid and footer come from here too, so they never drift.
const homeShows = `<!-- shows:start (filled in by scripts/build-shows.mjs from data/shows.json) -->
      <ul class="rail shows" role="list">${shows.map((s) => `
        <li><a class="show-card" style="${colors(s)}" href="/shows/${s.id}/"><img src="${art(s)}" alt="" width="320" height="320" loading="lazy" style="view-transition-name:art-${s.id}" /><span class="ai" title="Written and voiced with AI">AI</span><b>${esc(s.name)}</b><span>${esc(s.genre)}</span></a></li>`).join('')}
      </ul>
      <!-- shows:end -->`;
const indexFile = path.join(ROOT, 'index.html');
const index = fs.readFileSync(indexFile, 'utf8')
  .replace(/<!-- shows:start[\s\S]*?<!-- shows:end -->/, homeShows)
  .replace(/<!-- footer:start[\s\S]*?<!-- footer:end -->/, `<!-- footer:start (filled in by scripts/build-shows.mjs) -->\n${footer}\n<!-- footer:end -->`);
fs.writeFileSync(indexFile, index);
for (const s of shows) write(`shows/${s.id}/index.html`, showPage(s));

const today = new Date().toISOString().slice(0, 10);
const urls = ['/', '/shows/', ...shows.map((s) => `/shows/${s.id}/`), '/support.html', '/privacy.html', '/delete-account.html'];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `<url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`);
console.log(`built ${shows.length} show pages, the hub and sitemap.xml`);
