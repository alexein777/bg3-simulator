// Renders the site's raster art into public/ from its sources, in headless
// Chromium: the link-preview picture (social.png, 1200×630), the Apple touch
// icon (180×180) and favicon.ico (32×32), both from public/favicon.svg.
// All of it is original art. The picture's two curves are the stored Thief
// Rogue and Champion Fighter runs (src/site/showcase.json), without numbers.
//
// Rerun it after changing favicon.svg, the picture below, or the palette:
//   node scripts/render-art.mjs <chrome-headless-shell> [LD_LIBRARY_PATH]
// (CLAUDE.md says where the headless shell and its libraries come from.)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [, , shell, libDir] = process.argv;
if (!shell) {
    throw new Error('usage: node scripts/render-art.mjs <chrome-headless-shell> [LD_LIBRARY_PATH]');
}
const root = fileURLToPath(new URL('..', import.meta.url));
const publicDir = join(root, 'public');
const favicon = readFileSync(join(publicDir, 'favicon.svg'), 'utf8');
const showcase = JSON.parse(readFileSync(join(root, 'src/site/showcase.json'), 'utf8'));

// The site's palette (src/styles.css).
const C = {
    bg: '#15120f',
    panel: '#211c18',
    line: '#3b322a',
    text: '#ece3d6',
    muted: '#a3968a',
    gold: '#d2ab62',
    goldStrong: '#e9c47a',
    teal: '#32afb5',
};

/** The chart: "your build" in gold, the build it's compared with in teal, dashed. */
function chartSvg() {
    const curve = (id) => showcase.examples.find((example) => example.id === id).chart;
    const yours = curve('thief-rogue-4');
    const other = curve('champion-fighter-4');
    const [w, h, left, right, top, bottom] = [500, 380, 24, 480, 24, 330];
    const acs = yours.map((point) => point.ac);
    const [minAc, maxAc] = [Math.min(...acs), Math.max(...acs)];
    const maxY = Math.max(...yours.map((p) => p.mean_damage), ...other.map((p) => p.mean_damage)) * 1.1;
    const x = (ac) => left + ((ac - minAc) / (maxAc - minAc)) * (right - left);
    const y = (value) => bottom - (value / maxY) * (bottom - top);
    const path = (points) => points.map((p, i) => `${i ? 'L' : 'M'}${x(p.ac).toFixed(1)} ${y(p.mean_damage).toFixed(1)}`).join(' ');
    const area = `${path(yours)} L${x(maxAc)} ${bottom} L${x(minAc)} ${bottom} Z`;
    const target = yours.find((p) => p.ac === showcase.examples[0].target_ac);
    const grid = [0.25, 0.5, 0.75, 1].map((f) => bottom - f * (bottom - top));
    return `
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stop-color="${C.gold}" stop-opacity="0.38" />
      <stop offset="100%" stop-color="${C.gold}" stop-opacity="0.02" />
    </linearGradient>
  </defs>
  ${grid.map((gy) => `<line x1="${left}" x2="${right}" y1="${gy}" y2="${gy}" stroke="${C.line}" />`).join('')}
  <line x1="${left}" x2="${right}" y1="${bottom}" y2="${bottom}" stroke="${C.line}" stroke-width="2" />
  <path d="${area}" fill="url(#fill)" />
  <path d="${path(other)}" fill="none" stroke="${C.teal}" stroke-width="4" stroke-dasharray="10 8" stroke-linecap="round" />
  <path d="${path(yours)}" fill="none" stroke="${C.goldStrong}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" />
  <line x1="${x(target.ac)}" x2="${x(target.ac)}" y1="${top}" y2="${bottom}" stroke="${C.gold}" stroke-width="2" stroke-dasharray="3 6" />
  <circle cx="${x(target.ac)}" cy="${y(target.mean_damage)}" r="10" fill="${C.goldStrong}" stroke="${C.panel}" stroke-width="4" />
  <text x="${right}" y="${bottom + 36}" text-anchor="end" fill="${C.muted}" font-size="20">Target's armour class</text>
</svg>`;
}

function socialPage() {
    return `<!doctype html>
<html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; }
  body {
    width: 1200px; height: 630px; overflow: hidden;
    font-family: Ubuntu, 'DejaVu Sans', sans-serif; color: ${C.text};
    background:
      radial-gradient(circle at 12% 0%, rgba(210, 171, 98, 0.18), transparent 45%),
      radial-gradient(circle at 90% 100%, rgba(50, 175, 181, 0.08), transparent 40%),
      ${C.bg};
    display: grid; grid-template-columns: 1fr 540px; align-items: center;
    padding: 0 64px 0 80px; gap: 24px;
  }
  .mark { width: 72px; height: 72px; margin-bottom: 36px; }
  h1 { font-size: 66px; line-height: 1.05; font-weight: 700; color: ${C.goldStrong}; letter-spacing: -0.01em; }
  p { margin-top: 28px; font-size: 30px; line-height: 1.3; color: ${C.text}; max-width: 520px; text-wrap: balance; }
  .chart { padding: 28px 20px 16px; background: ${C.panel}; border: 2px solid ${C.line}; border-radius: 24px; }
  .legend { display: flex; gap: 28px; margin: 0 0 10px 24px; font-size: 20px; color: ${C.muted}; }
  .legend i { display: inline-block; width: 30px; vertical-align: middle; margin-right: 10px; }
</style></head>
<body>
  <div>
    <div class="mark">${favicon}</div>
    <h1>How hard does<br>your build<br>really hit?</h1>
    <p>Damage per turn for Baldur's Gate&nbsp;3 builds, from thousands of simulated turns.</p>
  </div>
  <div class="chart">
    <div class="legend">
      <span><i style="border-top: 5px solid ${C.goldStrong}"></i>Your build</span>
      <span><i style="border-top: 4px dashed ${C.teal}"></i>Build A</span>
    </div>
    ${chartSvg()}
  </div>
</body></html>`;
}

function iconPage(size, background) {
    const inset = background ? Math.round(size * 0.14) : 0;
    return `<!doctype html><html><head><style>
  * { margin: 0; } html, body { width: ${size}px; height: ${size}px; background: ${background ?? 'transparent'}; }
  svg { display: block; width: ${size - 2 * inset}px; height: ${size - 2 * inset}px; margin: ${inset}px; }
</style></head><body>${favicon}</body></html>`;
}

/** One PNG image wrapped as a .ico, which browsers still ask for at /favicon.ico. */
function icoFromPng(png, size) {
    const header = Buffer.alloc(22);
    header.writeUInt16LE(0, 0); // reserved
    header.writeUInt16LE(1, 2); // type: icon
    header.writeUInt16LE(1, 4); // one image
    header.writeUInt8(size, 6);
    header.writeUInt8(size, 7);
    header.writeUInt16LE(1, 10); // colour planes
    header.writeUInt16LE(32, 12); // bits per pixel
    header.writeUInt32LE(png.length, 14);
    header.writeUInt32LE(22, 18); // the image starts after this header
    return Buffer.concat([header, png]);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const work = mkdtempSync(join(tmpdir(), 'render-art-'));
const PORT = 9335;
const chrome = spawn(
    shell,
    ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(work, 'profile')}`, 'about:blank'],
    { stdio: 'ignore', env: libDir ? { ...process.env, LD_LIBRARY_PATH: libDir } : process.env },
);
try {
    let pageWs;
    for (let i = 0; i < 50 && !pageWs; i++) {
        await sleep(200);
        try {
            const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
            pageWs = targets.find((target) => target.type === 'page')?.webSocketDebuggerUrl;
        } catch {
            // Not listening yet.
        }
    }
    if (!pageWs) {
        throw new Error('Chromium did not start');
    }
    const ws = new WebSocket(pageWs);
    await new Promise((resolve) => ws.addEventListener('open', resolve));
    let nextId = 1;
    const pending = new Map();
    ws.addEventListener('message', (event) => {
        const message = JSON.parse(event.data);
        const waiting = pending.get(message.id);
        if (waiting) {
            pending.delete(message.id);
            message.error ? waiting.reject(new Error(message.error.message)) : waiting.resolve(message.result);
        }
    });
    const send = (method, params = {}) =>
        new Promise((resolve, reject) => {
            const id = nextId++;
            pending.set(id, { resolve, reject });
            ws.send(JSON.stringify({ id, method, params }));
        });

    async function render(html, width, height, transparent = false) {
        const file = join(work, 'page.html');
        writeFileSync(file, html);
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await send('Emulation.setDefaultBackgroundColorOverride', transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {});
        await send('Page.navigate', { url: pathToFileURL(file).href });
        await sleep(600);
        const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
        return Buffer.from(shot.data, 'base64');
    }

    await send('Page.enable');
    writeFileSync(join(publicDir, 'social.png'), await render(socialPage(), 1200, 630));
    writeFileSync(join(publicDir, 'apple-touch-icon.png'), await render(iconPage(180, C.bg), 180, 180));
    writeFileSync(join(publicDir, 'favicon.ico'), icoFromPng(await render(iconPage(32, null), 32, 32, true), 32));
    ws.close();
    console.log('Wrote public/social.png, public/apple-touch-icon.png and public/favicon.ico');
} finally {
    chrome.kill();
    await sleep(300); // let it close its profile before removing it
    rmSync(work, { recursive: true, force: true });
}
