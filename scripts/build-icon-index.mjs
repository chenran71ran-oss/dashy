// Builds the small value→path index that cards load at start-up.
// The full catalog (titles, tags, categories) stays in the icon picker's lazy chunk.
import fs from 'node:fs';

const entries = JSON.parse(fs.readFileSync(new URL('../src/utils/openmoji-icons.json', import.meta.url), 'utf8'));
const names = []; const emoji = {};
for (const { value, slug, src, emoji: glyph } of entries) {
  if (value !== `openmoji-${slug}` || src !== `/portal-icons/openmoji/${slug}.svg`) throw new Error(`Unexpected built-in icon: ${value}`);
  names.push(slug);
  emoji[glyph.replace(/️/g, '')] = slug; // Emoji typed directly use the same artwork
}
fs.writeFileSync(new URL('../src/utils/builtin-icon-index.json', import.meta.url), `${JSON.stringify({ openmoji: names.join('|'), emoji })}\n`);
console.log(`openmoji: ${names.length}`);
