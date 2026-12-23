#!/usr/bin/env node
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { spawn, execFile } from 'node:child_process';

const PORT = 4545, UP = 8421, UP_HOST = `127.0.0.1:${UP}`;
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const ORIGINS = new Set([...HOSTS].map((h) => `http://${h}`));
const SIMSLIM = `${os.homedir()}/Library/Application Support/mobai/bin/simslim`;
const ADB = `${os.homedir()}/Library/Android/sdk/platform-tools/adb`;

// baguette only trusts its own origin, so we rewrite Origin for it, and this check is what still keeps other websites from driving the simulators
const trusted = (h) => HOSTS.has(h.host) && (!h.origin || ORIGINS.has(h.origin));
const upstream = (h) => ({ ...h, host: UP_HOST, ...(h.origin && { origin: `http://${UP_HOST}` }) });

const run = (bin, args, timeout = 30_000) => new Promise((ok, fail) => execFile(bin, args, { timeout }, (e, out, err) => (e ? fail(new Error(`${err}\n${out}`.trim().split('\n').pop() || e.message)) : ok(out))));

async function boot(udid, slim) {
  if (!existsSync(SIMSLIM)) {
    await fetch(`http://${UP_HOST}/devices/${udid}/boot`, { method: 'POST' });
    return 'as is, SimSlim was not found (open MobAI to install it)';
  }
  if (!slim) return run(SIMSLIM, ['boot', udid], 660_000).then(() => 'as is');
  try {
    await run(SIMSLIM, ['on', udid, '--except', 'web'], 660_000);
    return 'slim';
  } catch (e) {
    if (!e.message.includes('--no-reboot')) throw e;
  }
  // simslim's --no-reboot kills services under a running simulator, and baguette's next stream to it then hangs the whole server
  await run(SIMSLIM, ['boot', udid], 660_000);
  return 'as is, SimSlim needs iOS 18.5 or newer';
}

async function slim(udid, on) {
  if (!existsSync(SIMSLIM)) throw new Error('SimSlim was not found (open MobAI to install it)');
  try {
    await run(SIMSLIM, on ? ['on', udid, '--except', 'web'] : ['off', udid], 660_000);
  } catch (e) {
    throw e.message.includes('--no-reboot') ? new Error('SimSlim needs iOS 18.5 or newer to switch a simulator') : e;
  }
  return on ? 'slim' : 'stock';
}

async function serialOf(avd) {
  const serials = (await run(ADB, ['devices'])).split('\n').map((l) => l.split('\t')[0]).filter((s) => s.startsWith('emulator-'));
  for (const s of serials) {
    const name = (await run(ADB, ['-s', s, 'emu', 'avd', 'name'], 3000)).split('\n')[0].trim();
    if (name.replaceAll('_', ' ') === avd.replaceAll('_', ' ')) return s;
  }
  throw new Error(`${avd} is not running`);
}

async function androidOpen(avd, url) {
  const out = await run(ADB, ['-s', await serialOf(avd), 'shell', 'am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', `'${url.replaceAll("'", `'\\''`)}'`]).catch((e) => { if (/resolve Intent/.test(e.message)) return e.message; throw e; });
  if (/resolve Intent/.test(out)) throw new Error('no app handles this link');
  if (/^Error/m.test(out)) throw new Error(out.match(/^Error.*$/m)[0]);
}

async function deck(req, res, u) {
  const reply = (code, body) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  const id = u.searchParams.get('id') || '';
  try {
    if (u.pathname === '/deck/slim' && req.method === 'GET') return reply(200, existsSync(SIMSLIM) ? JSON.parse(await run(SIMSLIM, ['list', '--json', '--booted'])) : []);
    if (req.method !== 'POST') return reply(405, { ok: false, error: 'POST only' });
    if (u.pathname === '/deck/boot' && /^[0-9A-F-]{36}$/i.test(id)) return reply(200, { ok: true, mode: await boot(id, u.searchParams.get('slim') === '1') });
    if (u.pathname === '/deck/slim' && /^[0-9A-F-]{36}$/i.test(id)) return reply(200, { ok: true, mode: await slim(id, u.searchParams.get('on') === '1') });
    if (u.pathname === '/deck/rotate' && /^[\w .-]+$/.test(id)) return reply(200, { ok: true, out: (await run(ADB, ['-s', await serialOf(id), 'emu', 'rotate'])).trim() });
    const url = u.searchParams.get('url') || '';
    if (u.pathname === '/deck/openurl' && /^[\w .-]+$/.test(id) && /^[a-z][\w+.-]*:/i.test(url)) return reply(200, { ok: true, ...(await androidOpen(id, url)) });
    reply(400, { ok: false, error: 'bad deck request' });
  } catch (e) {
    reply(500, { ok: false, error: e.message });
  }
}

const server = http.createServer(async (req, res) => {
  if (!trusted(req.headers)) return res.writeHead(403).end();
  if (req.url === '/') return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }).end(await readFile(new URL('./index.html', import.meta.url)));
  const u = new URL(req.url, `http://${req.headers.host}`);
  if (u.pathname.startsWith('/deck/')) return deck(req, res, u);
  const up = http.request({ host: '127.0.0.1', port: UP, method: req.method, path: req.url, headers: upstream(req.headers) }, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  up.on('error', () => (res.headersSent ? res.destroy() : res.writeHead(502).end('baguette is not running')));
  req.pipe(up);
});

server.on('upgrade', (req, sock, head) => {
  if (!trusted(req.headers)) return sock.end('HTTP/1.1 403 Forbidden\r\n\r\n');
  const up = net.connect(UP, '127.0.0.1', () => {
    up.write(`${req.method} ${req.url} HTTP/1.1\r\n${Object.entries(upstream(req.headers)).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`);
    up.write(head);
    up.pipe(sock).pipe(up);
  });
  up.on('error', () => sock.destroy());
  sock.on('error', () => up.destroy());
});

if (!(await fetch(`http://${UP_HOST}/devices.json`).then(() => true, () => false))) {
  spawn('/opt/homebrew/bin/baguette', ['serve'], { stdio: 'inherit' }).on('error', () => console.error('baguette not found: brew install baguette'));
}
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy. Vitrine may already be running at http://127.0.0.1:${PORT}` : e.message); process.exit(1); });
server.listen(PORT, '127.0.0.1', () => console.log(`Vitrine on http://127.0.0.1:${PORT}`));
