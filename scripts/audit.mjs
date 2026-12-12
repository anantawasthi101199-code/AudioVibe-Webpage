// UI audit against a local static server (npm run serve), in the installed Chrome:
// every page at phone, laptop and desktop widths. Checks WCAG 2.2 AA with axe,
// sideways overflow, tap targets under 24px, and saves a full-page screenshot of each.
// Usage: node scripts/audit.mjs [baseUrl]   Exit code 1 if anything fails.
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import { mkdirSync, readFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://127.0.0.1:8080';
const shows = JSON.parse(readFileSync(new URL('../data/shows.json', import.meta.url), 'utf8'));
const pages = ['/', '/shows/', ...shows.map((s) => `/shows/${s.id}/`), '/support.html', '/privacy.html', '/delete-account.html', '/android/ad/'];
const sizes = { phone: [390, 844], laptop: [1366, 768], desktop: [1920, 1080] };
const out = process.env.AUDIT_OUT ?? 'work/audit';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
let bad = 0;
for (const [name, [width, height]] of Object.entries(sizes)) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  for (const path of pages) {
    await page.goto(base + path, { waitUntil: 'networkidle' });
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const layout = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      small: [...document.querySelectorAll('a[href], button, input, select, summary, [role="slider"]')].filter((e) => {
        const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
        return r.width > 0 && s.visibility !== 'hidden' && s.opacity !== '0' && !e.matches('.skip') && s.display !== 'inline' && (r.width < 24 || r.height < 24);
      }).map((e) => e.textContent.trim().slice(0, 30) || e.outerHTML.slice(0, 60)),
    }));
    const issues = [
      ...axe.violations.map((v) => `axe ${v.impact} ${v.id}: ${v.help} (${v.nodes.length}x) ${v.nodes[0].target}`),
      ...(layout.overflow > 0 ? [`overflows sideways by ${layout.overflow}px`] : []),
      ...(layout.small.length ? [`tap targets under 24px: ${layout.small.slice(0, 5).join(' | ')}`] : []),
    ];
    bad += issues.length;
    console.log(`${issues.length ? 'FAIL' : 'ok  '} ${name.padEnd(7)} ${path}${issues.map((i) => `\n       ${i}`).join('')}`);
    // Scroll through once so lazy images load before the full-page screenshot.
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); });
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: `${out}/${name}${path.replace(/[/?=.]/g, '_')}.png`, fullPage: true });
  }
  await ctx.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
