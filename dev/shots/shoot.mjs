// Take screenshots of the preview pages with headless Edge, several at once, and join them into
// one contact sheet. It runs its own little web server and closes everything it started.
//
//   node dev/shots/shoot.mjs out.png "minigame.html?one=1&t=5.5" "minigame.html?fin=9"
//
// Options: --size=500x700 (Edge won't go narrower than 500), --crop=top,height (a strip of each),
// --cols=3, --keep (also save each picture next to out.png, numbered).
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdtemp, rm, writeFile, copyFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const AT_ONCE = 4;                    // browsers running side by side
const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
const args = process.argv.slice(2), opt = {};
const [out, ...pages] = args.filter(a => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) opt[m[1]] = m[2] ?? true; return !m; });
if (!pages.length) { console.error('usage: node dev/shots/shoot.mjs out.png "page.html?..." [more pages]'); process.exit(1); }
const [W, H] = (opt.size || '500x700').split('x').map(Number);
const [top, height] = (opt.crop || `0,${H}`).split(',').map(Number);
const cols = Math.min(+opt.cols || 3, pages.length);

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/json' };
const work = await mkdtemp(join(tmpdir(), 'rocket-shots-'));
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const base = path.startsWith('/work/') ? work : ROOT, file = resolve(base, '.' + (base === work ? path.slice(5) : path));
  try {
    if (!file.startsWith(base + sep)) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const site = `http://127.0.0.1:${server.address().port}`;

let nth = 0;
const shoot = (url, file, w, h) => new Promise((ok, fail) => {
  const p = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--no-first-run',
    '--virtual-time-budget=20000', `--user-data-dir=${join(work, 'profile' + nth++)}`, `--screenshot=${file}`, `--window-size=${w},${h}`, url], { stdio: 'ignore' });
  const timer = setTimeout(() => p.kill(), 60000);
  p.on('error', fail);
  p.on('exit', async () => { clearTimeout(timer); (await stat(file).catch(() => null)) ? ok() : fail(new Error('no picture for ' + url)); });
});

try {
  const todo = pages.map((page, i) => [page, i]);
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let job; (job = todo.shift());) await shoot(`${site}/dev/shots/${job[0]}`, join(work, job[1] + '.png'), W, H);
  }));
  const cells = pages.map((page, i) => `<figure><div style="width:${W}px;height:${height}px;background:url(${i}.png) 0 -${top}px"></div>${page.replace(/&/g, '&amp;')}</figure>`);
  await writeFile(join(work, 'sheet.html'), `<style>body{margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},${W}px);gap:4px}figure{margin:0;color:#ccd;font:12px/18px system-ui}</style>${cells.join('')}`);
  await shoot(`${site}/work/sheet.html`, resolve(out), cols * (W + 4) - 4, Math.ceil(pages.length / cols) * (height + 22));
  if (opt.keep) await Promise.all(pages.map((_, i) => copyFile(join(work, i + '.png'), resolve(out).replace(/\.png$/, `-${i}.png`))));
  console.log('saved', resolve(out));
} finally {
  server.close(); server.closeAllConnections();
  await rm(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
}
