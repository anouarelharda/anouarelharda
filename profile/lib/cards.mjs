// The design of every card. Each function draws onto a Card and returns it.
import { createHash } from 'node:crypto';
import { Card, CHAR, fit, wrap, random } from './card.mjs';
import { PIXEL_FONT } from './pixelfont.mjs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (iso) => `${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const number = (v) => (v >= 10000 ? `${(v / 1000).toFixed(1)}k` : v.toLocaleString('en-US'));

export function header({ config, theme, mode, portrait }) {
  const card = new Card(1280, 420, theme, config.cycleSeconds);

  // Portrait: 40x40. Level 0 is the darkest pixel of the photo, 6 the lightest.
  portrait.forEach((level, i) => {
    const x = i % 40;
    const y = Math.floor(i / 40);
    const px = 36 + x * 8.7;
    const py = 36 + y * 8.7;
    if (level === null) card.square(px, py, 7.4, theme.squares[0], { radius: 1.8, extra: ' opacity="0.55"' });
    else card.square(px, py, 7.4, theme.portrait[level], { radius: 1.8, cls: card.pop(0.1 + (x + y) * 0.022) });
  });

  // Name in a 5x7 pixel font on a grid that starts as a random contribution graph.
  const letters = [...config.name.toUpperCase()].map((c) => PIXEL_FONT[c] ?? PIXEL_FONT[' ']);
  const cols = letters.length * 6 - 1 + 4;
  const rows = 11;
  const left = 432;
  const pitch = Math.min(20, (1244 - left) / cols);
  const size = pitch - 3.5;
  const top = 46;
  const rnd = random(config.name);
  const lit = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const inside = c - 2;
      const letter = letters[Math.floor(inside / 6)];
      const on = inside >= 0 && r >= 2 && r < 9 && inside % 6 < 5 && letter?.[r - 2][inside % 6] === '1';
      const x = left + c * pitch;
      const y = top + r * pitch;
      const noise = theme.squares[Math.floor(rnd() ** 1.6 * 5)];
      const at = 1.1 + c * 0.045;
      if (on) {
        lit.push([x, y]);
        const fill = theme.squares[mode === 'light' ? 3 : 4];
        card.square(x, y, size, fill, {
          cls: card.build(at, `fill:${noise};transform:scale(1)`, `fill:${fill};transform:scale(1)`, { mid: `fill:${fill};transform:scale(1.25)` }),
        });
      } else {
        card.square(x, y, size, theme.squares[0]);
        card.square(x, y, size, noise, { extra: ' opacity="0"', cls: card.build(at, 'opacity:1', 'opacity:0', { len: 0.5 }) });
      }
    }
  }

  // A soft light that sweeps across the name's squares.
  const clip = lit.map(([x, y]) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" rx="3"/>`).join('');
  card.defs.push(
    `<clipPath id="name">${clip}</clipPath>`,
    `<linearGradient id="shine"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
  );
  const travel = cols * pitch + 160;
  const sweep = (start) => [
    [start, 'opacity:0;transform:translateX(0)'],
    [start + 0.02, 'opacity:1;transform:translateX(0)'],
    [start + 1.4, `opacity:1;transform:translateX(${travel}px)`],
    [start + 1.42, `opacity:0;transform:translateX(${travel}px)`],
  ];
  const cls = card.frames([[0, 'opacity:0;transform:translateX(0)'], ...sweep(3.2), ...sweep(6.8), [card.cycle, 'opacity:0;transform:translateX(0)']]);
  card.add(`<g clip-path="url(#name)"><rect x="${left - 160}" y="${top}" width="140" height="${rows * pitch}" fill="url(#shine)" opacity="0" class="${cls}" style="transform-box:view-box"/></g>`);

  const under = top + rows * pitch + 46;
  wrap(config.role, Math.floor((1244 - left) / (24 * CHAR)), 2).forEach((line, i) => card.text(left, under + i * 34, line, { size: 24, weight: 700 }));
  card.square(left, under + 66, 15, theme.squares[3]);
  card.text(left + 26, under + 80, config.location, { size: 21, fill: theme.muted });
  return card;
}

export function about({ config, theme }) {
  const step = 66;
  const card = new Card(1280, 118 + config.about.length * step, theme, config.cycleSeconds);
  card.title('git log --graph');
  const lineX = 52;
  config.about.forEach((entry, i) => {
    const y = 108 + i * step;
    const at = 0.4 + i * 0.6;
    const hash = createHash('sha1').update(entry.message).digest('hex').slice(0, 7);
    // Branch line: a column of small squares running down to the next commit.
    if (i < config.about.length - 1) {
      for (let k = 0; k < 4; k++) card.square(lineX - 4, y + 16 + k * 11, 8, theme.squares[2], { cls: card.pop(at + 0.2 + k * 0.09) });
    }
    card.square(lineX - 11, y - 11, 22, theme.squares[i === 0 ? 3 : 4], { cls: card.pop(at) });
    const cls = card.fade(at + 0.1);
    card.text(90, y + 8, hash, { fill: theme.squares[3], weight: 700, cls });
    let x = 90 + 9 * 22 * CHAR;
    if (i === 0) {
      card.text(x, y + 8, '(HEAD -> main)', { weight: 700, cls });
      x += 15 * 22 * CHAR;
    }
    const room = Math.floor((1240 - x - (entry.date.length + 2) * 20 * CHAR) / (22 * CHAR));
    card.text(x, y + 8, fit(entry.message, room), { cls });
    card.text(1240, y + 8, entry.date, { size: 20, fill: theme.muted, anchor: 'end', cls });
  });
  return card;
}

export function stack({ config, theme }) {
  const tile = 140;
  const gap = 14;
  const rows = Math.ceil(config.stack.length / 8);
  const card = new Card(1280, 92 + rows * (tile + gap) + 18, theme, config.cycleSeconds);
  card.title('stack');
  config.stack.forEach((item, i) => {
    const x = 31 + (i % 8) * (tile + gap);
    const y = 82 + Math.floor(i / 8) * (tile + gap);
    const cls = card.build(0.2 + i * 0.13, 'opacity:0;transform:scaleX(0)', 'opacity:1;transform:scaleX(1)', { mid: 'opacity:1;transform:scaleX(1.08)' });
    card.add(`<g class="${cls}">`);
    card.square(x, y, tile, theme.squares[0], { radius: 18 });
    card.icon(item.icon, item.fallback, x + tile / 2 - 28, y + 28, 56, theme.text);
    const size = Math.min(19, Math.floor((tile - 8) / (item.name.length * CHAR)));
    card.text(x + tile / 2, y + 118, item.name, { size, anchor: 'middle' });
    card.add('</g>');
  });
  return card;
}

export function stats({ config, theme, data }) {
  const card = new Card(630, 440, theme, config.cycleSeconds);
  card.title('stats', 32);
  if (data.sample) card.sampleLabel();
  const s = data.stats;
  const towers = [['commits', s.commits], ['PRs', s.pullRequests], ['issues', s.issues], ['stars', s.stars], ['repos', s.repos]];
  towers.forEach(([label, value], i) => {
    const x = 47 + i * 114;
    // Log scale: each block doubles, so small numbers still show.
    const blocks = value > 0 ? Math.min(10, Math.max(1, Math.round(Math.log2(value + 1)))) : 0;
    const base = 368;
    card.add(`<rect x="${x}" y="${base}" width="80" height="8" rx="4" fill="${theme.squares[0]}"/>`);
    for (let b = 0; b < blocks; b++) {
      const shade = theme.squares[Math.min(4, 1 + Math.floor(b / 2.5))];
      const cls = card.build(0.3 + i * 0.3 + b * 0.14, 'opacity:0;transform:translateY(-90px)', 'opacity:1;transform:translateY(0)', { mid: 'opacity:1;transform:translateY(3px)' });
      card.add(`<rect x="${x}" y="${base - (b + 1) * 25}" width="80" height="22" rx="5" fill="${shade}" class="${cls}"/>`);
    }
    card.text(x + 40, base - blocks * 25 - 14, number(value), { size: 30, weight: 700, anchor: 'middle', cls: card.fade(0.3 + i * 0.3 + blocks * 0.14 + 0.2) });
    card.text(x + 40, 402, label, { size: 20, fill: theme.muted, anchor: 'middle' });
  });
  card.text(315, 428, `all time · ${number(s.followers)} follower${s.followers === 1 ? '' : 's'} · log scale`, { size: 16, fill: theme.muted, anchor: 'middle' });
  return card;
}

// Top four languages plus "Other", as whole percentages that add up to 100.
export function languageShares(languages) {
  const total = languages.reduce((sum, l) => sum + l.size, 0);
  if (!total) return [];
  const top = languages.slice(0, 4).map((l) => ({ ...l }));
  const rest = languages.slice(4).reduce((sum, l) => sum + l.size, 0);
  if (rest) top.push({ name: 'Other', size: rest });
  const parts = top.map((l) => ({ name: l.name, exact: (l.size / total) * 100 }));
  parts.forEach((p) => (p.percent = Math.floor(p.exact)));
  let left = 100 - parts.reduce((sum, p) => sum + p.percent, 0);
  [...parts].sort((a, b) => (b.exact % 1) - (a.exact % 1)).forEach((p) => left-- > 0 && p.percent++);
  return parts;
}

export function languages({ config, theme, mode, data }) {
  const card = new Card(630, 440, theme, config.cycleSeconds);
  card.title('languages', 32);
  if (data.sample) card.sampleLabel();
  const shares = languageShares(data.languages);
  const colors = mode === 'light' ? ['#9A0B10', '#E1141A', '#F08A80', '#F7C6BF', '#C9AAA4'] : ['#FF5A5E', '#E1141A', '#9A1218', '#5A0D12', '#5C4446'];
  const owner = shares.flatMap((s, i) => Array(s.percent).fill(i));
  for (let i = 0; i < 100; i++) {
    const x = 32 + (i % 10) * 33;
    const y = 86 + Math.floor(i / 10) * 33;
    card.square(x, y, 29, theme.squares[0]);
    if (i in owner) card.square(x, y, 29, colors[owner[i]], { cls: card.pop(0.3 + i * 0.03) });
  }
  if (!shares.length) card.text(396, 120, 'no code yet', { size: 20, fill: theme.muted });
  shares.forEach((s, i) => {
    const y = 108 + i * 62;
    const cls = card.fade(0.5 + i * 0.5);
    card.square(392, y - 16, 20, colors[i], { cls });
    card.text(424, y, fit(s.name, 14), { size: 22, weight: 700, cls });
    card.text(424, y + 27, s.percent ? `${s.percent}%` : '<1%', { size: 19, fill: theme.muted, cls });
  });
  return card;
}

export function streaks(days) {
  let longest = { length: 0, start: 0, end: 0 };
  let run = 0;
  days.forEach((d, i) => {
    run = d.count > 0 ? run + 1 : 0;
    if (run > longest.length) longest = { length: run, start: i - run + 1, end: i };
  });
  // Today may still be empty without breaking the current streak.
  let end = days.length - 1;
  if (end >= 0 && days[end].count === 0) end--;
  let start = end;
  while (start >= 0 && days[start].count > 0) start--;
  return { longest, current: { length: end - start, start: start + 1, end } };
}

export function streak({ config, theme, mode, data }) {
  const card = new Card(1280, 290, theme, config.cycleSeconds);
  card.title('streak');
  if (data.sample) card.text(204, 52, 'Sample data', { size: 16, fill: theme.muted });
  const { longest, current } = streaks(data.days);
  const offset = data.days.length ? new Date(`${data.days[0].date}T00:00:00Z`).getUTCDay() : 0;
  const pitch = 17;
  const top = 108;
  const hot = mode === 'light' ? '#1E0B0C' : '#FBF3EC';
  const step = Math.min(0.16, 3 / Math.max(1, longest.length));
  let month = '';
  let labelAt = -99;
  data.days.forEach((d, i) => {
    const slot = i + offset;
    const week = Math.floor(slot / 7);
    const x = 40 + week * pitch;
    const y = top + (slot % 7) * pitch;
    if (slot % 7 === 0 || i === 0) {
      const m = d.date.slice(5, 7);
      if (m !== month && week - labelAt > 2 && week < 51) {
        card.text(x, top - 12, MONTHS[+m - 1], { size: 15, fill: theme.muted });
        labelAt = week;
      }
      month = m;
    }
    const fill = theme.squares[d.level];
    card.square(x, y, 14, fill, { radius: 3, cls: card.pop(0.1 + week * 0.035 + (slot % 7) * 0.02) });
    if (longest.length && i >= longest.start && i <= longest.end) {
      const cls = card.build(2.4 + (i - longest.start) * step, 'opacity:0;transform:scale(0)', 'opacity:1;transform:scale(1)', { mid: 'opacity:1;transform:scale(1.6)' });
      card.square(x + 1, y + 1, 12, theme.squares[4], { radius: 3, cls, extra: ` stroke="${hot}" stroke-width="2"` });
    }
  });

  const range = (s) => (s.length ? `${shortDate(data.days[s.start].date)} - ${shortDate(data.days[s.end].date)}` : 'no active streak');
  const unit = (v) => (v === 1 ? 'day' : 'days');
  const rows = [
    [number(data.total), 'contributions', data.days.length ? `since ${shortDate(data.days[0].date)}` : ''],
    [`${current.length} ${unit(current.length)}`, 'current', range(current)],
    [`${longest.length} ${unit(longest.length)}`, 'longest', range(longest)],
  ];
  rows.forEach(([value, label, dates], i) => {
    const y = 66 + i * 74;
    const cls = card.fade(0.8 + i * 0.6);
    card.text(964, y, value, { size: 30, weight: 700, cls });
    card.text(964 + (value.length * 30 + 14) * CHAR, y, label, { size: 17, fill: theme.muted, cls });
    card.text(964, y + 25, dates, { size: 16, fill: theme.muted, cls });
  });
  card.text(40, 262, 'last 12 months · outlined squares: longest streak', { size: 16, fill: theme.muted });
  return card;
}

export function projectsHeading({ config, theme }) {
  const card = new Card(1280, 90, theme, config.cycleSeconds);
  card.title('projects', 40, 55);
  for (let i = 0; i < 24; i++) card.square(1216 - (23 - i) * 24, 35, 18, theme.squares[Math.min(4, Math.floor(i / 5))], { cls: card.pop(0.2 + i * 0.06) });
  return card;
}

export function project({ config, theme }, item) {
  const card = new Card(630, 250, theme, config.cycleSeconds);
  for (let i = 0; i < 9; i++) {
    card.square(542 + (i % 3) * 20, 26 + Math.floor(i / 3) * 20, 16, theme.squares[1 + ((i * 2 + item.name.length) % 4)], { cls: card.pop(0.2 + ((i % 3) + Math.floor(i / 3)) * 0.14) });
  }
  card.text(32, 56, fit(item.name, 29), { size: 28, weight: 700, cls: card.fade(0.2) });
  wrap(item.description, 47, 3).forEach((line, i) => card.text(32, 104 + i * 29, line, { size: 20, fill: theme.muted, cls: card.fade(0.6 + i * 0.25) }));

  card.square(32, 198, 18, item.languageColor ?? theme.squares[3], { cls: card.pop(1.3) });
  card.text(60, 214, item.language, { size: 19, cls: card.fade(1.35) });
  let x = 60 + item.language.length * 19 * CHAR + 24;
  item.tags.forEach((tag, i) => {
    const w = tag.length * 17 * CHAR + 20;
    if (x + w > 606) return;
    const cls = card.pop(1.6 + i * 0.2);
    card.add(`<rect x="${x}" y="192" width="${w}" height="30" rx="7" fill="${theme.squares[0]}" class="${cls}"/>`);
    card.text(x + 10, 213, tag, { size: 17, cls });
    x += w + 10;
  });
  return card;
}

export function link({ config, theme }, item) {
  const card = new Card(300, 88, theme, config.cycleSeconds);
  const textWidth = item.name.length * 24 * CHAR;
  const x = (300 - (34 + 16 + textWidth)) / 2;
  card.icon(item.icon, item.fallback, x, 27, 34, theme.squares[3], card.pop(0.3));
  card.text(x + 50, 53, item.name, { size: 24, weight: 700, cls: card.fade(0.45) });
  for (let i = 0; i < 12; i++) card.square(63 + i * 15, 70, 9, theme.squares[1 + Math.floor(i / 3)], { cls: card.pop(0.6 + i * 0.07) });
  return card;
}

export function footer({ config, theme }) {
  const card = new Card(1280, 180, theme, config.cycleSeconds);
  const { command, result } = config.footer;
  card.text(40, 58, '$', { size: 26, weight: 700, fill: theme.squares[3] });
  [...command].forEach((c, i) => c !== ' ' && card.text(72 + i * 26 * CHAR, 58, c, { size: 26, cls: card.fade(0.3 + i * 0.05, 0.05) }));
  const done = 0.3 + command.length * 0.05 + 0.2;
  for (let i = 0; i < 50; i++) {
    const x = 40 + i * 24;
    card.square(x, 84, 19, theme.squares[0]);
    card.square(x, 84, 19, theme.squares[i < 40 ? 3 : 4], { cls: card.pop(done + i * 0.04) });
  }
  card.text(40, 148, result, { size: 24, fill: theme.muted, cls: card.fade(done + 50 * 0.04 + 0.2) });
  return card;
}
