// capture.mjs — drives RIDGE RUNNER in headless Chromium and takes the 4
// screenshots (cover, build, test, sandbox) plus a verification drive.
// Usage: node capture.mjs [--drive <track>] [--shot <name>] [--out <dir>]
// Serves the repo over a local static server, talks CDP over Node's built-in
// WebSocket, screenshots as JPEG at 1280x800. No Playwright dependency.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = here;
const SHELL = process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
const HTTP_PORT = 8123;
const CDP_PORT = 9222;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

function serve() {
  return new Promise((resolve) => {
    const srv = createServer((req, res) => {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
      const file = join(ROOT, p === '' ? 'game/index.html' : p);
      if (!file.startsWith(ROOT) || !existsSync(file) || !readFileSync(file, { flag: 'r' })) {
        res.writeHead(404); res.end('not found'); return;
      }
      const data = readFileSync(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
    srv.listen(HTTP_PORT, '127.0.0.1', () => resolve(srv));
  });
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function waitFor(url, timeoutMs = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
    } catch (e) {}
    await sleep(300);
  }
  throw new Error('timeout waiting for ' + url);
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    };
  }
  async open() {
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('page exception: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
    return r.result ? r.result.value : undefined;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const get = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const outDir = get('--out', join(ROOT, 'screenshots'));
  mkdirSync(outDir, { recursive: true });

  const srv = await serve();
  const chrome = spawn(SHELL, [
    '--headless', '--remote-debugging-port=' + CDP_PORT,
    '--window-size=1280,800', '--no-sandbox', '--disable-gpu',
    '--hide-scrollbars', '--force-device-scale-factor=1', 'about:blank'
  ], { stdio: 'ignore' });

  const errors = [];
  try {
    const targets = await waitFor(`http://127.0.0.1:${CDP_PORT}/json`);
    const page = targets.find((t) => t.type === 'page');
    if (!page) throw new Error('no page target');
    const cdp = new CDP(page.webSocketDebuggerUrl);
    await cdp.open();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    const base = `http://127.0.0.1:${HTTP_PORT}/game/index.html`;

    async function shot(name, file) {
      await cdp.send('Page.navigate', { url: base });
      // Wait for the game to boot.
      for (let i = 0; i < 50; i++) {
        const ok = await cdp.eval(`typeof window.__ridge !== 'undefined' && window.__ridge.ready`).catch(() => false);
        if (ok) break;
        await sleep(200);
      }
      await cdp.eval(`window.__ridge.stage(${JSON.stringify(name)})`);
      await sleep(700);
      // Drain console errors.
      cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown').forEach((e) => errors.push(name + ': ' + JSON.stringify(e.params).slice(0, 300)));
      cdp.events.filter((e) => e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error').forEach((e) => errors.push(name + ' console: ' + JSON.stringify(e.params.args).slice(0, 300)));
      let quality = 82;
      for (let attempt = 0; attempt < 3; attempt++) {
        const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality, clip: { x: 0, y: 0, width: 1280, height: 800, scale: 1 } });
        const buf = Buffer.from(shot.data, 'base64');
        writeFileSync(file, buf);
        console.log(name + ' -> ' + file + ' (' + buf.length + ' bytes, q' + quality + ')');
        if (buf.length <= 262144) break;
        quality -= 14;
      }
    }

    if (args.includes('--drive')) {
      const track = parseInt(get('--drive', '0'), 10);
      await cdp.send('Page.navigate', { url: base });
      for (let i = 0; i < 50; i++) {
        const ok = await cdp.eval(`typeof window.__ridge !== 'undefined' && window.__ridge.ready`).catch(() => false);
        if (ok) break;
        await sleep(200);
      }
      await cdp.eval(`window.__ridge.drive(${track})`);
      let state = null;
      for (let i = 0; i < 120; i++) {
        await sleep(1000);
        state = await cdp.eval(`window.__ridge.state()`);
        if (state && state.result) break;
        if (i % 10 === 0) console.log('driving... ' + JSON.stringify(state));
      }
      console.log('DRIVE RESULT: ' + JSON.stringify(state));
      cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown').forEach((e) => errors.push('drive: ' + JSON.stringify(e.params).slice(0, 300)));
    } else {
      const only = get('--shot', null);
      const shots = only ? [[only, only + '.jpg']] : [
        ['cover', '01-cover.jpg'], ['build', '02-build.jpg'], ['test', '03-test.jpg'], ['sandbox', '04-sandbox.jpg']
      ];
      for (const [name, file] of shots) await shot(name, join(outDir, file));
    }
    if (errors.length) { console.log('PAGE ERRORS:\n' + errors.join('\n')); process.exitCode = 2; }
    else console.log('no page errors');
  } finally {
    try { chrome.kill('SIGKILL'); } catch (e) {}
    srv.close();
  }
}

main().catch((e) => { console.error('capture failed:', e.message); process.exit(1); });
