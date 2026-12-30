'use strict';
// Builds a museum library for any public PSN ID from Exophase's public pages. Zero dependencies.
const fs = require('fs'), path = require('path');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const HEAD = { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9', accept: 'text/html,application/json,*/*' };
const sleep = ms => new Promise(z => setTimeout(z, ms));
const keyOf = n => String(n).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');

async function get(url, tries = 4) {
  let last;
  for (let n = 0; n < tries; n++) {
    try {
      const r = await fetch(url, { headers: HEAD, redirect: 'follow', signal: AbortSignal.timeout(25000) });
      if (r.status === 429 || r.status >= 500) { last = new Error('HTTP ' + r.status); await sleep(1500 * (n + 1)); continue; }
      return r;
    } catch (e) { last = e; await sleep(1000 * (n + 1)); }
  }
  throw last || new Error('request failed');
}
const ent = s => s.replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d)).replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCharCode(parseInt(h, 16)));
const strip = s => ent(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

// parse the trophy list of one Exophase game page
function parseTrophies(html) {
  const out = [], parts = html.split(/<li\s+class="[^"]*\baward\b[^"]*"/).slice(1);
  for (const p0 of parts) {
    const p = p0.slice(0, p0.indexOf('</li>') > 0 ? p0.indexOf('</li>') : undefined);
    const id = (p.match(/\bdata-master="(\d+)"/) || p.match(/\bid="(\d+)"/) || [])[1];
    const tier = (p.match(/exo-icon-trophy-(bronze|silver|gold|platinum)/) || [])[1] || 'bronze';
    const a = p.match(/award-title[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/);
    const d = p.match(/class="award-description[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const im = p.match(/class="[^"]*award-image[^"]*"\s+src="([^"]+)"/) || p.match(/src="([^"]+)"\s+class="[^"]*award-image/);
    if (!id || !a) continue;
    out.push({ id, n: strip(a[1]), t: tier[0].toUpperCase() + tier.slice(1), goal: d ? strip(d[1]) : '', art: im ? im[1].replace('/psn/awards/s/', '/psn/awards/m/').replace(/\?.*$/, '') : '' });
  }
  return out;
}

const jobs = new Map();
function status(key) { return jobs.get(key) || null; }

async function build(name, DATA, CACHE, job) {
  const upd = (o) => Object.assign(job, o);
  upd({ state: 'running', msg: 'Looking up ' + name + ' on Exophase…', done: 0, total: 0 });
  const pr = await get('https://www.exophase.com/psn/user/' + encodeURIComponent(name));
  if (pr.status === 404) throw new Error('No Exophase profile was found for "' + name + '". Check the spelling, make sure the PSN profile\'s trophies are public, and try searching the name on exophase.com first so it gets indexed.');
  if (pr.status === 403 || pr.status === 503) throw new Error('Exophase refused the request (HTTP ' + pr.status + '). It may be blocking automated lookups right now; try again later.');
  if (!pr.ok) throw new Error('Exophase returned HTTP ' + pr.status);
  const ph = await pr.text();
  const pid = (ph.match(/master_playerid\\u0022\\u003A(\d+)/) || ph.match(/master_playerid["\\u0022]*[:\\u003A]+\s*(\d+)/) || [])[1];
  const disp = (ph.match(/<title>([\s\S]*?)'?s PSN profile/i) || [])[1];
  if (!pid) throw new Error('Found the Exophase page for "' + name + '" but could not read its player id (the site layout may have changed).');
  const player = disp ? ent(disp).replace(/['’]$/, '').trim() : name;

  upd({ msg: 'Reading ' + player + '\'s game list…' });
  const rows = [];
  for (let page = 1; page < 60; page++) {
    const r = await get('https://api.exophase.com/public/player/' + pid + '/games?page=' + page);
    if (!r.ok) throw new Error('Game list request failed (HTTP ' + r.status + ')');
    const j = await r.json();
    const g = j.games || [];
    if (!g.length) break;
    rows.push(...g);
    upd({ msg: 'Reading game list… ' + rows.length + ' games' });
    if (g.length < 50) break;
    await sleep(150);
  }
  const todo = rows.filter(r => r.earned_awards >= 1 && r.meta && r.meta.endpoint_awards);
  if (!todo.length) throw new Error('Found the profile but it has no earned trophies visible. Trophies must be public on PSN.');
  upd({ total: todo.length, done: 0, msg: 'Downloading trophy lists (' + todo.length + ' games)…' });

  fs.mkdirSync(path.join(CACHE, 'exo'), { recursive: true });
  const games = new Array(todo.length), plats = [];
  let i = 0, fails = 0;
  const worker = async () => {
    while (i < todo.length) {
      const k = i++, r = todo[k], m = r.meta;
      try {
        const cf = path.join(CACHE, 'exo', 'g' + r.master_id + '.json');
        let list = null;
        try { list = JSON.parse(fs.readFileSync(cf, 'utf8')); } catch {}
        if (!list || !list.length) {
          const h = await get(m.endpoint_awards.replace(/#.*$/, ''));
          if (!h.ok) throw new Error('page HTTP ' + h.status);
          list = parseTrophies(await h.text());
          if (!list.length) throw new Error('no trophies parsed');
          fs.writeFileSync(cf, JSON.stringify(list));
        }
        const er = await get('https://api.exophase.com/public/player/' + pid + '/game/' + r.master_id + '/earned');
        if (!er.ok) throw new Error('earned HTTP ' + er.status);
        const ej = await er.json();
        const E = new Map((ej.list || []).map(x => [String(x.masterAwardId), x.timestamp]));
        const trophies = list.map(t => ({ n: t.n, t: t.t, set: 'Base game', goal: t.goal, art: t.art ? (t.art.startsWith('http') ? t.art : 'https://m.exophase.com' + t.art) : '', earned: E.get(t.id) ? String(E.get(t.id)) : 0 }));
        const plat = (m.platforms && m.platforms[0] && m.platforms[0].name) || 'PS4';
        const cover = (r.resource_standard || '').replace(/\?.*$/, '');
        games[k] = { id: 'x' + r.master_id, title: m.title, platform: plat, facts: { plat }, trophies, lib: 'exo', cover };
        const pl = trophies.find(t => t.t === 'Platinum' && t.earned);
        if (pl) plats.push({ title: m.title, platform: plat, img: (cover.match(/\/psn\/games\/m\/(.+)$/) || [])[1] || '', earned: trophies.filter(t => t.earned).length, total: trophies.length, last: +r.lastplayed || 0, pe: +pl.earned });
      } catch (e) { fails++; job.warn = (job.warn || 0) + 1; job.lastErr = m.title + ': ' + e.message; }
      job.done++;
      await sleep(40);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const ok = games.filter(Boolean);
  if (!ok.length) throw new Error('Every trophy download failed (' + (job.lastErr || 'unknown') + '). Exophase may be blocking this computer.');
  fs.mkdirSync(path.join(DATA, 'users'), { recursive: true });
  const lib = { player, games: ok, platinums: plats, built: Date.now() };
  fs.writeFileSync(path.join(DATA, 'users', keyOf(name) + '.json'), JSON.stringify(lib));
  upd({ state: 'done', msg: 'Done · ' + ok.length + ' games' + (fails ? ' (' + fails + ' skipped)' : ''), player });
}

function start(name, DATA, CACHE, npsso) {
  const key = keyOf(name);
  const cur = jobs.get(key);
  if (cur && cur.state === 'running') return cur;
  const job = { state: 'running', msg: 'Starting…', done: 0, total: 0, key };
  jobs.set(key, job);
  (npsso ? require('./psn.js').build(name.trim(), npsso, DATA, CACHE, job, keyOf) : build(name.trim(), DATA, CACHE, job)).catch(e => { job.state = 'error'; job.msg = /fetch failed|timeout|aborted|ENOTFOUND|ECONN/i.test(e.message + (e.cause ? e.cause.code : '')) ? 'Could not reach exophase.com. Check your internet connection and try again.' : e.message; });
  return job;
}
// The creator's museum, if this copy has one: cleaned libraries in creator/ (tools/make-creator.js).
// No player can have these keys, because keyOf() drops the ~.
const CREATOR = path.join(__dirname, 'creator'), CREATOR_KEY = { ps: '~creator', steam: 'steam-~creator', xbox: 'xbox-~creator', retro: 'retro-~creator' };
const LIVE = require('./creator-live.js'); // a newer copy from the internet comes first
const isCreator = key => Object.values(CREATOR_KEY).includes(key);
function loadCreator(key) { const kind = Object.keys(CREATOR_KEY).find(s => CREATOR_KEY[s] === key), live = LIVE.museum(kind); if (live) return live; try { return LIVE.dated(JSON.parse(require('zlib').gunzipSync(fs.readFileSync(path.join(CREATOR, kind + '.json.gz'))))); } catch { return null; } }
// How many trophies have been earned: the hall with the most becomes the main one.
const won = l => l.games.reduce((n, g) => n + (g.trophies || []).filter(t => t.earned).length, 0);
function creator() { return Object.values(CREATOR_KEY).map(key => { const l = loadCreator(key); return l ? { key, player: l.player, games: l.games.length, earned: won(l), built: 0 } : null; }).filter(Boolean); }
const FILL = require('./fill.js');
let rarity = null; try { rarity = require('./rarity.js'); } catch {} // only where Sony's list is kept too
// One game can be in a library twice: once from an older list and once from a later import. The same
// name and console with the same trophies earned at the same moments is one game, and counts once.
// (A game really earned twice, in two regions say, has other moments and stays.)
function once(l) {
  if (!l || !Array.isArray(l.games)) return l;
  const name = g => String(g.title).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') + '|' + g.platform;
  const seen = new Map(), listed = new Map();
  for (const p of l.platinums || []) listed.set(name(p), (listed.get(name(p)) || 0) + 1);
  l.games = l.games.filter(g => {
    const got = (g.trophies || []).filter(t => t.earned), when = got.map(t => Number(t.earned)).filter(n => n > 1e8).sort((a, b) => a - b);
    // The creator's museum had no dates until 2.4. There the list of platinums says how often a game was finished.
    const most = when.length > 1 ? 1 : got.some(t => t.t === 'Platinum') && listed.get(name(g)) || Infinity;
    const k = [name(g), g.trophies.length, when.length > 1 ? when.join() : got.length].join('|'), n = seen.get(k) || 0;
    seen.set(k, n + 1);
    return n < most;
  });
  return l;
}
function load(key, DATA) { return once(read(key, DATA)); }
const SHARE = require('./share.js');
/** Somebody else's museum: the creator's or a friend's */
const isGuest = key => isCreator(key) || SHARE.isFriend(key);
function read(key, DATA) { if (isCreator(key)) return loadCreator(key); if (SHARE.isFriend(key)) return SHARE.load(key, DATA); try { const l = JSON.parse(fs.readFileSync(path.join(DATA, 'users', keyOf(key) + '.json'), 'utf8')); return rarity && !/^(steam|xbox|retro)-/.test(keyOf(key)) ? rarity.add(l, keyOf(key)) : FILL.add(l, keyOf(key), DATA); } catch { return null; } }
function list(DATA) {
  try { return fs.readdirSync(path.join(DATA, 'users')).filter(f => f.endsWith('.json')).map(f => { const l = load(f.slice(0, -5), DATA); return l ? { key: f.slice(0, -5), player: l.player, games: l.games.length, earned: won(l), built: l.built || 0 } : null; }).filter(Boolean); } catch { return []; }
}
module.exports = { start, status, load, once, list, creator, isCreator, isGuest, keyOf, parseTrophies };
