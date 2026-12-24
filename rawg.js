'use strict';
// Optional metascore / developer / release-date enrichment via RAWG (https://rawg.io/apidocs, free key).
//   RAWG_KEY=xxxx node server.js
// Looks each game up once, in the background, and caches the answer in cache/rawg.json. Games that
// already have hand-made facts are left alone. Without a key nothing happens. The key is never saved.
const fs = require('fs'), path = require('path');
const KEY = process.env.RAWG_KEY || '';
const { same, strict } = require('./covers.js');
const norm = s => String(s).replace(/[™®©]/g, '').normalize('NFKC').toLowerCase().replace(/&/g, 'and').replace(/\b(remastered|definitive edition|game of the year edition|goty edition|hd|collection|the)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const PLAT = [[/vita/i, 19], [/ps3/i, 16], [/ps4/i, 18], [/ps5/i, 187], [/ps2|playstation 2/i, 15], [/psp/i, 17],
  [/^steam$/i, 4], [/^xbox$/i, 1, 186, 14], [/^nintendo 64/i, 83], [/^snes/i, 79], [/^nes/i, 49], [/^gamecube/i, 105],
  [/^game boy advance/i, 24], [/^game boy color/i, 43], [/^game boy$/i, 26], [/^genesis/i, 167]]; // the other halls; Xbox is any with achievements, so not the first one
const HOME = [19, 16, 18, 187, 15, 17]; // PlayStation: how pick() has always worked
const ids = platform => (PLAT.find(([re]) => re.test(platform || '')) || []).slice(1);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PNAME = { 19: 'PlayStation Vita', 16: 'PlayStation 3', 18: 'PlayStation 4', 187: 'PlayStation 5', 15: 'PlayStation 2', 17: 'PlayStation Portable' };
let file = null, cache = {}, dirty = 0, queue = [], running = false, done = 0, total = 0;
const old = g => norm(g.title) + '|' + (g.platform || ''); // how versions up to 1.18 saved an answer: half a name was enough
const key = g => '2|' + strict(g.title) + '|' + (g.platform || '');
const fmt = d => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || ''); return m ? (+m[3]) + ' ' + MONTHS[+m[2] - 1] + ' ' + m[1] : ''; };
function save() { if (file && dirty) { try { fs.writeFileSync(file, JSON.stringify(cache)); dirty = 0; } catch (_) {} } }
function init(CACHE) { file = path.join(CACHE, 'rawg.json'); try { cache = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { cache = {}; } }
async function api(p, q) {
  const u = new URL((process.env.RAWG_BASE || 'https://api.rawg.io/api/') + p);
  u.searchParams.set('key', KEY); for (const k in q) u.searchParams.set(k, q[k]);
  const r = await fetch(u, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'TrophyMuseum/1.0' } });
  if (r.status === 401 || r.status === 403) throw new Error('RAWG rejected the key');
  if (!r.ok) throw new Error('RAWG ' + r.status);
  return r.json();
}
// Games that RAWG calls something else, or whose name another game has as well:
// [the title, on which console, RAWG's name, the year if the name is not enough]
const KNOWN = [
  ['age of empires 2', /steam/i, 'Age of Empires II HD'],
  ['metal gear solid 2 hd', /ps3/i, 'METAL GEAR SOLID HD EDITION'], ['metal gear solid 3 hd', /ps3/i, 'METAL GEAR SOLID HD EDITION'],
  ['metal gear solid 2', /vita/i, 'METAL GEAR SOLID: HD COLLECTION PS Vita'], ['metal gear solid 3', /vita/i, 'METAL GEAR SOLID: HD COLLECTION PS Vita'],
  ['metal gear solid 4', /ps3/i, 'Metal Gear Solid 4: Guns of the Patriots'],
  ['final fantasy', /ps4/i, 'Final Fantasy (1987)'], ['final fantasy 7', /ps4/i, 'Final Fantasy VII (1997)'], ['final fantasy 7 remake', /ps[45]/i, 'Final Fantasy VII', 2020],
  ['sonic the hedgehog', /ps3/i, 'Sonic the Hedgehog (1991)'], ['god of war', /ps3/i, 'God of War I'], ['sly 1', /ps3/i, 'Sly Cooper and the Thievius Raccoonus'],
  ['crash bandicoot', /ps4/i, 'Crash Bandicoot N. Sane Trilogy'], ['until dawn', /ps5/i, 'Until Dawn (Remake)'], ['sine mora', /ps4/i, 'Sine Mora EX'],
  ['the walking dead', /ps3|vita/i, 'The Walking Dead: Season 1'], ['game of thrones', /ps[34]/i, 'Game of Thrones - A Telltale Games Series'],
  ['dragon quest 11 s echoes of an elusive age', /ps4/i, 'DRAGON QUEST XI S: Echoes of an Elusive Age - Definitive Edition'], ['the elder scrolls 5 skyrim special edition', /ps5/i, 'The Elder Scrolls V: Skyrim Special Edition'],
  ['hydrophobia', /ps3/i, 'Hydrophobia: Prophecy'], ['injustice', /ps3/i, 'Injustice: Gods Among Us'], ['need for speed most wanted', /ps3|vita/i, 'Need for Speed: Most Wanted - A Criterion Game'],
  ['payday 2 crimewave edition', /ps4/i, 'PAYDAY 2: THE CRIMEWAVE COLLECTION'], ['galak z the dimensional', /ps4/i, 'GALAK-Z'], ['lego harry potter collection years 1 4', /ps4/i, 'LEGO Harry Potter Collection'],
  ['resident evil 0', /ps4/i, 'Resident Evil 0 / Biohazard 0 HD REMASTER'], ['batman return to arkham arkham city', /ps4/i, 'Batman: Return to Arkham'], ['batman return to arkham arkham asylum', /ps4/i, 'Batman: Return to Arkham'],
  ['project highrise architects edition', /ps4/i, 'Project Highrise'], ['fall guys ultimate knockout discontinued', /ps4/i, 'Fall Guys: Ultimate Knockout']];
const FIRST = { 19: 2011, 16: 2006, 18: 2013, 187: 2020 }, LAST = { 19: 2021, 16: 2017 }; // the years in which a console got its games
const year = r => +String(r.released || '').slice(0, 4) || 0;
/** Which of RAWG's answers is this very game? Undefined if that is not sure: no board is better than another game's. */
function pick(title, platform, found) {
  const pids = ids(platform), pid = pids[0], t = strict(title), all = found.filter((r, i) => found.findIndex(q => q.id === r.id) === i);
  const known = KNOWN.find(k => k[0] === t && k[1].test(platform || ''));
  if (known) return all.find(r => r.name.toLowerCase() === known[2].toLowerCase() && (!known[3] || year(r) === known[3]));
  const mine = all.filter(r => same(r.name, title)), exact = r => strict(r.name) === t;
  const here = mine.filter(r => (r.platforms || []).some(p => pids.includes(p.platform.id)));
  if (here.length) { // the full name first, then one from the console's own time, as DOOM of 2016 on PS4
    const score = r => (exact(r) ? 2 : 0) + (year(r) >= (FIRST[pid] || 0) ? 1 : 0);
    return here.reduce((a, b) => score(b) > score(a) ? b : a);
  }
  if (!HOME.includes(pid)) return undefined;
  // Not listed for this console: only if there is no doubt, and never a game that came after its time
  let rest = mine.filter(r => r.released && year(r) <= (LAST[pid] || 9999));
  if (rest.some(exact)) rest = rest.filter(exact);
  return rest.length && rest.every(r => Math.abs(year(r) - year(rest[0])) < 2) ? rest[0] : undefined;
}
async function lookup(g) {
  const pids = ids(g.platform), pid = pids[0];
  const q = { search: g.title.replace(/[™®©]/g, ''), search_precise: 'true', page_size: '10' };
  const here = pid ? (await api('games', { ...q, platforms: pids.join(','), page_size: '6' })).results || [] : [];
  let hit = pick(g.title, g.platform, here);
  if (!hit || !(hit.platforms || []).some(p => pids.includes(p.platform.id))) hit = pick(g.title, g.platform, [...here, ...((await api('games', q)).results || [])]);
  if (!hit) return { none: 1, t: Date.now() };
  const f = PNAME[pid] && !/^playstation 2$/i.test(g.platform) ? { plat: PNAME[pid] } : {};
  if (hit.metacritic) f.meta = hit.metacritic;
  if (hit.released) f.rel = fmt(hit.released);
  try { const d = await api('games/' + hit.id, {}); const dv = (d.developers || []).map(x => x.name).slice(0, 2).join(', '); if (dv) f.dev = dv; if (d.metacritic && !f.meta) f.meta = d.metacritic; } catch (e) { if (/key/.test(e.message)) throw e; }
  return { f, n: hit.name, t: Date.now() };
}
async function run() {
  if (running) return; running = true;
  try {
    while (queue.length) {
      const g = queue.shift();
      try { cache[key(g)] = await lookup(g); dirty++; }
      catch (e) { if (/key/.test(e.message)) { console.log('RAWG:', e.message, '- stopping'); queue = []; break; } if (/429/.test(e.message)) { queue.unshift(g); await new Promise(z => setTimeout(z, 30000)); continue; } }
      done++; if (dirty >= 15) save();
      await new Promise(z => setTimeout(z, 260));
    }
  } finally { save(); running = false; if (total) console.log('RAWG: finished', done, 'lookups'); }
}
// merge cached facts into games (hand-made facts win) and queue the rest
function apply(lib) {
  if (!KEY || !lib || !Array.isArray(lib.games)) return lib;
  for (const g of lib.games) {
    if (!ids(g.platform).length || (g.facts && !g.facts.built && (g.facts.meta || g.facts.dev))) continue;
    const mine = cache[key(g)], c = mine || cache[old(g)]; // an old answer stays up until the new one is there
    if (c && c.f) {
      g.facts = { ...(g.facts && !g.facts.built ? g.facts : { plat: (g.facts || {}).plat }), ...c.f };
      if (g.facts.meta && !(g.art || []).some(a => a.m)) g.art = [{ m: 1 }, ...(g.art || [])];
    }
    if (!mine || (mine.none && Date.now() - mine.t > 30 * 864e5)) {
      if (!queue.includes(g) && !queue.some(q => key(q) === key(g))) { queue.push(g); total++; }
    }
  }
  if (queue.length) { console.log('RAWG: looking up', queue.length, 'games in the background (reload the page later to see them)'); run(); }
  return lib;
}

// Screenshots for a game that Steam does not have. Needs RAWG_KEY. RAWG has no covers, and only
// the very same title counts: half a match once put Final Fantasy IX into I, II and III.
async function art(title, platform) {
  if (!KEY) return null;
  const pid = (PLAT.find(([re]) => re.test(platform || '')) || [])[1], t0 = String(title).replace(/[™®©]/g, '').normalize('NFKC');
  for (const search of new Set([t0, t0.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Za-z])(\d)/g, '$1 $2')])) {
    const q = { search, search_precise: 'true', page_size: '10' };
    let hit = null;
    for (const w of pid ? [{ ...q, platforms: pid }, q] : [q]) {
      const rs = ((await api('games', w)).results || []).filter(r => r.background_image);
      hit = rs.find(r => strict(r.name) === strict(title)) || rs.find(r => same(r.name, title));
      if (hit) break;
    }
    if (!hit) continue;
    const shots = [hit.background_image, ...(hit.short_screenshots || []).map(x => x.image)].filter(Boolean);
    if (shots.length < 7) { try { const sj = await api('games/' + hit.id + '/screenshots', { page_size: '14' }); shots.push(...(sj.results || []).map(x => x.image).filter(Boolean)); } catch (_) {} }
    return { shots: [...new Set(shots)].slice(0, 14) };
  }
  return null;
}
const status = () => ({ on: !!KEY, queued: queue.length, done, cached: Object.keys(cache).length });
module.exports = { init, apply, status, art, pick };
