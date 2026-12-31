#!/usr/bin/env node
// Trophy & Achievement Halls server. Zero dependencies, Node 18+.
//   node server.js            -> http://localhost:3000
// Env: PORT, NPSSO (optional, live PSN data), MAX_GAMES (default 2000), PSN_NAME
'use strict';
const SET = require('./settings'); SET.ensure(); SET.load();
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

// Optional lighting: colours your OpenRGB devices by the building you are in (OPENRGB_PATH in my-settings.txt).
let rgbBusy = false, rgbNext = null, rgbLast = '';
function rgbSet(hex) {
  if (!hex || hex === rgbLast && !rgbBusy) return;
  if (rgbBusy) { rgbNext = hex; return; }
  rgbBusy = true; rgbLast = hex;
  log('OpenRGB: switching lights to ' + (hex.startsWith('p:') ? 'profile "' + hex.slice(2) + '"' : '#' + hex));
  require('child_process').execFile(process.env.OPENRGB_PATH, ['--client', process.env.OPENRGB_HOST || '127.0.0.1:6742'].concat(hex.startsWith('p:') ? ['--profile', hex.slice(2)] : ['--mode', 'static', '--color', hex]), { windowsHide: true, timeout: 20000 }, err => {
    if (err) console.log('OpenRGB: ' + (err.code === 'ENOENT' ? 'OpenRGB.exe not found at OPENRGB_PATH' : 'could not set colour (is the SDK Server running?)'));
    // Wait 3 s before the next switch: each one starts OpenRGB.exe and reapplies every device.
    setTimeout(() => { rgbBusy = false; const n = rgbNext; rgbNext = null; if (n && n !== hex) rgbSet(n); }, 3000);
  });
}
const ROOT = __dirname, PUB = path.join(ROOT, 'public'), DATA = path.join(ROOT, 'data'), CACHE = path.join(ROOT, 'cache');
const PORT = +process.env.PORT || 3000, MAX_GAMES = +process.env.MAX_GAMES || 2000;
fs.mkdirSync(CACHE, { recursive: true });
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const sha = s => crypto.createHash('sha1').update(s).digest('hex');
const norm = s => String(s).replace(/[™®©]/g, '').normalize('NFKC').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const exo = require('./exo.js');
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const WUA = 'TrophyAchievementHalls/1.0 (https://github.com/andusro5-sketch/trophy-achievement-halls-public) node-fetch';
let wikiGate = Promise.resolve(), wikiRest = 0; const wikiAsked = []; // at most 100 questions a minute (Wikipedia allows 200 to a program that says where it comes from), and none while Wikipedia asks for a rest
const wikiWait = () => wikiGate = wikiGate.then(async () => {
  if (wikiAsked.length >= 100) wikiRest = Math.max(wikiRest, wikiAsked.shift() + 61000);
  while (Date.now() < wikiRest) await new Promise(z => setTimeout(z, wikiRest - Date.now() + 5));
  await new Promise(z => setTimeout(z, 300)); // not all at once
  wikiAsked.push(Date.now());
});
async function get(url, opt = {}) {
  const wiki = /^https:\/\/([a-z.]*\.)?(wikipedia|wikimedia)\.org\//.test(url), ask = wiki && /\/w\/api\.php/.test(url);
  const hd = { 'user-agent': wiki ? WUA : UA, 'accept-language': 'en-US,en;q=0.9', ...(opt.headers || {}) };
  let r;
  for (let n = 0; n < (ask ? 4 : 2); n++) {
    if (ask) await wikiWait();
    r = await fetch(url, { redirect: 'follow', ...opt, headers: hd, signal: AbortSignal.timeout(opt.timeout || 15000) });
    if (r.status !== 429 && r.status !== 503) return r;
    const rest = Math.min(60, +r.headers.get('retry-after') || 5 * (n + 1)) * 1000;
    if (ask) wikiRest = Date.now() + rest; else await new Promise(z => setTimeout(z, 1500));
  }
  return r;
}

/* ---------------------------------------------------------------- library */
let libCache = null;
const VR = require('./vr.js');
const RG = require('./rawg.js'); RG.init(CACHE);
const SC = require('./scores.js');
const boards = lib => SC.apply(RG.apply(lib)); // live from RAWG if there is a key, otherwise the built-in scores
const SHARE = require('./share.js');
const TH = require('./themes.js'); TH.init(CACHE, DATA);

/* Background art warm-up: downloads every image once into ./cache so the museum fills in instantly. */
const WARM = { total: 0, done: 0, bad: 0, seen: new Set(), q: [], games: [], gDone: 0, gTotal: 0, gate: new Set(), gateTotal: 0, gateDone: 0, miss: new Set(), need: 0, got: 0 }; // miss, need, got: what was not on the disk yet, for the counter in the museum
let WLIVE = 0, WGL = 0, SHOWN = 0;
function AP(lib) {
  const r = boards(lib);
  warmUp(r);
  return r;
}
function warmUp(r) {
  try {
    const hi = [], lo = [];
    for (const g of r.games || []) {
      if (g.cover && /^https?:/.test(g.cover)) hi.push(g.cover);
      for (const t of g.trophies || []) if (t.art && /^https?:/.test(t.art)) lo.push(t.art);
      const k = g.title + '|' + g.platform;
      if (!WARM.seen.has('g:' + k)) { WARM.seen.add('g:' + k); WARM.games.push(g); WARM.gTotal++; }
    }
    WARM.all = r.games || [];
    for (const u of hi.concat(lo)) if (warmAdd(u)) { WARM.gate.add(u); WARM.gateTotal++; }
    warmPump(); warmGames();
  } catch (e) { log('warm setup failed', e.message); }
}
function warmAdd(u) { // true if it is not on the disk yet
  if (!u || !/^https?:/.test(u) || WARM.seen.has(u)) return false;
  WARM.seen.add(u); WARM.q.push(u); WARM.total++;
  const k = imgKey(u);
  if (!k || fs.existsSync(k) && fs.existsSync(k + '.json')) return false;
  WARM.miss.add(u); WARM.need++;
  return true;
}
async function warmOne(u) {
  const k = imgKey(u); if (!k || (fs.existsSync(k) && fs.existsSync(k + '.json'))) return;
  let url = new URL(u); if (url.hostname === 'image.api.playstation.com' && !url.search) url.search = '?w=1024';
  const r = await get(url.href, { headers: { referer: url.origin + '/' }, timeout: 15000 });
  if (!r.ok) throw new Error('status ' + r.status);
  const ct = r.headers.get('content-type') || 'image/jpeg', buf = Buffer.from(await r.arrayBuffer());
  if (!/^image\//.test(ct) || buf.length > 12e6) throw new Error('not usable');
  fs.writeFileSync(k, buf); fs.writeFileSync(k + '.json', JSON.stringify({ ct }));
}
function warmPump() {
  while (WLIVE < (SHOWN ? 1 : 6) && WARM.q.length) { // what someone is looking at comes first
    const u = WARM.q.shift(); WLIVE++;
    warmOne(u).catch(() => { WARM.bad++; }).finally(() => { WLIVE--; WARM.done++; if (WARM.gate.delete(u)) WARM.gateDone++; if (WARM.miss.delete(u)) WARM.got++; warmPump(); });
  }
}
// game posters and glass-wall screenshots: look each game up once (slow, rate limited), then download what it found
function warmGames() {
  while (WGL < 2 && WARM.games.length) {
    const g = WARM.games.shift(); WGL++;
    art(g.title, g.platform).then(v => { if (v) { warmAdd(v.cover); (v.shots || []).forEach(warmAdd); warmPump(); } })
      .catch(() => {}).finally(() => {
        WGL--; WARM.gDone++;
        if (WARM.gDone % 50 === 0 || WARM.gDone === WARM.gTotal) log(`game art lookups ${WARM.gDone}/${WARM.gTotal}`);
        warmGames();
      });
  }
}
async function library() {
  const layout = readJSON(path.join(DATA, 'layout.json'), {});
  let lib;
  if (process.env.NPSSO) {
    try {
      if (libCache && Date.now() - libCache.t < 30 * 60e3) lib = libCache.v;
      else { lib = await psnLibrary(); libCache = { t: Date.now(), v: lib }; fs.writeFileSync(path.join(DATA, 'psn_library.json'), JSON.stringify(lib)); }
    } catch (e) {
      log('PSN API failed, using snapshot:', e.message);
      lib = readJSON(path.join(DATA, 'psn_library.json'), null) || readJSON(path.join(DATA, 'snapshot.json'), { player: '', games: [] });
      lib.warning = 'PSN API failed: ' + e.message;
    }
  } else lib = readJSON(path.join(DATA, 'snapshot.json'), { player: '', games: [] });
  lib = exo.once(JSON.parse(JSON.stringify(lib)));
  const mainGames = [];
  for (const g of lib.games) { const b = layout[g.title]; if (b) g.br = b; else delete g.br; }
  // branch halls hang off the first junction room, which needs at least 2 main halls
  lib.games = lib.games.filter(g => !g.br).concat(lib.games.filter(g => g.br));
  lib.platinums = readJSON(path.join(DATA, 'platinums.json'), []);
  VR.tag(lib, DATA);
  return AP(lib);
}

/* ------------------------------------------------------------- PSN (live) */
const PSN_BASIC = 'Basic MDk1MTUxNTktNzIzNy00MzcwLTliNDAtMzgwNmU2N2MwODkxOnVjUGprYTV0bnRCMktxc1A=';
let tok = null;
async function psnToken() {
  if (tok && tok.exp > Date.now() + 60e3) return tok.v;
  const q = new URLSearchParams({ access_type: 'offline', client_id: '09515159-7237-4370-9b40-3806e67c0891', response_type: 'code', scope: 'psn:mobile.v2.core psn:clientapp', redirect_uri: 'com.scee.psxandroid.scecompcall://redirect' });
  const a = await fetch('https://ca.account.sony.com/api/authz/v3/oauth/authorize?' + q, { redirect: 'manual', headers: { cookie: 'npsso=' + process.env.NPSSO, 'user-agent': UA } });
  const loc = a.headers.get('location') || '';
  const code = /[?&]code=([^&]+)/.exec(loc)?.[1];
  if (!code) throw new Error('NPSSO rejected (expired or wrong?)');
  const t = await fetch('https://ca.account.sony.com/api/authz/v3/oauth/token', {
    method: 'POST', headers: { authorization: PSN_BASIC, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, redirect_uri: 'com.scee.psxandroid.scecompcall://redirect', grant_type: 'authorization_code', token_format: 'jwt' })
  });
  const j = await t.json();
  if (!j.access_token) throw new Error('token exchange failed');
  tok = { v: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return tok.v;
}
async function psn(p) {
  const r = await fetch('https://m.np.playstation.com/api/trophy/v1/' + p, { headers: { authorization: 'Bearer ' + await psnToken(), 'accept-language': 'en-US' } });
  if (!r.ok) throw new Error('PSN ' + r.status + ' ' + p.slice(0, 60));
  return r.json();
}
const TIER = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', platinum: 'Platinum' };
async function psnLibrary() {
  const snap = readJSON(path.join(DATA, 'snapshot.json'), { player: '', games: [] });
  const facts = new Map(snap.games.map(g => [norm(g.title), g]));
  const tt = await psn('users/me/trophyTitles?limit=800');
  const titles = (tt.trophyTitles || []).slice(0, MAX_GAMES);
  const games = [];
  for (const t of titles) {
    const id = t.npCommunicationId, svc = 'npServiceName=' + (t.npServiceName || 'trophy');
    const [meta, mine, groups] = await Promise.all([
      psn(`npCommunicationIds/${id}/trophyGroups/all/trophies?${svc}`),
      psn(`users/me/npCommunicationIds/${id}/trophyGroups/all/trophies?${svc}`),
      psn(`npCommunicationIds/${id}/trophyGroups?${svc}`).catch(() => ({ trophyGroups: [] }))
    ]);
    const gname = Object.fromEntries((groups.trophyGroups || []).map(x => [x.trophyGroupId, x.trophyGroupName]));
    const earnedBy = new Map((mine.trophies || []).map(x => [x.trophyId + '/' + x.trophyGroupId, x]));
    const rows = (meta.trophies || []).map(m => {
      const e = earnedBy.get(m.trophyId + '/' + m.trophyGroupId) || earnedBy.get(m.trophyId + '/default') || {};
      return { n: m.trophyName || '', t: TIER[m.trophyType] || 'Bronze', set: m.trophyGroupId === 'default' ? 'Base game' : (gname[m.trophyGroupId] || m.trophyGroupId), goal: m.trophyDetail || '', earned: e.earned ? Math.floor(Date.parse(e.earnedDateTime) / 1000) || 1 : 0, art: m.trophyIconUrl || '', secret: !!m.trophyHidden, _g: m.trophyGroupId === 'default' ? 0 : 1 };
    });
    rows.sort((a, b) => a._g - b._g || (b.earned || 0) - (a.earned || 0));
    rows.forEach(r => delete r._g);
    const plat = String(t.trophyTitlePlatform || '').includes('PS5') ? 'PS5' : String(t.trophyTitlePlatform || '').includes('PS4') ? 'PS4' : String(t.trophyTitlePlatform || 'PS4').split(',')[0];
    const old = facts.get(norm(t.trophyTitleName));
    games.push({ id: sha(id).slice(0, 8), title: t.trophyTitleName, platform: plat, art: [{ m: 1 }], facts: old ? old.facts : { plat: plat === 'PS5' ? 'PlayStation 5' : 'PlayStation 4' }, wiki: old?.wiki || t.trophyTitleName, trophies: rows });
    log('PSN', t.trophyTitleName, rows.length);
  }
  return { player: process.env.PSN_NAME || snap.player || 'Player', games };
}

/* ------------------------------------------------------------------- art */
function imgSize(b) {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5), b[i + 9]]; // the last: how many colours
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  if (b.length > 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const k = b.toString('ascii', 12, 16);
    if (k === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (k === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
    if (k === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  }
  return null;
}
async function probe(u) {
  const r = await get(u, { headers: { range: 'bytes=0-65535' }, timeout: 10000 });
  if (r.status === 429 || r.status >= 500) throw new Error('picture ' + r.status); // busy is not the same as missing
  return r.ok ? imgSize(Buffer.from(await r.arrayBuffer())) : null;
}
const COV = require('./covers.js'); COV.init({ get, probe, log });
const artInflight = new Map();
let artBusy = 0; const artQ = [];
const artSlot = () => new Promise(z => { if (artBusy < 6) { artBusy++; z(); } else artQ.push(z); }); // warmGames() uses 2 of them, a visitor the rest
const artDone = () => { const n = artQ.shift(); if (n) n(); else artBusy--; };
const ART_V = 6; // raise it to have every cover looked up again
// What the program brings along: the answers for the games of the creator's museum (written by tools/bundle.js), so that
// a newcomer does not wait for hundreds of look-ups. Anything found here since counts more.
let KNOWN = null;
function known(title, platform) {
  if (!KNOWN) try { KNOWN = JSON.parse(require('zlib').gunzipSync(fs.readFileSync(path.join(ROOT, 'creator', 'art.json.gz')))); } catch { KNOWN = {}; }
  const v = KNOWN[norm(title) + '|' + platform];
  return v && !COV.outdated(platform, v.cover) ? v : null;
}
async function art(title, platform) {
  const f = path.join(CACHE, 'art_' + sha(norm(title) + '|' + platform) + '.json');
  const c = readJSON(f, null);
  const hint0 = JSON.stringify(readJSON(path.join(DATA, 'art_hints.json'), {})[title] || null);
  if (c && c.v && c.h === hint0 && c.rv === ART_V && !COV.outdated(platform, c.v.cover) && Date.now() - c.t < (c.v.cover ? 60 : 3) * 864e5) return c.v;
  if (hint0 === 'null') { const v = known(title, platform); if (v) return v; }
  const k = f; if (artInflight.has(k)) return artInflight.get(k);
  const p = (async () => {
    await artSlot();
    { const f0 = readJSON(path.join(DATA, 'art_hints.json'), {})[title]; if (f0 && f0.force && f0.cover) { artDone(); return { cover: f0.cover, shots: f0.shots || [], src: 'forced' }; } }
    try {
    const hh = readJSON(path.join(DATA, 'art_hints.json'), {})[title];
    let v = await COV.find(title, platform);
    let failed = v.failed; delete v.failed;
    if (hh && hh.wikiPage) { try { const b = await COV.wikiBox(hh.wikiPage); if (b && b.cover) { v.cover = b.cover; v.src = 'wikiPage'; } } catch (e) { log('wikiPage fail', title, e.message); } }
    if (v.shots.length < 4) { try { const ra = await RG.art(title, platform); if (ra) { v.shots = [...new Set([...v.shots, ...ra.shots])].slice(0, 14); v.src += '+rawgshots'; } } catch (e) { log('rawg shots fail', title, e.message); } }
    const h = readJSON(path.join(DATA, 'art_hints.json'), {})[title];
    let hinted = false;
    if (h) {
      if (!v.cover && h.cover) { v.cover = h.cover; hinted = true; }
      if (v.shots.length < 6 && h.shots.length) { v.shots = [...new Set([...v.shots, ...h.shots])].slice(0, 14); hinted = true; }
      if (hinted && v.src === 'none') v.src = 'hints';
    }
    log('art', title, '->', v.src, v.cover ? 'cover' : 'no-cover', v.shots.length + ' shots');
    if (v.cover && v.shots.length >= 4) failed = false;
    if (!failed) fs.writeFileSync(f, JSON.stringify({ t: Date.now(), v, h: hint0, rv: ART_V })); // a site that did not answer is asked again
    return v;
    } finally { artDone(); }
  })().finally(() => artInflight.delete(k));
  artInflight.set(k, p);
  return p;
}

/* ------------------------------------------------------- platform logos */
// Resolved from Wikimedia Commons at runtime (not bundled); cached on disk.
const LOGO_FILES = { '4': 'PlayStation 4 logo and wordmark.svg', '5': 'PlayStation 5 logo and wordmark.svg', '3': 'PlayStation 3 logo (Gray color).svg', 'Vita': 'PlayStation Vita logo.svg' };
async function logo(p) {
  const n = /vita/i.test(p) ? 'Vita' : /5/.test(p) ? '5' : /3/.test(p) ? '3' : '4';
  const url = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(LOGO_FILES[n].replace(/ /g, '_')) + '?width=800';
  log('logo PS ' + n, '->', url);
  return { url };
}

/* ----------------------------------------------------------- image proxy */
const HOSTS = [/^commons\.wikimedia\.org$/, /^upload\.wikimedia\.org$/, /^m\.exophase\.com$/, /(^|\.)steamstatic\.com$/, /^image\.api\.playstation\.com$/, /(^|\.)playstation\.net$/, /(^|\.)playstation\.com$/, /^psnprofiles\.com$/, /^i\.psnprofiles\.com$/, /^media\.retroachievements\.org$/, /(^|\.)steamstatic\.com$/, /^media\.steampowered\.com$/, /^media\.rawg\.io$/, /^steamcdn-a\.akamaihd\.net$/, /(^|\.)xboxlive\.com$/, /(^|\.)s-microsoft\.com$/, /(^|\.)microsoft\.com$/];
function imgKey(u) {
  if (u.startsWith('/img?u=')) u = decodeURIComponent(u.slice(7));
  let url; try { url = new URL(u); } catch { return null; }
  if (url.protocol !== 'https:' || !HOSTS.some(r => r.test(url.hostname))) return null;
  if (url.hostname === 'image.api.playstation.com' && !url.search) url.search = '?w=1024';
  return path.join(CACHE, 'img_' + sha(url.href));
}
async function img(u, res) {
  let url; try { url = new URL(u); } catch { res.writeHead(400).end('bad url'); return; }
  if (url.protocol !== 'https:' || !HOSTS.some(r => r.test(url.hostname))) { res.writeHead(403).end('host not allowed'); return; }
  if (url.hostname === 'image.api.playstation.com' && !url.search) url.search = '?w=1024';
  const key = path.join(CACHE, 'img_' + sha(url.href)), meta = key + '.json';
  if (fs.existsSync(key) && fs.existsSync(meta)) {
    res.writeHead(200, { 'content-type': readJSON(meta, {}).ct || 'image/jpeg', 'cache-control': 'public,max-age=2592000' });
    fs.createReadStream(key).pipe(res); return;
  }
  try {
    const r = await get(url.href, { headers: { referer: url.origin + '/' }, timeout: 20000 });
    if (!r.ok) { log('img fail', r.status, url.href.slice(0, 120)); res.writeHead(502).end('upstream ' + r.status); return; }
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 12e6) { res.writeHead(502).end('too big'); return; }
    const ct = r.headers.get('content-type') || 'image/jpeg';
    if (!/^image\//.test(ct)) { res.writeHead(502).end('not an image'); return; }
    fs.writeFileSync(key, buf); fs.writeFileSync(meta, JSON.stringify({ ct }));
    res.writeHead(200, { 'content-type': ct, 'cache-control': 'public,max-age=2592000' }).end(buf);
  } catch (e) { log('img fail', e.message, url.href.slice(0, 120)); res.writeHead(502).end('fetch failed: ' + e.message); }
}

/* ---------------------------------------------------------------- server */
/* ------------------------------------------------------------------ music */
// Drop audio files (or folders of audio files) into ./music. File and folder names are matched loosely to game titles.
const MUS = path.join(ROOT, 'music');
const AUD = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.flac': 'audio/flac', '.webm': 'audio/webm' };
try { fs.mkdirSync(MUS, { recursive: true }); } catch {}
function musicList() {
  const out = [];
  const walk = (d, rel, depth) => {
    let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) { if (depth < 4) walk(path.join(d, e.name), r, depth + 1); }
      else if (AUD[path.extname(e.name).toLowerCase()]) out.push(r);
    }
  };
  walk(MUS, '', 0);
  return out.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
}
function musicFile(req, res, rel) {
  const f = path.join(MUS, path.normalize(rel));
  if (!f.startsWith(MUS + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404).end('not found'); return; }
  const size = fs.statSync(f).size, type = AUD[path.extname(f).toLowerCase()] || 'application/octet-stream';
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (m) {
    let a = m[1] === '' ? Math.max(0, size - +m[2]) : +m[1], b = m[1] === '' || m[2] === '' ? size - 1 : Math.min(+m[2], size - 1);
    if (a > b || a >= size) { res.writeHead(416, { 'content-range': 'bytes */' + size }).end(); return; }
    res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${size}`, 'content-length': b - a + 1 });
    fs.createReadStream(f, { start: a, end: b }).pipe(res);
  } else {
    res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': size });
    fs.createReadStream(f).pipe(res);
  }
}

/* ------------------------------------------------------------------ console models */
// Drop .glb files (ps3.glb, ps3-slim.glb, ps4-pro.glb, ps5-digital.glb, psvita.glb ...) into ./models; optional models.json = {"ps5":{"yaw":90,"scale":1.1}}
const MOD = path.join(ROOT, 'models');
function modelList() {
  let files = []; try { files = fs.readdirSync(MOD).filter(f => /\.(glb|png|jpe?g|webp)$/i.test(f)); } catch {}
  let config = {}; try { config = JSON.parse(fs.readFileSync(path.join(MOD, 'models.json'), 'utf8')); } catch {}
  const sizes = {}; for (const f of files) { try { sizes[f] = fs.statSync(path.join(MOD, f)).size; } catch {} }
  return { files, config, sizes };
}
function modelFile(res, rel) {
  const f = path.join(MOD, path.normalize(rel));
  if (!f.startsWith(MOD + path.sep) || !/\.(glb|png|jpe?g|webp)$/i.test(f) || !fs.existsSync(f)) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'content-type': /\.glb$/i.test(f) ? 'model/gltf-binary' : MIME[path.extname(f).toLowerCase()] || 'image/jpeg', 'content-length': fs.statSync(f).size, 'cache-control': 'no-cache' });
  fs.createReadStream(f).pipe(res);
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
// With its length: the 3D program refuses pieces over 16 MB, and without one a huge library is sent as a single piece.
const json = (res, v, code = 200) => {
  const body = Buffer.from(String(JSON.stringify(v)));
  return res.writeHead(code, { 'content-type': 'application/json', 'content-length': body.length, 'cache-control': 'no-store' }).end(body);
};
const raJobs = new Map(), steamJobs = new Map(), xboxJobs = new Map();
http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/api/library') {
      const uk = u.searchParams.get('u');
      if (uk) { const l = exo.load(uk, DATA); if (l && /^(retro|steam|xbox)-/.test(uk)) { l.retro = true; l.src = /^steam-/.test(uk) ? 'steam' : /^xbox-/.test(uk) ? 'xbox' : 'retro'; } return l ? json(res, l.retro || exo.isGuest(uk) ? boards(VR.tag(l, DATA)) : AP(VR.tag(l, DATA))) /* AP would fetch every picture at once */ : json(res, { error: 'no such museum' }, 404); }
      return json(res, await library());
    }
    if (u.pathname === '/api/rawg') return json(res, RG.status());
    if (u.pathname === '/api/themes') { const l = exo.load(u.searchParams.get('u') || '', DATA); return l ? json(res, TH.forLibrary(l)) : json(res, { error: 'no such museum' }, 404); }
    if (u.pathname === '/api/ring') { // version 2 of the museum: these halls (?u=…&u=…) as one building
      const libs = [...new Set(u.searchParams.getAll('u'))].slice(0, 8).map(k => ({ src: (k.match(/^(steam|xbox|retro)-/) || [, 'ps'])[1], lib: exo.load(k, DATA) })).filter(l => l.lib).map(l => ({ src: l.src, lib: boards(l.lib) })); // with their scores, for the cards
      const sorted = require('./ring-sort.js')(libs, TH);
      if (!sorted.games.length) return json(res, { error: 'nothing has been earned there yet' }, 404);
      const { plan, said } = require('./ring-plan.js')(sorted), wrong = said.filter(t => /^WRONG/.test(t));
      if (wrong.length) log('ring: ' + wrong.slice(0, 5).join('; '));
      json(res, { ...sorted, plan });
      const own = [...new Set(u.searchParams.getAll('u'))].slice(0, 8).filter(k => !exo.isGuest(k)); // the visitor's own pictures, ahead of them; other people's only as they are looked at
      setTimeout(() => { for (const k of own) { const l = exo.load(k, DATA); if (l) warmUp(l); } }, 1500);
      return;
    }
    if (u.pathname === '/api/recheck') {
      let n = 0;
      for (const g of WARM.all || []) {
        const f = path.join(CACHE, 'art_' + sha(norm(g.title) + '|' + g.platform) + '.json'), c = readJSON(f, null);
        if (c && c.v && c.v.cover && (c.v.shots || []).length) continue;
        try { fs.unlinkSync(f); } catch {}
        WARM.seen.delete('g:' + g.title + '|' + g.platform); WARM.games.push(g); WARM.gTotal++; n++;
      }
      warmGames(); return json(res, { requeued: n, note: 'watch /api/warm for progress, then reload the museum' });
    }
    if (u.pathname === '/api/config') { SET.load(); const E = process.env; // re-read my-settings.txt so edits work after a page refresh
      return json(res, { rgb: !!E.OPENRGB_PATH, settings: { psn: /^[A-Za-z0-9_-]{3,16}$/.test(E.PSN_NAME || '') ? E.PSN_NAME : '', npsso: !!E.NPSSO, ra: E.RA_USER || '', raKey: !!E.RA_KEY, steam: E.STEAM_ID || '', steamKey: !!E.STEAM_KEY, xbox: E.XBOX_TAG || '', xboxKey: !!E.XBOX_KEY } }); }
    if (u.pathname === '/api/zone') {
      const z = String(u.searchParams.get('z') || '').toLowerCase();
      if (!process.env.OPENRGB_PATH) return json(res, { ok: false, off: true });
      const DEF = { ps: '0040FF', xbox: '00E830', steam: '2A6FA8', retro: 'FFA000', outside: 'FFFFFF' };
      if (!DEF[z]) return json(res, { ok: false });
      const prof = process.env['RGB_' + z.toUpperCase() + '_PROFILE'];
      if (prof) rgbSet('p:' + prof); else rgbSet((process.env['RGB_' + z.toUpperCase()] || DEF[z]).replace(/[^0-9a-fA-F]/g, '').slice(0, 6));
      return json(res, { ok: true });
    }
    if (u.pathname === '/api/warm') return json(res, { images: { total: WARM.total, done: WARM.done, failed: WARM.bad }, games: { total: WARM.gTotal, done: WARM.gDone }, gate: { total: WARM.gateTotal, done: WARM.gateDone }, missing: { total: WARM.need, done: WARM.got }, running: WLIVE > 0 || WARM.q.length > 0 || WGL > 0 || WARM.games.length > 0 });
    if (u.pathname === '/api/users') return json(res, exo.list(DATA));
    if (u.pathname === '/api/creator') return json(res, exo.creator());
    if (u.pathname === '/api/friends') return json(res, SHARE.friends(DATA));
    // Museums as files, see share.js. Each wants a kind of content that no other website may send here unasked.
    if (/^\/api\/(friend|unfriend|museumfile)$/.test(u.pathname)) {
      const wants = u.pathname === '/api/friend' ? 'application/octet-stream' : 'application/json';
      if (req.method !== 'POST' || !String(req.headers['content-type'] || '').startsWith(wants)) return json(res, { error: 'not like this' }, 400);
      const parts = []; let size = 0; for await (const c of req) { size += c.length; if (size > SHARE.MOST) return json(res, { error: 'That file is too big for a museum.' }, 413); parts.push(c); }
      try {
        if (wants !== 'application/json') return json(res, SHARE.take(Buffer.concat(parts), DATA, x => !!imgKey(x)));
        const b = JSON.parse(Buffer.concat(parts));
        if (u.pathname === '/api/unfriend') return json(res, { ok: SHARE.forget(String(b.id), DATA) });
        const halls = [...new Set(b.keys)].slice(0, 8).map(k => ({ kind: (/^(steam|xbox|retro)-/.exec(k) || [, 'ps'])[1], lib: exo.isGuest(k) ? null : exo.load(k, DATA) }));
        const file = SHARE.make({ ...b, halls }, x => !!imgKey(x));
        return res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': file.length, 'cache-control': 'no-store' }).end(file);
      } catch (e) { return json(res, { error: e.message }, 400); }
    }
    if (u.pathname === '/api/build') {
      let b = {}; if (req.method === 'POST') { let t = ''; for await (const c of req) { t += c; if (t.length > 20000) break; } try { b = JSON.parse(t); } catch {} } else b = { name: u.searchParams.get('name') };
      if (b.fromSettings) { SET.load(); const E = process.env, same = (a, c) => String(a || '').trim().toLowerCase() === String(c || '').trim().toLowerCase(); // keys from my-settings.txt, only for the account named there
        if (b.name && !b.npsso && E.NPSSO && same(b.name, E.PSN_NAME)) b.npsso = E.NPSSO;
        if (b.raUser && !b.raKey && E.RA_KEY && same(b.raUser, E.RA_USER)) b.raKey = E.RA_KEY;
        if (b.steamId && !b.steamKey && E.STEAM_KEY && same(b.steamId, E.STEAM_ID)) b.steamKey = E.STEAM_KEY;
        if (b.xboxTag && !b.xboxKey && E.XBOX_KEY && same(b.xboxTag, E.XBOX_TAG)) b.xboxKey = E.XBOX_KEY; }
      const ru = String(b.raUser || '').trim(), rk = String(b.raKey || '').trim();
      if (ru) {
        if (!/^[A-Za-z0-9_.-]{2,30}$/.test(ru) || !/^[A-Za-z0-9]{16,64}$/.test(rk)) return json(res, { error: 'RetroAchievements needs a username and the web API key from Settings > Applications.' }, 400);
        const rj = { state: 'running', msg: 'Starting…', done: 0, total: 0 }; raJobs.set(ru.toLowerCase(), rj);
        require('./ra.js').build(ru, rk, DATA, rj).catch(e => { rj.state = 'error'; rj.msg = /fetch failed|ENOTFOUND|ECONN/i.test(e.message) ? 'Could not reach retroachievements.org.' : e.message; });
        if (!String(b.name || '').trim() && !String(b.steamId || '').trim() && !String(b.xboxTag || '').trim()) return json(res, { state: 'running', ra: 'retro-' + ru.toLowerCase() });
      }
      const xT = String(b.xboxTag || '').trim(), xK = String(b.xboxKey || '').trim();
      if (xT) {
        if (!/^[A-Za-z0-9 _.\-#]{2,30}$/.test(xT) || !/^[A-Za-z0-9\-]{16,64}$/.test(xK)) return json(res, { error: 'Xbox needs your gamertag and an OpenXBL key from xbl.io.' }, 400);
        const xj = { state: 'running', msg: 'Starting…', done: 0, total: 0 }; xboxJobs.set(xT.toLowerCase(), xj);
        require('./xbox.js').build(xT, xK, DATA, xj).catch(e => { xj.state = 'error'; xj.msg = /fetch failed|ENOTFOUND|ECONN/i.test(e.message) ? 'Could not reach xbl.io.' : e.message; });
        if (!String(b.name || '').trim() && !ru && !String(b.steamId || '').trim()) return json(res, { state: 'running' });
      }
      const sI = String(b.steamId || '').trim(), sK = String(b.steamKey || '').trim();
      if (sI) {
        if (!/^[A-Za-z0-9_.\-\/:]{2,120}$/.test(sI) || !/^[A-Za-z0-9]{16,64}$/.test(sK)) return json(res, { error: 'Steam needs your Steam ID (or profile name) and a Web API key from steamcommunity.com/dev/apikey.' }, 400);
        const sj = { state: 'running', msg: 'Starting…', done: 0, total: 0 }; steamJobs.set(sI.toLowerCase(), sj);
        require('./steam.js').build(sI, sK, DATA, sj).then(k => { sj.state = 'done'; sj.key = k; }).catch(e => { sj.state = 'error'; sj.msg = /fetch failed|ENOTFOUND|ECONN/i.test(e.message) ? 'Could not reach Steam.' : e.message; });
        if (!String(b.name || '').trim() && !ru && !String(b.xboxTag || '').trim()) return json(res, { state: 'running' });
      }
      const n = String(b.name || '').trim(), np = String(b.npsso || '').trim().replace(/^["']|["']$/g, '');
      if (!/^[A-Za-z0-9_-]{3,16}$/.test(n)) return json(res, { error: 'PSN IDs are 3-16 letters, numbers, - or _' }, 400);
      if (np && !/^[A-Za-z0-9]{40,100}$/.test(np)) return json(res, { error: 'That access code does not look right. It should be about 64 letters and numbers.' }, 400);
      const j = exo.start(n, DATA, CACHE, np || null); return json(res, { state: j.state, key: j.key });
    }
    if (u.pathname === '/api/xboxjob') return json(res, xboxJobs.get((u.searchParams.get('name') || '').toLowerCase()) || { state: 'none' });
    if (u.pathname === '/api/steamjob') return json(res, steamJobs.get((u.searchParams.get('name') || '').toLowerCase()) || { state: 'none' });
    if (u.pathname === '/api/rajob') return json(res, raJobs.get((u.searchParams.get('name') || '').toLowerCase()) || { state: 'none' });
    if (u.pathname === '/api/job') return json(res, exo.status(exo.keyOf(u.searchParams.get('name') || '')) || { state: 'none' });
    if (u.pathname === '/api/art') return json(res, await art(u.searchParams.get('title') || '', u.searchParams.get('platform') || ''));
    if (u.pathname === '/api/logo') return json(res, await logo(u.searchParams.get('p') || ''));
    if (u.pathname === '/api/models') return json(res, modelList());
    if (u.pathname.startsWith('/models/')) return modelFile(res, decodeURIComponent(u.pathname.slice(8)));
    if (u.pathname === '/api/music') return json(res, musicList());
    if (u.pathname.startsWith('/music/')) return musicFile(req, res, decodeURIComponent(u.pathname.slice(7)));
    if (u.pathname === '/api/imgmissing' && req.method === 'POST') {
      let t = ''; for await (const c of req) { t += c; if (t.length > 8e6) break; }
      let L = []; try { L = JSON.parse(t); } catch {}
      const miss = []; L.forEach((x, i) => { const k = typeof x === 'string' ? imgKey(x) : null; if (!k || !(fs.existsSync(k) && fs.existsSync(k + '.json'))) miss.push(i); });
      return json(res, { missing: miss, total: L.length });
    }
    if (u.pathname === '/img') { SHOWN++; try { return await img(u.searchParams.get('u') || '', res); } finally { SHOWN--; if (!SHOWN) warmPump(); } }
    let p = path.normalize(decodeURIComponent(u.pathname)).replace(/^(\.\.[\/\\])+/, '');
    if (p === '/' || p === path.sep) p = '/grand2.html';
    const f = path.join(PUB, p);
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { log('error', e.message); json(res, { error: e.message }, 500); }
}).listen(PORT, () => log(`Trophy & Achievement Halls on http://localhost:${PORT}  (${process.env.NPSSO ? 'live PSN data' : 'snapshot data'})`));
// The creator's museum: look for a newer copy. Only the creator's own PC has upload-creator.js, which puts it there.
require('./creator-live.js').look().then(r => log("Creator's museum:", r));
try { require('./upload-creator.js').start(DATA, log); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') log('upload-creator:', e.message); }
