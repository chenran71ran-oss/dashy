// Maintenance only: regenerates the bundled OpenMoji icons from scripts/openmoji-selection.mjs.
//   npm pack openmoji@17.0.0 && tar xzf openmoji-17.0.0.tgz
//   node scripts/sync-openmoji-icons.mjs ./package
// Each SVG keeps the original artwork; only its viewBox is re-framed to a square around the
// drawing, so every icon fills the same share of its box (OpenMoji canvases vary in margin),
// and given an intrinsic size so it fills the icon slot instead of shrinking to its minimum.
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import { categories, common, selection } from './openmoji-selection.mjs';

// Playwright is a maintenance tool here, not a project dependency (resolved via require paths).
const { chromium } = createRequire(import.meta.url)('playwright');
const source = process.argv[2];
if (!source) throw Error('Usage: node scripts/sync-openmoji-icons.mjs <openmoji package directory>');
const root = new URL('../', import.meta.url);
const out = new URL('public/portal-icons/openmoji/', root);
const FILL = 0.9; // Drawing (with outline) spans 90% of the square box.
const bare = emoji => emoji.replace(/\uFE0F/g, '');

const data = JSON.parse(await fs.readFile(`${source}/data/openmoji.json`, 'utf8'));
const byEmoji = new Map(data.filter(e => !e.skintone).map(e => [bare(e.emoji), e]));
const labels = Object.fromEntries(categories.map(c => [c.id, c.label]));
const commonSet = new Set(common.map(bare));

const entries = [];
for (const [category, list] of Object.entries(selection)) {
  for (const [emoji, zh, words] of list) {
    const found = byEmoji.get(bare(emoji));
    if (!found) throw Error(`${emoji} is not in OpenMoji`);
    const slug = found.annotation.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (entries.some(e => e.slug === slug)) throw Error(`Duplicate icon ${emoji}`);
    entries.push({ value: `openmoji-${slug}`, slug, emoji, hexcode: found.hexcode, title: `${zh} / ${found.annotation}`, src: `/portal-icons/openmoji/${slug}.svg`, category, ...(commonSet.has(bare(emoji)) ? { common: true } : {}), tags: `${zh} ${words} ${labels[category]}`, pack: 'OpenMoji' });
  }
}
const missingCommon = [...commonSet].filter(e => !entries.some(x => bare(x.emoji) === e));
if (missingCommon.length) throw Error(`Common icons missing from selection: ${missingCommon.join(' ')}`);

await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const entry of entries) {
  const svg = await fs.readFile(`${source}/color/svg/${entry.hexcode}.svg`, 'utf8');
  if (/<(script|foreignObject)\b|\bon\w+\s*=|(?:href|src)\s*=\s*["'](?!#)/i.test(svg)) throw Error(`${entry.hexcode}: unexpected SVG content`);
  await page.setContent(svg);
  const box = await page.evaluate(() => {
    const el = document.querySelector('svg');
    const b = el.getBBox();
    const strokes = [...el.querySelectorAll('[stroke-width]')].map(n => Number(n.getAttribute('stroke-width')) || 0);
    return { x: b.x, y: b.y, width: b.width, height: b.height, stroke: Math.max(2, ...strokes) };
  });
  const pad = box.stroke / 2;
  const side = (Math.max(box.width, box.height) + 2 * pad) / FILL;
  const cx = box.x + box.width / 2; const cy = box.y + box.height / 2;
  const viewBox = [cx - side / 2, cy - side / 2, side, side].map(n => Number(n.toFixed(2))).join(' ');
  const framed = svg.replace(/<svg\b[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="${viewBox}">`).replace(/\s*<g id="(?:hair|skin|skin-shadow)"\/>/g, '');
  await fs.writeFile(new URL(`${entry.slug}.svg`, out), framed);
  delete entry.hexcode;
}
await browser.close();
await fs.copyFile(`${source}/LICENSE.txt`, new URL('LICENSE.txt', out));
await fs.writeFile(new URL('src/utils/openmoji-icons.json', root), `${JSON.stringify(entries)}\n`);
console.log(`Wrote ${entries.length} OpenMoji icons (${entries.filter(e => e.common).length} common).`);
