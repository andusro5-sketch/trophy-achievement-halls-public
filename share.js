'use strict';
// A museum as one file, for a friend: "Save my museum" makes it, "Load a friend's museum" takes it (menu, Friends' museums).
//   gzipped JSON { v: 1, kind: 'museum', id, name, ps, steam, xbox, retro }      each hall { games, platinums } as in creator-live.js
// It is made field by field and read field by field, because it comes from other people: games, trophies, the addresses of
// pictures on the sites the museum uses anyway, the name over the door, and nothing else. Never keys, account names or folders.
// scripts/share.gd does the same on a phone. Loaded ones lie in data/friends/, with a list, so that nobody waits for all of them.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const KINDS = ['ps', 'steam', 'xbox', 'retro'], TIERS = ['Platinum', 'Gold', 'Silver', 'Bronze'], MOST = 20e6;
const text = (v, n = 600) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n);
const list = (v, n) => Array.isArray(v) ? v.slice(0, n).filter(x => x && typeof x === 'object') : [];
const keyOf = (kind, id, sum) => (kind === 'ps' ? '' : kind + '-') + '~f-' + id + sum;
const isFriend = key => /^((steam|xbox|retro)-)?~f-[0-9a-f]{16}$/.test(String(key));
/** One hall, with only what belongs there. `ok`: may a picture come from this address? */
function hall(from, kind, ok, dates) {
  const picture = v => { const u = typeof v === 'string' && v.length < 1000 && /^https:\/\//.test(v) ? v : ''; return u && ok(u) ? u : ''; };
  const games = list(from.games, 5000).map(g => ({
    title: text(g.title, 200), platform: text(g.platform, 40), facts: { plat: text(g.platform, 40), ...(g.facts && g.facts.console ? { console: text(g.facts.console, 40) } : {}) }, cover: picture(g.cover),
    trophies: list(g.trophies, 2000).map(t => {
      const got = !!t.earned && t.earned !== '0', when = Math.floor(+t.when || +t.earned || 0);
      const o = { n: text(t.n), t: TIERS.includes(t.t) ? t.t : 'Bronze', set: text(t.set), goal: text(t.goal), art: picture(t.art), earned: got ? 1 : 0 };
      if (got && dates && when > 1e9 && when < 1e10) o.when = when;
      if (+t.rate > 0 && +t.rate <= 100) o.rate = +(+t.rate).toFixed(1);
      return o;
    }),
  })).filter(g => g.title && g.trophies.length);
  if (!dates) games.sort((a, b) => a.title < b.title ? -1 : a.title > b.title ? 1 : 0); // the order they were played in would say something, too
  games.forEach((g, i) => { g.id = kind + i; });
  return { games, platinums: list(from.platinums, 5000).map(p => ({ title: text(p.title, 200), platform: text(p.platform, 40) })) };
}
/** The file. `halls`: [{ kind, lib }] */
function make({ id, name, dates, halls }, ok) {
  const out = { v: 1, kind: 'museum', id: /^[0-9a-f]{12}$/.test(id) ? id : crypto.randomBytes(6).toString('hex'), name: text(name, 24) };
  for (const { kind, lib } of halls) if (KINDS.includes(kind) && lib && !out[kind]) { const h = hall(lib, kind, ok, dates !== false); if (h.games.length) out[kind] = h; }
  if (!KINDS.some(k => out[k])) throw new Error('There is nothing to save yet.');
  return zlib.gzipSync(JSON.stringify(out), { level: 9 });
}
function read(data, ok) {
  const no = new Error('That is not a museum file.');
  if (data.length > MOST) throw new Error('That file is too big for a museum.');
  if (data.length < 20 || data[0] !== 0x1f || data[1] !== 0x8b) throw no;
  let all; try { all = JSON.parse(zlib.gunzipSync(data, { maxOutputLength: 200e6 })); } catch { throw new Error('That file is damaged. Ask for it again.'); }
  if (!all || typeof all !== 'object' || all.kind !== 'museum') throw no;
  if (all.v !== 1) throw new Error('That museum was saved by a newer version. Update yours first.');
  const out = { v: 1, kind: 'museum', id: /^[0-9a-f]{12}$/.test(all.id) ? all.id : crypto.createHash('sha256').update(data).digest('hex').slice(0, 12), name: text(all.name, 24) };
  for (const k of KINDS) if (all[k] && typeof all[k] === 'object') { const h = hall(all[k], k, ok, true); if (h.games.length) out[k] = h; }
  if (!KINDS.some(k => out[k])) throw new Error('There are no games in that museum.');
  return out;
}
const folder = DATA => path.join(DATA, 'friends');
function friends(DATA) {
  try { const l = JSON.parse(fs.readFileSync(path.join(folder(DATA), 'list.json'), 'utf8')); return Array.isArray(l) ? l.filter(f => f && /^[0-9a-f]{12}$/.test(f.id) && fs.existsSync(path.join(folder(DATA), f.id + '.json.gz'))) : []; } catch { return []; }
}
function keep(DATA, l) { const f = path.join(folder(DATA), 'list.json'); fs.writeFileSync(f + '.new', JSON.stringify(l)); fs.renameSync(f + '.new', f); }
/** Keeps a friend's museum; a newer file from the same friend takes the place of the older one. */
function take(data, DATA, ok) {
  const m = read(data, ok), plain = JSON.stringify(m), sum = crypto.createHash('sha256').update(plain).digest('hex').slice(0, 4);
  const player = m.name || 'A friend', halls = KINDS.filter(k => m[k]).map(k => ({ key: keyOf(k, m.id, sum), player, games: m[k].games.length, earned: m[k].games.reduce((n, g) => n + g.trophies.filter(t => t.earned).length, 0), built: 0 }));
  const one = { id: m.id, name: m.name, games: halls.reduce((n, h) => n + h.games, 0), halls };
  fs.mkdirSync(folder(DATA), { recursive: true });
  const f = path.join(folder(DATA), m.id + '.json.gz');
  fs.writeFileSync(f + '.new', zlib.gzipSync(plain)); fs.renameSync(f + '.new', f);
  keep(DATA, [one, ...friends(DATA).filter(x => x.id !== m.id)]);
  kept = null;
  return one;
}
function forget(id, DATA) {
  const l = friends(DATA); if (!l.some(f => f.id === id)) return false;
  keep(DATA, l.filter(f => f.id !== id)); fs.rmSync(path.join(folder(DATA), id + '.json.gz'), { force: true }); kept = null;
  return true;
}
let kept = null; // the last one asked for: all its halls are wanted one after the other
/** One hall as the museum wants it: a fresh copy, the date in the place of `earned` */
function load(key, DATA) {
  if (!isFriend(key)) return null;
  const [, src, id] = /^(?:(steam|xbox|retro)-)?~f-([0-9a-f]{12})/.exec(key);
  try {
    if (!kept || kept.id !== id) kept = { id, m: JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(folder(DATA), id + '.json.gz')), { maxOutputLength: 200e6 })) };
    const h = kept.m[src || 'ps']; if (!h) return null;
    return require('./creator-live.js').dated(structuredClone({ player: kept.m.name || 'A friend', ...h }));
  } catch { return null; }
}
module.exports = { make, read, take, friends, forget, load, isFriend, MOST };
