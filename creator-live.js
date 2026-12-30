'use strict';
// The newest creator's museum. The program comes with a copy (creator/), and this looks online for a
// newer one when the server starts. It only ever reads. No internet, or anything odd: the old copy stays.
//   newest.json   { file, sha256 }        the file next to it: gzipped { v, ps, steam, xbox, retro, scores }
// Whatever arrives is copied field by field, so nothing but games, achievements and scores gets through.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const FROM = process.env.CREATOR_LIVE || 'https://github.com/andusro5-sketch/trophy-museum-live/releases/download/live/';
const FILE = path.join(__dirname, 'data', 'creator-live.json.gz');
const KINDS = ['ps', 'steam', 'xbox', 'retro'], TIERS = ['Platinum', 'Gold', 'Silver', 'Bronze'];
const PICTURES = new Set(['m.exophase.com', 'steamcdn-a.akamaihd.net', 'cdn.cloudflare.steamstatic.com', 'images-eds-ssl.xboxlive.com', 'store-images.s-microsoft.com', 'media.retroachievements.org', 'image.api.playstation.com', 'psnobj.prod.dl.playstation.net']);
const MOST = 20e6;
const hash = d => crypto.createHash('sha256').update(d).digest('hex');
const text = (v, n = 600) => (typeof v === 'string' ? v : '').slice(0, n);
const list = (v, n) => Array.isArray(v) ? v.slice(0, n) : [];
const picture = v => { try { const u = new URL(v); return u.protocol === 'https:' && PICTURES.has(u.hostname) ? u.href : ''; } catch { return ''; } };
function clean(all) {
  if (!all || all.v !== 1) throw new Error('not a museum this program can read');
  const out = { v: 1 };
  for (const k of KINDS) {
    if (!all[k]) continue;
    out[k] = { player: 'The creator', games: list(all[k].games, 5000).map((g, i) => ({
      title: text(g.title, 200), platform: text(g.platform, 40), facts: { plat: text(g.platform, 40), ...(g.facts && g.facts.console ? { console: text(g.facts.console, 40) } : {}) }, cover: picture(g.cover), id: k + i,
      trophies: list(g.trophies, 2000).map(t => {
        const o = { n: text(t.n), t: TIERS.includes(t.t) ? t.t : 'Bronze', set: text(t.set), goal: text(t.goal), art: picture(t.art), earned: t.earned === 1 ? 1 : 0 };
        if (o.earned && Number.isInteger(t.when) && t.when > 1e9 && t.when < 1e10) o.when = t.when;
        if (+t.rate > 0 && +t.rate <= 100) o.rate = +t.rate;
        return o;
      }),
    })).filter(g => g.title && g.trophies.length), platinums: list(all[k].platinums, 5000).map(p => ({ title: text(p.title, 200), platform: text(p.platform, 40) })) };
  }
  if (!KINDS.some(k => out[k] && out[k].games.length)) throw new Error('an empty museum');
  out.scores = {};
  for (const [k, s] of Object.entries(all.scores || {}).slice(0, 50000)) if (Array.isArray(s) && s[0] > 0 && s[0] <= 100) out.scores[text(k, 200)] = [Math.round(s[0]), text(s[1], 100), text(s[2], 40), text(s[3], 60)];
  return out;
}
let kept = null, stamp = 0;
/** The newest copy on this PC, or null */
function newest() {
  try { const t = fs.statSync(FILE).mtimeMs; if (t !== stamp) { kept = clean(JSON.parse(zlib.gunzipSync(fs.readFileSync(FILE), { maxOutputLength: 200e6 }))); stamp = t; } } catch { kept = null; stamp = 0; }
  return kept;
}
/** In the files the date stands beside `earned`, because programs up to 2.4 know only 1 and 0 there. Here it takes its place. */
function dated(l) {
  for (const g of (l && l.games) || []) for (const t of g.trophies || []) if (t.when) { if (t.earned) t.earned = t.when; delete t.when; }
  return l;
}
/** One of its museums. A fresh copy each time, because the server fills things in. */
const museum = kind => { const n = newest(); return n && n[kind] ? dated(structuredClone(n[kind])) : null; };
const scores = () => (newest() || {}).scores || null;
async function get(name, most, seconds) {
  const r = await fetch(new URL(name, FROM), { signal: AbortSignal.timeout(seconds * 1000), headers: { 'user-agent': 'TrophyMuseum/1.0' } });
  if (!r.ok) throw new Error('answer ' + r.status);
  if (+r.headers.get('content-length') > most) throw new Error('too big');
  const d = Buffer.from(await r.arrayBuffer()); if (d.length > most) throw new Error('too big');
  return d;
}
async function look() {
  try {
    const n = JSON.parse(await get('newest.json', 1000, 10));
    if (!/^creator-[0-9a-f]{12}\.json\.gz$/.test(n.file)) throw new Error('a strange file name');
    let have = ''; try { have = hash(fs.readFileSync(FILE)); } catch {}
    if (have === n.sha256) return 'up to date';
    const d = await get(n.file, MOST, 120);
    if (hash(d) !== n.sha256) throw new Error('it arrived damaged');
    clean(JSON.parse(zlib.gunzipSync(d, { maxOutputLength: 200e6 })));
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE + '.new', d); fs.renameSync(FILE + '.new', FILE);
    return 'updated';
  } catch (e) { return 'kept the old one: ' + e.message; }
}
module.exports = { look, museum, dated, scores, clean, hash, KINDS };
