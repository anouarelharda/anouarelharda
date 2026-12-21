// Draws every card in light and dark into profile/cards/ and writes README.md.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as cards from './lib/cards.mjs';
import { esc } from './lib/card.mjs';
import { sampleData } from './lib/sample.mjs';

const root = new URL('../', import.meta.url);
const config = JSON.parse(await readFile(new URL('profile/config.json', root), 'utf8'));
config.cycleSeconds = Math.min(14, Math.max(10, config.cycleSeconds));

let data;
try {
  data = JSON.parse(await readFile(new URL('profile/data/github.json', root), 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  data = { ...sampleData(), sample: true };
}

// The photo as 40x40 levels (0 darkest .. 6 lightest), null where it is plain background.
async function readPortrait({ path, crop, backgroundTolerance }) {
  const file = fileURLToPath(new URL(path, root));
  let image = sharp(file).rotate().flatten({ background: '#ffffff' });
  if (crop) {
    // crop: left, top and size of a square, as fractions of the photo's width and height.
    const { width, height, orientation } = await sharp(file).metadata();
    const [w, h] = orientation >= 5 ? [height, width] : [width, height];
    const size = Math.round(crop.size * w);
    image = image.extract({ left: Math.round(crop.x * w), top: Math.round(crop.y * h), width: Math.min(size, w), height: Math.min(size, h) });
  }
  const { data: px } = await image
    .resize(40, 40, { fit: 'cover', position: sharp.strategy.attention })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgb = (i) => [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];

  // Background colour = median of the top edge and the upper half of the sides.
  const edge = [];
  for (let i = 0; i < 40; i++) edge.push(i);
  for (let y = 1; y < 20; y++) edge.push(y * 40, y * 40 + 39);
  const background = [0, 1, 2].map((c) => edge.map((i) => rgb(i)[c]).sort((a, b) => a - b)[edge.length >> 1]);
  const similar = (i) => Math.hypot(...rgb(i).map((v, c) => v - background[c])) < backgroundTolerance;

  // Flood fill from the edges, so background-coloured details inside the subject stay.
  const empty = new Set();
  const queue = [...Array(1600).keys()].filter((i) => i < 40 || i >= 1560 || i % 40 === 0 || i % 40 === 39);
  while (queue.length) {
    const i = queue.pop();
    if (empty.has(i) || !similar(i)) continue;
    empty.add(i);
    if (i % 40 > 0) queue.push(i - 1);
    if (i % 40 < 39) queue.push(i + 1);
    if (i >= 40) queue.push(i - 40);
    if (i < 1560) queue.push(i + 40);
  }

  const light = [...Array(1600).keys()].map((i) => rgb(i).reduce((s, v, c) => s + v * [0.2126, 0.7152, 0.0722][c], 0));
  const sorted = light.filter((_, i) => !empty.has(i)).sort((a, b) => a - b);
  const low = sorted[Math.floor(sorted.length * 0.02)] ?? 0;
  const high = sorted[Math.floor(sorted.length * 0.98)] ?? 255;
  return light.map((v, i) => (empty.has(i) ? null : Math.max(0, Math.min(6, Math.floor(((v - low) / (high - low || 1)) * 7)))));
}

const portrait = await readPortrait(config.photo);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const list = [
  { file: 'header', draw: cards.header, alt: `${config.name}. ${config.role}. ${config.location}.` },
  { file: 'about', draw: cards.about, alt: `About: ${config.about.map((a) => `${a.message} (${a.date})`).join('; ')}` },
  { file: 'stack', draw: cards.stack, alt: `Stack: ${config.stack.map((s) => s.name).join(', ')}` },
  { file: 'stats', draw: cards.stats },
  { file: 'languages', draw: cards.languages },
  { file: 'streak', draw: cards.streak },
  { file: 'projects', draw: cards.projectsHeading, alt: 'Projects' },
  ...config.projects.map((p) => ({
    file: `project-${slug(p.name)}`,
    draw: (ctx) => cards.project(ctx, p),
    alt: `${p.name}: ${p.description} ${p.language}. Tags: ${p.tags.join(', ')}.`,
    url: p.url,
    width: '49%',
  })),
  ...config.links.map((l) => ({ file: `link-${slug(l.name)}`, draw: (ctx) => cards.link(ctx, l), alt: l.name, url: l.url, width: '23%' })),
  { file: 'footer', draw: cards.footer, alt: `${config.footer.command}: ${config.footer.result}` },
];

// Alt texts for the data cards carry the same numbers as the pictures.
const sampleNote = data.sample ? ' (sample data)' : '';
const s = data.stats;
const { longest, current } = cards.streaks(data.days);
const alts = {
  stats: `GitHub stats${sampleNote}: ${s.commits} commits, ${s.pullRequests} pull requests, ${s.issues} issues, ${s.stars} stars, ${s.repos} repos, ${s.followers} followers`,
  languages: `Languages${sampleNote}: ${cards.languageShares(data.languages).map((l) => `${l.name} ${l.percent}%`).join(', ') || 'no code yet'}`,
  streak: `Contributions${sampleNote}: ${data.total} in the last year, current streak ${current.length} days, longest streak ${longest.length} days`,
};

const out = new URL('profile/cards/', root);
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

for (const item of list) {
  item.alt ??= alts[item.file];
  for (const mode of ['light', 'dark']) {
    const card = item.draw({ config, theme: config.colors[mode], mode, data, portrait });
    await writeFile(new URL(`${item.file}-${mode}.svg`, out), await card.svg(item.alt));
  }
}

const picture = (item, width) => {
  const path = (mode) => `./profile/cards/${item.file}-${mode}.svg`;
  const tag =
    `<picture><source media="(prefers-color-scheme: dark)" srcset="${path('dark')}">` +
    `<img alt="${esc(item.alt)}" src="${path('light')}" width="${width}"></picture>`;
  return item.url ? `<a href="${esc(item.url)}">${tag}</a>` : tag;
};
const row = (...files) => {
  const items = files.map((f) => list.find((i) => i.file === f));
  return `<p align="center">\n${items.map((i) => picture(i, i.width ?? (files.length > 1 ? '49%' : '100%'))).join('\n')}\n</p>`;
};
const pairs = (items) => Array.from({ length: Math.ceil(items.length / 2) }, (_, i) => items.slice(i * 2, i * 2 + 2));
const files = (prefix) => list.filter((i) => i.file.startsWith(prefix)).map((i) => i.file);

const readme = [
  '<!-- Generated by profile/render.mjs. Edit profile/config.json instead. -->',
  row('header'),
  row('about'),
  row('stack'),
  row('stats', 'languages'),
  row('streak'),
  row('projects'),
  ...pairs(files('project-')).map((p) => row(...p)),
  row(...files('link-')),
  row('footer'),
].join('\n\n');
await writeFile(new URL('README.md', root), readme + '\n');

console.log(`Rendered ${list.length * 2} cards and README.md${data.sample ? ' with SAMPLE data' : ''}.`);
