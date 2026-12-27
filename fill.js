'use strict';
// Museums saved by an older version miss two things that this PC already has in its downloads:
// how rare each RetroAchievements achievement is, and which consoles an Xbox game came out on.
// They are added as the museum is opened. Its file is never changed and nothing is downloaded.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const id = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8);
const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const files = d => { try { return fs.readdirSync(d).filter(f => f.endsWith('.json')).map(f => path.join(d, f)); } catch { return []; } };

/** How many in a hundred players have a RetroAchievements achievement */
const share = (a, players) => a.NumAwarded > 0 && players > 0 ? Math.min(100, Math.max(0.1, Math.round(a.NumAwarded / players * 1000) / 10)) : undefined;

/** The oldest console an Xbox game came out on, from the list of devices Xbox gives */
function xboxConsole(devices) {
  const has = d => (devices || []).includes(d);
  return has('Xbox360') ? 'Xbox 360' : has('XboxOne') ? 'Xbox One' : has('XboxSeries') ? 'Xbox Series X|S' : has('PC') || has('Win32') ? 'PC' : has('Mobile') || has('iOS') || has('Android') || has('WindowsPhone') ? 'Phone' : '';
}

function retro(lib, dir) {
  const by = new Map();
  for (const f of files(dir)) { const d = (read(f) || {}).d; if (d && d.ID) by.set(id('ra' + d.ID), d); }
  return lib.games.map(g => {
    const d = by.get(g.id); if (!d) return null;
    const list = Object.values(d.Achievements || {});
    return g.trophies.map(t => { const a = list.filter(a => a.Title === t.n && (a.Description || '') === (t.goal || '')); return a.length === 1 ? share(a[0], d.NumDistinctPlayers) : undefined; });
  });
}

function xbox(lib, dir) {
  const by = new Map();
  for (const f of files(dir)) {
    const v = (read(f) || {}).v, all = v && (v.titles || (v.content || {}).titles);
    if (Array.isArray(all)) for (const t of all) by.set(id('xbox' + t.titleId), xboxConsole(t.devices));
  }
  return lib.games.map(g => by.get(g.id) || '');
}

const kept = {}; // key -> { stamp, list }
/** Never stops a museum from opening */
function add(lib, key, DATA) {
  try {
    const kind = (key.match(/^(xbox|retro)-/) || [])[1];
    if (!kind) return lib;
    if (kind === 'xbox') for (const g of lib.games) if (g.trophies[0].n === 'Completed' && g.trophies[0].t === 'Platinum') Object.assign(g.trophies[0], { n: 'Mythic', goal: 'Unlock every original achievement of the game.' });
    if (lib.games.every(g => kind === 'xbox' ? g.facts && g.facts.console : g.trophies.some(t => +t.rate > 0))) return lib;
    const stamp = fs.statSync(path.join(DATA, 'users', key + '.json')).mtimeMs;
    if (!kept[key] || kept[key].stamp !== stamp) kept[key] = { stamp, list: kind === 'xbox' ? xbox(lib, path.join(DATA, 'cache', 'xbox')) : retro(lib, path.join(DATA, 'cache', 'ra', key)) };
    lib.games.forEach((g, i) => {
      const got = kept[key].list[i]; if (!got) return;
      if (kind === 'xbox') g.facts = { ...g.facts, console: (g.facts || {}).console || got };
      else got.forEach((r, j) => { if (r && !(+g.trophies[j].rate > 0)) g.trophies[j].rate = r; });
    });
  } catch (e) { console.log('Details not added:', e.message); }
  return lib;
}
module.exports = { add, share, xboxConsole };
