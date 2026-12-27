'use strict';
// Builds a museum library from Sony's own PSN trophy API using the player's NPSSO code.
// The code is used in memory for the job only and is never written to disk.
const fs = require('fs'), path = require('path');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const BASIC = 'Basic MDk1MTUxNTktNzIzNy00MzcwLTliNDAtMzgwNmU2N2MwODkxOnVjUGprYTV0bnRCMktxc1A=';
const sleep = ms => new Promise(z => setTimeout(z, ms));
const TIER = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', platinum: 'Platinum' };

async function token(npsso) {
  const q = new URLSearchParams({ access_type: 'offline', client_id: '09515159-7237-4370-9b40-3806e67c0891', response_type: 'code', scope: 'psn:mobile.v2.core psn:clientapp', redirect_uri: 'com.scee.psxandroid.scecompcall://redirect' });
  const a = await fetch('https://ca.account.sony.com/api/authz/v3/oauth/authorize?' + q, { redirect: 'manual', headers: { cookie: 'npsso=' + npsso, 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
  const code = /[?&]code=([^&]+)/.exec(a.headers.get('location') || '')?.[1];
  if (!code) throw new Error('Sony rejected that access code. It may have expired or been copied incorrectly. Get a fresh one and try again.');
  const t = await fetch('https://ca.account.sony.com/api/authz/v3/oauth/token', {
    method: 'POST', headers: { authorization: BASIC, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, redirect_uri: 'com.scee.psxandroid.scecompcall://redirect', grant_type: 'authorization_code', token_format: 'jwt' }), signal: AbortSignal.timeout(20000)
  });
  const j = await t.json();
  if (!j.access_token) throw new Error('Sony would not issue a token. Try a fresh access code.');
  return { v: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
}

async function build(name, npsso, DATA, CACHE, job, keyOf) {
  const upd = o => Object.assign(job, o);
  upd({ state: 'running', msg: 'Signing in to PlayStation…', done: 0, total: 0 });
  let tok = await token(npsso);
  const api = async p => {
    for (let n = 0; n < 12; n++) {
      if (tok.exp < Date.now() + 120e3) tok = await token(npsso);
      let r;
      try { r = await fetch('https://m.np.playstation.com/api/trophy/v1/' + p, { headers: { authorization: 'Bearer ' + tok.v, 'accept-language': 'en-US' }, signal: AbortSignal.timeout(30000) }); }
      catch (e) { await sleep(2000 * (n + 1)); continue; }
      if (r.status === 429) {
        const w = Math.min(+r.headers.get('retry-after') || 60, 300);
        const keep = job.msg; job.waiting = true; job.msg = 'Sony is rate-limiting requests, resuming in ' + w + 's… (this is normal for big libraries)';
        await sleep(w * 1000); job.waiting = false; job.msg = keep; continue;
      }
      if (r.status === 401) { tok = await token(npsso); continue; }
      if (!r.ok) throw new Error('PSN HTTP ' + r.status);
      return r.json();
    }
    throw new Error('PSN request kept failing');
  };
  const pageAll = async (p, field) => {
    const out = []; let off = 0;
    for (;;) {
      const j = await api(p + (p.includes('?') ? '&' : '?') + 'limit=800&offset=' + off);
      out.push(...(j[field] || []));
      if (j.nextOffset == null || !(j[field] || []).length) break;
      off = j.nextOffset;
    }
    return out;
  };
  upd({ msg: 'Reading your game list…' });
  const titles = await pageAll('users/me/trophyTitles', 'trophyTitles');
  const todo = titles.filter(t => { const e = t.earnedTrophies || {}; return (e.bronze || 0) + (e.silver || 0) + (e.gold || 0) + (e.platinum || 0) > 0; });
  if (!todo.length) throw new Error('Signed in, but no earned trophies were found on this account.');
  upd({ total: todo.length, done: 0, msg: 'Downloading trophy lists (' + todo.length + ' games)…' });
  const dir = path.join(CACHE, 'psn'); fs.mkdirSync(dir, { recursive: true });
  const rd = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  const ukey = keyOf(name);
  const games = new Array(todo.length), plats = [];
  let i = 0, fails = 0;
  const worker = async () => {
    while (i < todo.length) {
      const k = i++, t = todo[k], id = t.npCommunicationId, svc = 'npServiceName=' + (t.npServiceName || 'trophy');
      try {
        const sf = path.join(dir, 'm_' + id + '.json'), uf = path.join(dir, 'u_' + ukey + '_' + id + '_' + (t.lastUpdatedDateTime || '').replace(/\W/g, '') + '.json');
        let meta = rd(sf), mine = rd(uf);
        if (!meta) { meta = await pageAll(`npCommunicationIds/${id}/trophyGroups/all/trophies?${svc}`, 'trophies'); fs.writeFileSync(sf, JSON.stringify(meta)); }
        if (!mine) { mine = await pageAll(`users/me/npCommunicationIds/${id}/trophyGroups/all/trophies?${svc}`, 'trophies'); fs.writeFileSync(uf, JSON.stringify(mine)); }
        const E = new Map(mine.map(x => [String(x.trophyId), x]));
        const rows = meta.map(m => {
          const e = E.get(String(m.trophyId)) || {};
          return { n: m.trophyName || '', t: TIER[m.trophyType] || 'Bronze', set: m.trophyGroupId === 'default' ? 'Base game' : 'DLC', goal: m.trophyDetail || '', earned: e.earned ? Math.floor(Date.parse(e.earnedDateTime) / 1000) || 1 : 0, rate: parseFloat(e.trophyEarnedRate) || 0, art: m.trophyIconUrl || '', secret: !!m.trophyHidden };
        });
        const pf = String(t.trophyTitlePlatform || '');
        const plat = pf.includes('PS5') ? 'PS5' : pf.includes('PS4') ? 'PS4' : pf.includes('PS3') ? 'PS3' : pf.includes('VITA') ? 'PS Vita' : pf.split(',')[0] || 'PS4';
        const cover = t.trophyTitleIconUrl || '';
        games[k] = { id: 'p' + id, title: t.trophyTitleName, platform: plat, facts: { plat: { PS5: 'PlayStation 5', PS4: 'PlayStation 4', PS3: 'PlayStation 3', 'PS Vita': 'PlayStation Vita' }[plat] || plat }, trophies: rows, lib: 'psn', cover };
        const pl = rows.find(x => x.t === 'Platinum' && x.earned);
        if (pl) plats.push({ title: t.trophyTitleName, platform: plat, img: cover, earned: rows.filter(x => x.earned).length, total: rows.length, last: Math.floor(Date.parse(t.lastUpdatedDateTime || 0) / 1000) || 0, pe: pl.earned });
      } catch (e) { fails++; job.lastErr = t.trophyTitleName + ': ' + e.message; }
      job.done++;
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  const ok = games.filter(Boolean);
  const got = ok.reduce((n, g) => n + g.trophies.filter(x => x.earned).length, 0);
  if (ok.length && got === 0) throw new Error('Downloaded the game lists but could not match any earned trophies. Please report this.');
  if (!ok.length) throw new Error('Every trophy download failed (' + (job.lastErr || 'unknown') + ').');
  fs.mkdirSync(path.join(DATA, 'users'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'users', ukey + '.json'), JSON.stringify({ player: name, games: ok, platinums: plats, built: Date.now() }));
  upd({ state: 'done', msg: 'Done · ' + ok.length + ' games' + (fails ? ' (' + fails + ' skipped, run again to retry)' : ''), player: name });
}
module.exports = { build };
