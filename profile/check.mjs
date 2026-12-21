// Checks every card: parses as SVG, self-contained, no script, and README points at real files.
import { readdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const root = new URL('../', import.meta.url);
const dir = new URL('profile/cards/', root);
const files = (await readdir(dir)).filter((f) => f.endsWith('.svg'));
const problems = [];
let bytes = 0;

for (const file of files) {
  const source = await readFile(new URL(file, dir));
  const svg = source.toString();
  bytes += source.length;
  try {
    await sharp(source).png().toBuffer(); // librsvg uses a strict XML parser
  } catch (error) {
    problems.push(`${file}: not a valid SVG (${error.message})`);
  }
  if (/<script|<foreignObject|\son[a-z]+=|:hover/i.test(svg)) problems.push(`${file}: script, handler or hover`);
  if (/(href|src)=["'](?!#)|url\((?!#|data:)/i.test(svg)) problems.push(`${file}: points at an outside file`);
  if (/NaN|undefined|Infinity/.test(svg.replace(/base64,[^)]+/g, ''))) problems.push(`${file}: broken number`);
}

const readme = await readFile(new URL('README.md', root), 'utf8');
for (const [, path] of readme.matchAll(/(?:src|srcset)="\.\/([^"]+)"/g)) {
  await readFile(new URL(path, root)).catch(() => problems.push(`README.md: missing ${path}`));
}

if (!files.length) problems.push('no cards found');
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`${files.length} SVG cards are valid (${Math.round(bytes / 1024)} KB in total).`);
