#!/usr/bin/env node
/* RetroAchievements -> museum snapshot. Also used by the start screen.
   Config: data/ra.json {"user":"<your username>","key":"<web api key>"}  (or env RA_USER / RA_KEY). Keep that file private.
   Run:  node ra.js     -> writes data/users/retro-<user>.json (pick it with "Change player"). */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const DATA = path.join(__dirname, 'data');
const BASEDEF = 'https://retroachievements.org/API/';
const MEDIA = process.env.RA_MEDIA || 'https://media.retroachievements.org';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ts = s => { if (!s) return 0; const t = Date.parse(String(s).replace(' ', 'T') + 'Z'); return t ? Math.floor(t / 1000) : 0; };
const { share } = require('./fill.js');
const tier = p => p >= 25 ? 'Gold' : p >= 10 ? 'Silver' : 'Bronze';
const keyOf = n => 'retro-' + String(n).trim().toLowerCase();
async function build(USER, KEY, DATA, job) {
  const BASE = process.env.RA_BASE || BASEDEF;
  const say = (m, d, t) => { if (job) { job.msg = m; if (d != null) job.done = d; if (t != null) job.total = t; } };
  async function ra(ep, q) {
    const u = new URL(BASE + ep + '.php'); for (const [k, v] of Object.entries({ ...q, y: KEY })) u.searchParams.set(k, v);
    let waited = 0;
    for (let a = 0; a < 12; a++) {
      let r; try { r = await fetch(u); } catch (e) { if (a < 3) { await sleep(3000 * (a + 1)); continue; } throw new Error('Could not reach retroachievements.org.'); }
      if (r.status === 429 || r.status === 503) { // rate limited: wait as long as asked (or longer each time), then carry on
        const ra2 = Number(r.headers.get('retry-after')), w = Math.min(60000, ra2 > 0 ? ra2 * 1000 : 5000 * 2 ** Math.min(a, 4));
        if (waited + w > 300000) break; waited += w; const m0 = job ? job.msg : ''; say('RetroAchievements is busy, waiting ' + Math.round(w / 1000) + 's…'); await sleep(w); say(m0); continue; }
      if (r.status === 401 || r.status === 403) throw new Error('RetroAchievements rejected the key. Check it under Settings > Applications.');
      if (!r.ok) throw new Error('RetroAchievements error ' + r.status);
      return r.json();
    }
    throw new Error('RetroAchievements is still rate limiting after 5 minutes. Try again later; games already downloaded are kept.');
  }
  say('Reading RetroAchievements list…');
  const done = await ra('API_GetUserCompletedGames', { u: USER });
  const seen = new Map();
  for (const g of done) if (!seen.has(g.GameID) || g.HardcoreMode === 0) seen.set(g.GameID, g);
  const list = [...seen.values()].filter(g => g.NumAwarded || g.NumAwardedHardcore);
  const games = []; let n = 0;
  const CD = path.join(DATA, 'cache', 'ra', keyOf(USER)); fs.mkdirSync(CD, { recursive: true }); // one file per game, reused while your progress in it is unchanged
  for (const g of list) {
    say('RetroAchievements: ' + g.Title, n, list.length);
    const cf = path.join(CD, g.GameID + '.json'), stamp = (g.NumAwarded || 0) + '/' + (g.NumAwardedHardcore || 0) + '/' + (g.MaxPossible || 0);
    let d = null; try { const c = JSON.parse(fs.readFileSync(cf, 'utf8')); if (c.stamp === stamp) d = c.d; } catch {}
    const fresh = !d; if (fresh) { d = await ra('API_GetGameInfoAndUserProgress', { g: g.GameID, u: USER, a: 1 }); try { fs.writeFileSync(cf, JSON.stringify({ stamp, d })); } catch {} }
    const ach = Object.values(d.Achievements || {}).sort((a, b) => (a.DisplayOrder || 0) - (b.DisplayOrder || 0));
    const rows = ach.map(a => ({ n: a.Title, t: tier(a.Points || 0), set: 'Base game', goal: a.Description || '', earned: ts(a.DateEarnedHardcore || a.DateEarned), rate: share(a, d.NumDistinctPlayers), art: a.BadgeName ? MEDIA + '/Badge/' + a.BadgeName + '.png' : undefined }));
    if (rows.length && rows.every(r => r.earned)) rows.unshift({ n: 'Mastered', t: 'Platinum', set: 'Base game', goal: 'Earn every achievement.', earned: Math.max(...rows.map(r => r.earned)) });
    games.push({ id: crypto.createHash('sha1').update('ra' + g.GameID).digest('hex').slice(0, 8), title: d.Title || g.Title, platform: d.ConsoleName || g.ConsoleName || 'Retro', facts: { plat: d.ConsoleName || g.ConsoleName }, trophies: rows, art: [{ m: 1 }], cover: d.ImageBoxArt ? MEDIA + d.ImageBoxArt : undefined });
    n++; if (fresh) await sleep(400);
  }
  const plats = games.filter(g => g.trophies[0] && g.trophies[0].t === 'Platinum').map(g => ({ title: g.title, platform: g.platform, last: g.trophies[0].earned }));
  fs.mkdirSync(path.join(DATA, 'users'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'users', keyOf(USER) + '.json'), JSON.stringify({ retro: true, player: USER + ' (RetroAchievements)', games, platinums: plats, built: Date.now() }));
  if (job) { job.state = 'done'; job.msg = 'Done'; job.done = job.total = list.length; }
  return keyOf(USER);
}
module.exports = { build, keyOf };
if (require.main === module) {
  let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(path.join(DATA, 'ra.json'), 'utf8')); } catch {}
  const U = process.env.RA_USER || cfg.user, K = process.env.RA_KEY || cfg.key;
  if (!U || !K) { console.error('Put {"user":"...","key":"..."} in data/ra.json, or use the start screen.'); process.exit(1); }
  const job = { msg: '' }; const t = setInterval(() => console.log(job.msg), 2000);
  build(U, K, DATA, job).then(k => { clearInterval(t); console.log('wrote data/users/' + k + '.json'); }).catch(e => { clearInterval(t); console.error(e.message); process.exit(1); });
}
