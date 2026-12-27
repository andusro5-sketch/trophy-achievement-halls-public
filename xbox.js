#!/usr/bin/env node
/* Xbox -> museum snapshot via OpenXBL (xbl.io).
   Needs: your gamertag and an OpenXBL API key (xbl.io: sign in with your Microsoft account, copy the key from your profile).
   Config (optional): data/xbox.json {"gamertag":"...","key":"..."}   CLI: node xbox.js
   NOTE: written from OpenXBL's documented v2 shapes without live access; it tolerates a few shape variants and reports what it saw if it cannot read a reply. */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { xboxConsole } = require('./fill.js');
const DATA = path.join(__dirname, 'data');
const BASE = process.env.XBL_BASE || 'https://xbl.io/api/v2/';
const crypto2 = crypto;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tierOf = (pct, g) => pct != null ? (pct < 10 ? 'Gold' : pct < 30 ? 'Silver' : 'Bronze') : (g >= 50 ? 'Gold' : g >= 20 ? 'Silver' : 'Bronze');
async function build(TAG, KEY, DATAD, job) {
  const say = (m, d, t) => { if (job) { job.msg = m; if (d != null) job.done = d; if (t != null) job.total = t } };
  // everything downloaded is cached on disk (data/cache/xbox) so rebuilds and retries only fetch what is new
  const CD = path.join(DATAD, 'cache', 'xbox'); try { fs.mkdirSync(CD, { recursive: true }) } catch {}
  const cf = k => path.join(CD, crypto.createHash('sha1').update(k).digest('hex') + '.json');
  const cget = (k, maxAge) => { try { const c = JSON.parse(fs.readFileSync(cf(k), 'utf8')); return !maxAge || Date.now() - c.t < maxAge ? c : null } catch { return null } };
  const cset = (k, v, sig) => { try { fs.writeFileSync(cf(k), JSON.stringify({ t: Date.now(), sig, v })) } catch {} };
  async function xbl(ep) {
    for (let a = 0; a < 3; a++) {
      const r = await fetch(BASE + ep, { headers: { 'X-Authorization': KEY, 'Accept': 'application/json', 'Accept-Language': 'en-US' } });
      if (r.status === 429) { await sleep(3000 * (a + 1)); continue; }
      if (r.status === 401 || r.status === 403) throw new Error('OpenXBL rejected the key. Check it at xbl.io (profile page).');
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('OpenXBL error ' + r.status);
      return r.json();
    }
    throw new Error('OpenXBL is rate limiting (free keys are limited per hour). Try again later.');
  }
  const pick = (o, ...ks) => { for (const k of ks) { if (o && o[k] != null) return o[k]; if (o && o.content && o.content[k] != null) return o.content[k] } return undefined };
  say('Finding your gamertag…');
  const sk = 'search/' + TAG.toLowerCase();let s = (cget(sk) || {}).v;if (!s) { s = await xbl('search/' + encodeURIComponent(TAG)); if (s) cset(sk, s) }
  const people = pick(s, 'people') || [];
  const me = people.find(p => (p.gamertag || '').toLowerCase() === TAG.toLowerCase()) || people[0];
  if (!me || !me.xuid) throw new Error('OpenXBL could not find that gamertag.');
  const xuid = me.xuid;
  say('Reading your game list…');
  const lk = 'list/' + xuid;let all = (cget(lk, 6 * 36e5) || {}).v;if (!all) { all = await xbl('achievements/player/' + xuid); if (all) cset(lk, all) }
  const titles = (pick(all, 'titles') || []).filter(t => { const a = t.achievement || {}; return a.currentAchievements == null || a.currentAchievements > 0 });
  if (!titles.length) throw new Error('OpenXBL returned no games with achievements' + (all ? ' (saw keys: ' + Object.keys(all).join(', ') + ')' : '') + '. Check your Xbox privacy settings allow sharing game history.');
  const diag = { empty: 0 }; const games = []; let n = 0, limited = false; const queue = titles.slice();
  const one = async t => {
    const tk = 'title/' + xuid + '/' + t.titleId, sig = JSON.stringify(t.achievement || {}) + (t.lastUnlock || ''), hit = cget(tk);
    let r = hit && hit.sig === sig ? hit.v : null;
    if (!r) {
      for (const ep of ['achievements/player/' + xuid + '/' + t.titleId, 'achievements/player/' + xuid + '/title/' + t.titleId, 'achievements/x360/' + xuid + '/title/' + t.titleId]) {
        const x = await xbl(ep); const l = pick(x, 'achievements');
        if (Array.isArray(l) && l.length) { r = x; break }
        if (x && !diag.keys) diag.keys = Object.keys(x).join(', ');
      }
      if (r) cset(tk, r, sig); else diag.empty++;
    }
    const list = pick(r, 'achievements') || [];
    const rows = list.map(a => {
      const tu = (a.progression && a.progression.timeUnlocked) || a.timeUnlocked || ''; const got = typeof a.unlocked === 'boolean' ? (a.unlocked || a.unlockedOnline === true) : (/achieved/i.test(a.progressState || '') || !!(tu && !/^(0001|1601)/.test(tu)));
      const gs = Number(((a.rewards || []).find(x => /gamerscore/i.test(x.type || 'Gamerscore')) || (a.rewards || [])[0] || {}).value) || Number(a.gamerscore) || 0;
      const pct = a.rarity && a.rarity.currentPercentage != null ? Number(a.rarity.currentPercentage) : null;
      const when = got ? Math.floor(Date.parse(tu) / 1000) || 1 : 0;
      const art = (a.mediaAssets || []).find(m => m.url) ; 
      return { n: a.name, t: tierOf(pct, gs), set: 'Base game', goal: a.isSecret && !got ? 'Secret achievement' : (a.description || a.lockedDescription || ''), earned: got ? when : 0, art: art && art.url, rate: pct != null ? Math.round(pct * 10) / 10 : undefined };
    });
    if (!rows.some(x => x.earned)) return;
    // Mythic: every original achievement of the game. What came later in extras or updates doesn't count, so Xbox has to say it.
    if ((t.achievement || {}).isMythic === true || rows.every(x => x.earned)) rows.unshift({ n: 'Mythic', t: 'Platinum', set: 'Base game', goal: 'Unlock every original achievement of the game.', earned: Math.max(...rows.map(x => x.earned)) });
    games.push({ id: crypto.createHash('sha1').update('xbox' + t.titleId).digest('hex').slice(0, 8), title: t.name, platform: 'Xbox', facts: { plat: 'Xbox', console: xboxConsole(t.devices) }, trophies: rows, art: [{ m: 1 }], cover: t.displayImage });
  };
  await Promise.all(Array.from({ length: 3 }, async () => { for (let t; (t = queue.shift());) { say('Xbox: ' + t.name, n, titles.length); try { await one(t) } catch (e) { if (/rejected/i.test(e.message)) throw e; if (/rate/i.test(e.message)) { limited = true; queue.length = 0 } } n++; await sleep(300) } }));
  if (!games.length) throw new Error(limited ? 'OpenXBL is rate limiting. Nothing new could be read yet; press Build again later (what was fetched is cached).' : 'No games with unlocked achievements were found. OpenXBL listed ' + titles.length + ' games but returned no achievement lists for ' + diag.empty + (diag.keys ? ' (response keys: ' + diag.keys + ')' : ' (no response body)') + '. Tell me this message and I will adjust.');
  const plats = games.filter(g => g.trophies[0].t === 'Platinum').map(g => ({ title: g.title, platform: 'Xbox', last: g.trophies[0].earned }));
  fs.mkdirSync(path.join(DATAD, 'users'), { recursive: true });
  const key = 'xbox-' + String(TAG).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  fs.writeFileSync(path.join(DATAD, 'users', key + '.json'), JSON.stringify({ retro: true, src: 'xbox', player: me.gamertag + ' (Xbox)', games, platinums: plats, built: Date.now() }));
  if (job) { job.state = 'done'; job.msg = limited ? 'Partial: rate limit reached. Press Build again later to add the rest (downloads are cached)' : 'Done'; job.key = key; job.done = job.total = titles.length }
  return key;
}
module.exports = { build };
if (require.main === module) {
  let c = {}; try { c = JSON.parse(fs.readFileSync(path.join(DATA, 'xbox.json'), 'utf8')) } catch {}
  const T = process.env.XBOX_TAG || c.gamertag, K = process.env.XBOX_KEY || c.key;
  if (!T || !K) { console.error('Put {"gamertag":"...","key":"..."} in data/xbox.json'); process.exit(1) }
  const job = {}; const t = setInterval(() => console.log(job.msg), 2000);
  build(T, K, DATA, job).then(k => { clearInterval(t); console.log('wrote data/users/' + k + '.json') }).catch(e => { clearInterval(t); console.error(e.message); process.exit(1) });
}
