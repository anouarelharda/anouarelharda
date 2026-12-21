// One SVG card: squares, text, looping CSS animation and an embedded font subset.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';
import * as simpleIcons from 'simple-icons';

const require = createRequire(import.meta.url);
const fontFiles = {
  400: await readFile(require.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2')),
  700: await readFile(require.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2')),
};

export const CHAR = 0.6; // JetBrains Mono advance width, in em

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

export const fit = (s, max) => (s.length <= max ? s : s.slice(0, max - 1).trimEnd() + '…');

export function wrap(text, max, lines = 3) {
  const out = [''];
  for (const word of text.split(/\s+/)) {
    const last = out[out.length - 1];
    if (!last) out[out.length - 1] = word;
    else if (last.length + word.length + 1 <= max) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  if (out.length > lines) out.splice(lines - 1, out.length, out.slice(lines - 1).join(' '));
  return out.map((l) => fit(l, max));
}

// Small seeded random generator, so the same input always draws the same card.
export function random(seed) {
  let a = [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (v) => +v.toFixed(2);

export class Card {
  constructor(width, height, theme, { cycleSeconds: cycle, loop = true }) {
    Object.assign(this, { width, height, theme, cycle, loop });
    this.body = [];
    this.defs = [];
    this.keyframes = new Map();
    this.chars = { 400: new Set(), 700: new Set() };
    this.clearAt = cycle - 1.1;
  }

  add(markup) {
    this.body.push(markup);
  }

  pct(seconds) {
    return `${n(Math.min(100, Math.max(0, (seconds / this.cycle) * 100)))}%`;
  }

  // Registers keyframes given as [[seconds, css], ...] and returns the class that plays them.
  frames(stops) {
    const css = stops.map(([t, d]) => `${this.pct(t)}{${d}}`).join('');
    let name = this.keyframes.get(css);
    if (!name) {
      name = `k${this.keyframes.size}`;
      this.keyframes.set(css, name);
    }
    return `a ${name}`;
  }

  // Hidden -> shown at `at` -> held -> cleared together near the end of the loop.
  build(at, from, to, { len = 0.35, mid } = {}) {
    const t = Math.round(at * 20) / 20;
    return this.frames([
      [0, from],
      [t, from],
      ...(mid ? [[t + len * 0.65, mid]] : []),
      [t + len, to],
      // Looping cards clear and start over; otherwise they stay finished.
      ...(this.loop
        ? [
            [this.clearAt, to],
            [this.clearAt + 0.6, from],
            [this.cycle, from],
          ]
        : [[this.cycle, to]]),
    ]);
  }

  pop(at) {
    return this.build(at, 'opacity:0;transform:scale(0)', 'opacity:1;transform:scale(1)', { mid: 'opacity:1;transform:scale(1.18)' });
  }

  fade(at, len = 0.4) {
    return this.build(at, 'opacity:0', 'opacity:1', { len });
  }

  square(x, y, size, fill, { cls, radius, extra = '' } = {}) {
    const r = radius ?? Math.max(1.5, size * 0.22);
    this.add(`<rect x="${n(x)}" y="${n(y)}" width="${n(size)}" height="${n(size)}" rx="${n(r)}" fill="${fill}"${cls ? ` class="${cls}"` : ''}${extra}/>`);
  }

  text(x, y, value, { size = 22, weight = 400, fill, anchor, cls, extra = '' } = {}) {
    for (const c of String(value)) this.chars[weight].add(c);
    this.add(
      `<text x="${n(x)}" y="${n(y)}" font-size="${size}" font-weight="${weight}" fill="${fill ?? this.theme.text}"` +
        `${anchor ? ` text-anchor="${anchor}"` : ''}${cls ? ` class="${cls}"` : ''}${extra} xml:space="preserve">${esc(value)}</text>`,
    );
  }

  title(value, x = 40, y = 54) {
    this.square(x, y - 19, 20, this.theme.squares[3]);
    this.text(x + 34, y, value, { size: 26, weight: 700 });
  }

  sampleLabel() {
    const w = 11 * 16 * CHAR + 24;
    const x = this.width - w - 24;
    this.add(`<rect x="${n(x)}" y="22" width="${n(w)}" height="30" rx="6" fill="none" stroke="${this.theme.squares[3]}"/>`);
    this.text(x + 12, 43, 'Sample data', { size: 16, fill: this.theme.muted });
  }

  // A simple-icons logo, or a line icon when simple-icons has none.
  icon(slug, fallback, x, y, size, color, cls) {
    const logo = slug && simpleIcons[`si${slug[0].toUpperCase()}${slug.slice(1)}`];
    const inner = logo
      ? `<path d="${logo.path}" fill="${color}"/>`
      : `<g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${LINE_ICONS[fallback] ?? LINE_ICONS.square}</g>`;
    const g = `<g transform="translate(${n(x)} ${n(y)}) scale(${n(size / 24)})">${inner}</g>`;
    this.add(cls ? `<g class="${cls}">${g}</g>` : g);
  }

  async svg(label) {
    const faces = [];
    for (const weight of [400, 700]) {
      if (!this.chars[weight].size) continue;
      const font = await subsetFont(fontFiles[weight], [...this.chars[weight]].sort().join(''), { targetFormat: 'woff2' });
      faces.push(`@font-face{font-family:'JBM';font-weight:${weight};src:url(data:font/woff2;base64,${font.toString('base64')}) format('woff2')}`);
    }
    const animations = [...this.keyframes].map(([css, name]) => `@keyframes ${name}{${css}}.${name}{animation-name:${name}}`);
    const style = [
      ...faces,
      `text{font-family:'JBM',ui-monospace,monospace}`,
      `.a{transform-box:fill-box;transform-origin:center;animation-duration:${this.cycle}s;animation-timing-function:ease-out;animation-iteration-count:${this.loop ? 'infinite' : 1}}`,
      ...animations,
      `@media (prefers-reduced-motion:reduce){.a{animation:none!important}}`,
    ].join('\n');
    const { width: w, height: h, theme } = this;
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">`,
      `<style>\n${style}\n</style>`,
      this.defs.length ? `<defs>${this.defs.join('')}</defs>` : '',
      `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="${theme.card}" stroke="${theme.border}" stroke-width="2"/>`,
      ...this.body,
      `</svg>\n`,
    ].join('\n');
  }
}

// 24x24 line icons for what simple-icons does not ship.
const LINE_ICONS = {
  square: '<rect x="4" y="4" width="16" height="16" rx="3"/>',
  tasks: '<rect x="3" y="4" width="11" height="4" rx="1"/><rect x="7" y="10" width="14" height="4" rx="1"/><rect x="3" y="16" width="8" height="4" rx="1"/>',
  wave: '<path d="M2 17c3 0 4-3 6-7s3-6 4-6 2 4 4 9 3 7 6 7"/><path d="M3 21h18"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5 12 13l8.5-6.5"/>',
  linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10.5V17M8 7v.1M12 17v-6.5M12 13c0-3.5 5-3.5 5 0v4"/>',
};
