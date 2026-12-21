// Local preview of README.md, light and dark, at GitHub's profile README width.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const port = Number(process.env.PORT) || 4173;
const WIDTH = 846;

async function page() {
  const readme = await readFile(new URL('README.md', root), 'utf8');
  const column = (mode) =>
    `<section class="${mode}"><h2>${mode}</h2><div class="readme">` +
    // Force one theme per column instead of following the system setting.
    readme.replace(/<picture><source [^>]*><img ([^>]*)><\/picture>/g, (_, attrs) => `<img ${attrs.replace(/-light\.svg/, `-${mode}.svg`)}>`) +
    `</div></section>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Profile preview</title><style>
body{margin:0;font:14px system-ui;display:flex;flex-wrap:wrap;justify-content:center;background:#888}
section{padding:24px;box-sizing:content-box}
.light{background:#fff;color:#1f2328}.dark{background:#0d1117;color:#e6edf3}
.readme{width:${WIDTH}px;line-height:1.5}
.readme img{max-width:100%;vertical-align:middle}
.readme p{margin:0 0 16px}
</style></head><body>${column('light')}${column('dark')}</body></html>`;
}

createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    const card = pathname.match(/^\/profile\/cards\/([a-z0-9-]+\.svg)$/);
    if (pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(await page());
    } else if (card) {
      const svg = await readFile(new URL(`profile/cards/${card[1]}`, root));
      res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' });
      res.end(svg);
    } else {
      res.writeHead(404).end('Not found');
    }
  } catch (error) {
    res.writeHead(500).end(error.message);
  }
}).listen(port, '127.0.0.1', () => console.log(`Preview: http://localhost:${port}`));
