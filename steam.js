#!/usr/bin/env node
/* Steam -> museum snapshot.
   Needs: Steam Web API key (steamcommunity.com/dev/apikey) and your SteamID64 or profile name; Game details must be Public.
   Config file (optional): data/steam.json {"id":"7656...","key":"..."}   CLI: node steam.js */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const DATA = path.join(__dirname, 'data');
const API = process.env.STEAM_BASE || 'https://api.steampowered.com/';
const CDN = process.env.STEAM_CDN || 'https://cdn.cloudflare.steamstatic.com/steam/apps/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tier = p => p < 10 ? 'Gold' : p < 30 ? 'Silver' : 'Bronze';
async function get(url, tries = 3) {
  for (let a = 0; a < tries; a++) {
    const r = await fetch(url);
    if (r.status === 429) { await sleep(2000 * (a + 1)); continue; }
    if (r.status === 401 || r.status === 403) throw new Error('Steam rejected the key (or the profile is private). Check the key and that Game details are Public.');
    if (r.status === 400 || r.status === 500) return null;      // game without stats
    if (!r.ok) throw new Error('Steam error ' + r.status);
    return r.json();
  }
  throw new Error('Steam is rate limiting. Try again in a minute.');
}
const q = (ep, o) => API + ep + '?' + new URLSearchParams(o);
async function build(ID, KEY, DATAD, job) {
  const say = (m, d, t) => { if (job) { job.msg = m; if (d != null) job.done = d; if (t != null) job.total = t } };
  say('Finding your Steam profile…');
  let sid = String(ID).trim();
  const m = sid.match(/steamcommunity\.com\/(?:id|profiles)\/([^/?#]+)/); if (m) sid = m[1];
  if (!/^\d{17}$/.test(sid)) {
    const v = await get(q('ISteamUser/ResolveVanityURL/v1/', { key: KEY, vanityurl: sid }));
    if (!v || !v.response || v.response.success !== 1) throw new Error('Could not find that Steam profile name. Use the 17-digit Steam ID instead.');
    sid = v.response.steamid;
  }
  const ps = await get(q('ISteamUser/GetPlayerSummaries/v2/', { key: KEY, steamids: sid }));
  const name = (ps && ps.response && ps.response.players && ps.response.players[0] && ps.response.players[0].personaname) || sid;
  say('Reading your game list…');
  const og = await get(q('IPlayerService/GetOwnedGames/v1/', { key: KEY, steamid: sid, include_appinfo: 1, include_played_free_games: 1 }));
  const owned = ((og && og.response && og.response.games) || []).filter(g => g.playtime_forever > 0);
  if (!owned.length) throw new Error('Steam returned no games. Set Game details to Public in your Steam privacy settings.');
  owned.sort((a, b) => b.playtime_forever - a.playtime_forever);
  const games = []; let n = 0;
  const one = async g => {
    const pa = await get(q('ISteamUserStats/GetPlayerAchievements/v1/', { key: KEY, steamid: sid, appid: g.appid, l: 'english' }));
    const list = pa && pa.playerstats && pa.playerstats.achievements; if (!list || !list.length) return;
    const [sc, gp] = await Promise.all([
      get(q('ISteamUserStats/GetSchemaForGame/v2/', { key: KEY, appid: g.appid, l: 'english' })),
      get(q('ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/', { gameid: g.appid }))]);
    const icon = {}, hid = {}; for (const a of ((sc && sc.game && sc.game.availableGameStats && sc.game.availableGameStats.achievements) || [])) { icon[a.name] = a.icon; hid[a.name] = a.hidden }
    const pct = {}; for (const a of ((gp && gp.achievementpercentages && gp.achievementpercentages.achievements) || [])) pct[a.name] = Number(a.percent);
    const rows = list.map(a => ({ n: a.name || a.apiname, t: tier(pct[a.apiname] ?? 50), set: 'Base game', goal: a.description || '', earned: a.achieved ? (a.unlocktime || 1) : 0, art: icon[a.apiname], rate: pct[a.apiname] != null ? Math.round(pct[a.apiname] * 10) / 10 : undefined }));
    if (!rows.some(r => r.earned)) return;
    if (rows.every(r => r.earned)) rows.unshift({ n: 'Completed', t: 'Platinum', set: 'Base game', goal: 'Unlock every achievement.', earned: Math.max(...rows.map(r => r.earned)) });
    games.push({ id: crypto.createHash('sha1').update('steam' + g.appid).digest('hex').slice(0, 8), title: g.name, platform: 'Steam', facts: { plat: 'Steam' }, trophies: rows, art: [{ m: 1 }], cover: CDN + g.appid + '/library_600x900.jpg' });
  };
  const queue = owned.slice();
  await Promise.all(Array.from({ length: 4 }, async () => { for (let g; (g = queue.shift());) { say('Steam: ' + g.name, n, owned.length); try { await one(g) } catch (e) { if (/rejected|rate/i.test(e.message)) throw e } n++; await sleep(120) } }));
  if (!games.length) throw new Error('No games with unlocked achievements were found.');
  const plats = games.filter(g => g.trophies[0].t === 'Platinum').map(g => ({ title: g.title, platform: 'Steam', last: g.trophies[0].earned }));
  fs.mkdirSync(path.join(DATAD, 'users'), { recursive: true });
  const key = 'steam-' + sid;
  fs.writeFileSync(path.join(DATAD, 'users', key + '.json'), JSON.stringify({ retro: true, src: 'steam', player: name + ' (Steam)', games, platinums: plats, built: Date.now() }));
  if (job) { job.state = 'done'; job.msg = 'Done'; job.done = job.total = owned.length }
  return key;
}
module.exports = { build };
if (require.main === module) {
  let c = {}; try { c = JSON.parse(fs.readFileSync(path.join(DATA, 'steam.json'), 'utf8')) } catch {}
  const I = process.env.STEAM_ID || c.id, K = process.env.STEAM_KEY || c.key;
  if (!I || !K) { console.error('Put {"id":"...","key":"..."} in data/steam.json'); process.exit(1) }
  const job = {}; const t = setInterval(() => console.log(job.msg), 2000);
  build(I, K, DATA, job).then(k => { clearInterval(t); console.log('wrote data/users/' + k + '.json') }).catch(e => { clearInterval(t); console.error(e.message); process.exit(1) });
}
