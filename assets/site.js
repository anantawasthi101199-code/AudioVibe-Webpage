// Small enhancements for every page. Everything on the page is readable without
// this file; it adds the menu toggle, the sample player, the phone install bar,
// the creator application and per-channel install tracking.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const IOS_URL = 'https://apps.apple.com/app/id6773122040';

/* ?src=ig_bio on any audiovibe.co link becomes the Play utm_source, so installs
   show up per channel in Play Console (Audio-Vibe/docs/GROWTH_PLAN.md). */
{
  const src = new URLSearchParams(location.search).get('src');
  if (src && /^[a-z0-9_-]{1,30}$/i.test(src)) {
    $$('a[href*="play.google.com"]').forEach((a) => { a.href = a.href.replace('utm_source%3Dwebsite', `utm_source%3D${src.toLowerCase()}`); });
  }
}

/* Menu on phones */
{
  const btn = $('.menu-btn'), links = $('#links');
  if (btn && links) {
    const set = (open) => { links.classList.toggle('open', open); btn.setAttribute('aria-expanded', open); };
    btn.addEventListener('click', () => set(!links.classList.contains('open')));
    links.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  }
}

/* Sample player: the hero card and the mini player share one <audio> */
const dock = $('#dock');
let dockWanted = false;
const audio = $('#sample');
if (audio) {
  // Real shorts from production, copied from api.audiovibe.co/preview/<id>.mp3.
  const SHORTS = [
    { id: '62a879cd-305a-4a0f-ba60-6b4409218fcb', file: 'microwave', title: 'The Microwave Oven: The Melted Chocolate Bar', chan: 'Eureka Tales', handle: 'eurekatales' },
    { id: '7e597585-66ae-4a0f-8e03-d0f771a6edf7', file: 'bad-comment', title: 'Why You Remember the One Bad Comment', chan: 'Psyche Session', handle: 'psychesession' },
    { id: 'ad2ea80a-3221-4617-be29-d62ddffc6af6', file: 'uber', title: 'Uber: The Taxi Company With No Taxis', chan: 'Business Decoded', handle: 'businessdecoded' },
    { id: '1bb105de-2d55-44d8-9001-5f42f7a6bec1', file: 'maui', title: 'Maui Snares the Sun at Haleakala', chan: 'Mythic Archives', handle: 'mythicarchives' },
  ];
  const players = [$('#np'), dock];
  const parts = (name) => players.flatMap((p) => $$(`[data-np="${name}"]`, p));
  let track = 0, started = false, dismissed = false, heroVisible = true;

  const load = (i, play) => {
    track = (i + SHORTS.length) % SHORTS.length;
    const s = SHORTS[track];
    audio.src = `/assets/shorts/${s.file}.mp3`;
    parts('cover').forEach((el) => { el.src = `/assets/shorts/${s.file}.webp`; });
    parts('title').forEach((el) => { el.textContent = s.title; });
    parts('chan').forEach((el) => { el.textContent = s.chan; });
    parts('link').forEach((el) => { el.href = `https://api.audiovibe.co/@${s.handle}/audio/${s.id}`; });
    if (play) start();
  };
  const start = async () => {
    started = true; dismissed = false;
    try { await audio.play(); } catch { /* blocked: the button stays on play */ }
  };
  const updateDock = () => {
    dockWanted = started && !dismissed && !heroVisible;
    dock.classList.toggle('show', dockWanted);
    updateBar();
  };
  const sync = () => {
    const on = !audio.paused;
    players.forEach((p) => p.classList.toggle('playing', on));
    parts('toggle').forEach((b) => b.setAttribute('aria-label', on ? 'Pause' : 'Play'));
    updateDock();
  };
  parts('toggle').forEach((b) => b.addEventListener('click', () => (audio.paused ? (audio.src ? start() : load(track, true)) : audio.pause())));
  parts('next').forEach((b) => b.addEventListener('click', () => load(track + 1, true)));
  $('#dock-close').addEventListener('click', () => { audio.pause(); dismissed = true; updateDock(); });
  audio.addEventListener('play', sync);
  audio.addEventListener('pause', sync);
  audio.addEventListener('ended', () => load(track + 1, true)); // like the feed: the next one starts by itself
  audio.addEventListener('loadedmetadata', () => parts('dur').forEach((el) => { el.textContent = fmt(audio.duration); }));
  audio.addEventListener('timeupdate', () => {
    const p = audio.duration ? audio.currentTime / audio.duration : 0;
    parts('fill').forEach((el) => { el.style.width = `${p * 100}%`; });
    parts('cur').forEach((el) => { el.textContent = fmt(audio.currentTime); });
    parts('seek').forEach((el) => el.setAttribute('aria-valuenow', Math.round(p * 100)));
  });
  parts('seek').forEach((el) => {
    el.addEventListener('click', (e) => {
      const r = el.getBoundingClientRect();
      if (audio.duration) audio.currentTime = clamp((e.clientX - r.left) / r.width) * audio.duration;
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') audio.currentTime += 10;
      if (e.key === 'ArrowLeft') audio.currentTime -= 10;
    });
  });
  new IntersectionObserver(([e]) => { heroVisible = e.isIntersecting; updateDock(); }).observe($('#np'));
}

/* Phone install bar: one button for the reader's own store, shown between the
   hero and the final call to install, and never on top of the mini player. */
const bar = $('#getbar');
let pastHero = false, atEnd = false;
function updateBar() {
  if (!bar) return;
  const show = pastHero && !atEnd && !dockWanted;
  bar.classList.toggle('show', show);
  document.body.classList.toggle('bar-up', show || dockWanted);
}
if (bar) {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) { const a = $('#getbar-link'); a.href = IOS_URL; a.dataset.store = 'ios'; }
  const top = $('.hero, .show-hero, .hub-head');
  const end = $('.cta');
  if (top) new IntersectionObserver(([e]) => { pastHero = !e.isIntersecting && e.boundingClientRect.top < 0; updateBar(); }).observe(top);
  if (end) new IntersectionObserver(([e]) => { atEnd = e.isIntersecting; updateBar(); }).observe(end);
}

/* Apply to be a creator: the same request the app's signup sheet sends, tagged as from the website. */
const dlg = $('#apply');
if (dlg) {
  const API = 'https://api.audiovibe.co/api/auth/creator-code/request';
  const MAX_LINKS = 5;
  const form = $('#apply-form'), done = $('#apply-done'), linksBox = $('#ap-links');
  const addBtn = $('#ap-add'), err = $('#ap-err'), send = $('#ap-send');

  const addLink = (value = '') => {
    const i = linksBox.children.length;
    const row = document.createElement('div');
    row.className = 'link-row';
    row.innerHTML = `<input id="ap-link-${i}" type="url" inputmode="url" autocapitalize="off" autocomplete="off" maxlength="300" placeholder="${i ? 'youtube.com/@yourname' : 'instagram.com/yourname'}" aria-label="Social link ${i + 1}">`;
    row.querySelector('input').value = value;
    if (i) {
      const rm = document.createElement('button');
      rm.type = 'button'; rm.textContent = '−'; rm.setAttribute('aria-label', 'Remove this link');
      rm.addEventListener('click', () => { row.remove(); addBtn.hidden = false; });
      row.appendChild(rm);
    }
    linksBox.appendChild(row);
    addBtn.hidden = linksBox.children.length >= MAX_LINKS;
    return row.querySelector('input');
  };
  addBtn.addEventListener('click', () => addLink().focus());
  const reset = () => { form.reset(); linksBox.innerHTML = ''; addLink(); err.textContent = ''; form.hidden = false; done.hidden = true; };
  $('#open-apply').addEventListener('click', () => { reset(); dlg.showModal(); $('#ap-name').focus(); });
  dlg.addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target === dlg) dlg.close(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    const data = new FormData(form);
    const name = (data.get('name') || '').trim();
    const email = (data.get('email') || '').trim();
    const phone = (data.get('phone') || '').trim();
    const links = $$('input', linksBox).map((i) => i.value.trim()).filter(Boolean);
    const fail = (msg, el) => { err.textContent = msg; el?.focus(); };
    if (!name) return fail('Enter your name.', form.elements.name);
    if (!links.length) return fail('Add at least one link to your social media.', $('input', linksBox));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter a valid email address.', form.elements.email);
    if (data.get('company')) return; // a bot filled the hidden field

    send.disabled = true; send.textContent = 'Sending...';
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone: phone || undefined, links, source: 'web' }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 429) throw new Error('You have sent a few applications already. Please try again in an hour.');
      // Only the server's own field checks are worth showing word for word.
      if (res.status === 400 && body?.error?.message) throw new Error(body.error.message);
      if (!res.ok) throw new Error(`We couldn't send your application just now. Please try again later, or email generalinquiries@audiovibe.co.`);
      $('#ap-done-email').textContent = email;
      $('#ap-ref').textContent = body?.data?.reference || '';
      $('#ap-ref').hidden = !body?.data?.reference;
      form.hidden = true; done.hidden = false;
      $('[data-close]', done).focus();
    } catch (x) {
      fail(x instanceof TypeError
        ? `We couldn't reach AudioVibe. Check your connection and try again, or email generalinquiries@audiovibe.co.`
        : x.message);
    } finally {
      send.disabled = false; send.textContent = 'Apply';
    }
  });
}
