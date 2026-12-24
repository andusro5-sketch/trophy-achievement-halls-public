'use strict';
// Real box art for a game: Steam's library covers, else the box in its English Wikipedia article.
// A cover is only taken when the name, the number and the console all fit. No cover is better than
// another game's: the museum then shows the game's own picture from the trophy list.
const crypto = require('crypto');
let get, probe, log;
const init = o => { ({ get, probe, log } = o); };

/* ---- are these two titles the same game? ---- */
// NFKC turns the single characters Ⅱ, Ⅲ and Ⅻ, which Sony uses, into II, III and XII
// The signs go first: NFKC would turn ™ into the letters TM
const norm = s => String(s).replace(/[™®©]/g, '').normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’`´]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16 };
const strict = s => norm(String(s).replace(/\s*\((?:[^)]*video game|(?:19|20)\d\d|ps[345p]|ps ?vita|hd|[^)]*(?:xbox|\bpc\b|windows)[^)]*)\)\s*$/i, '')).split(' ').map(w => ROMAN[w] || w).join(' ');
const EDITION = / (?:the )?(?:remastered|remaster|hd|hd remaster|(?:definitive|complete|special|standard|ultimate|deluxe|digital|enhanced|legacy|anniversary|premium|game of the year|goty) edition|goty|directors cut|intergrade|ps[345]|ps vita|playstation [345](?: edition)?)$/;
function loose(s) {
  let t = strict(s).replace(/^(?:the|marvels|sid meiers|tom clancys|disneys?|sega) /, ''), was;
  do { was = t; t = t.replace(EDITION, ''); } while (t !== was);
  return t;
}
// "Ratchet & Clank: A Crack in Time" and "Ratchet & Clank Future: A Crack in Time": a long subtitle settles it
const parts = s => { const m = /^(.+?)(?::| [-–])\s+(.+)$/.exec(String(s)); return m && loose(m[2]).split(' ').length >= 3 ? [loose(m[1]), loose(m[2])] : null; };
const digits = s => s.split(' ').filter(w => /^\d+$/.test(w)).join();
function subtitle(a, b) { const x = parts(a), y = parts(b); return !!x && !!y && x[1] === y[1] && x[0].split(' ')[0] === y[0].split(' ')[0] && digits(x[0]) === digits(y[0]); }
const same = (a, b) => strict(a) === strict(b) || loose(a) === loose(b) || subtitle(a, b);

// What to type into a search box: no "(PC)" and no "- Standard Edition" at the end
const typed = s => String(s).replace(/[™®©]/g, '').normalize('NFKC').replace(/\s*\([^)]*(?:xbox|\bpc\b|windows)[^)]*\)\s*$/i, '').replace(/\s*[-–:]\s*(?:standard|digital|deluxe|ultimate) edition\s*$/i, '').trim();

/* ---- consoles ---- */
// How Wikipedia names a console, and the years in which games came out for it
const CONSOLES = [[/vita/i, 'PlayStation Vita', 2011, 2021], [/ps ?5/i, 'PlayStation 5', 2019, 9999], [/ps ?4/i, 'PlayStation 4', 2013, 9999], [/ps ?3/i, 'PlayStation 3', 2005, 2017]];
// The other halls' consoles, by the names an article uses for them
const OTHERS = [[/snes/i, /Super NES|Super Nintendo|Super Famicom|SNES/], [/^nes/i, /\bNES\b|Nintendo Entertainment System|Famicom/], [/genesis|mega drive/i, /Genesis|Mega Drive/], [/pc engine|turbografx/i, /PC Engine|TurboGrafx/i], [/arcade/i, /arcade/i], [/steam|pc$/i, /Windows/], [/xbox/i, /Xbox/]];
const consoleFits = (platform, text) => {
  const mine = consolesOf(platform), o = OTHERS.find(([re]) => re.test(platform || ''));
  return mine.length ? mine.some(c => text.includes(c[1])) : o ? o[1].test(text) : !!platform && text.includes(platform);
};
const consolesOf = p => CONSOLES.filter(([re]) => re.test(p || ''));

// Pictures in printing colours (four instead of three) can't be shown by the Windows program
const usable = s => !!s && s[2] !== 4;

/* ---- Steam ---- */
async function steamHit(title, platform, exact) {
  const now = consolesOf(platform);
  if (!now.length && !/steam|xbox|pc/i.test(platform || '')) return null; // not for cartridges
  const term = typed(title).replace(/\s+[-–]\s+/g, ' '); // Steam finds nothing with a dash in it
  const r = await get('https://store.steampowered.com/api/storesearch/?term=' + encodeURIComponent(term) + '&cc=us&l=en');
  if (!r.ok) throw new Error('steam ' + r.status);
  const hits = ((await r.json()).items || []).filter(i => exact ? strict(i.name) === strict(title) : loose(i.name) === loose(title)).slice(0, 5);
  if (!hits.length) return null;
  const ask = { ids: hits.map(h => ({ appid: h.id })), context: { language: 'english', country_code: 'US' }, data_request: { include_assets: true, include_release: true } };
  const g = await get('https://api.steampowered.com/IStoreBrowseService/GetItems/v1?input_json=' + encodeURIComponent(JSON.stringify(ask)));
  if (!g.ok) throw new Error('steam items ' + g.status);
  const first = now.length ? Math.min(...now.map(c => c[2])) : 0, last = now.length ? Math.max(...now.map(c => c[3])) : 9999;
  for (const i of (await g.json()).response.store_items || []) {
    if (i.type) continue; // 0 is a game; the rest are soundtracks and add-ons
    const rel = i.release || {}, year = new Date((rel.original_release_date || rel.steam_release_date || 0) * 1000).getFullYear();
    if (year > last) continue; // a later remake with the same name, like Dead Space
    // The fixed address first: the newer ones may hold the art of a passing event
    const base = 'https://shared.akamai.steamstatic.com/store_item_assets/', a = i.assets || {};
    const files = [base + `steam/apps/${i.appid}/library_600x900.jpg`];
    for (const file of [a.library_capsule_2x, a.library_capsule]) if (file && /library_/.test(file) && a.asset_url_format) files.push(base + a.asset_url_format.replace('${FILENAME}', file).replace(/\?.*$/, '')); // "portrait.png" is a blurred filler
    let cover = null;
    for (const u of files) { const s = await probe(u); if (usable(s) && s[1] > s[0] * 1.2) { cover = u; break; } }
    return { id: i.appid, cover, old: year < first }; // old: brought to this console later, or another game with the same name
  }
  return null;
}
async function steamShots(id) {
  const d = (await (await get('https://store.steampowered.com/api/appdetails?appids=' + id + '&l=en')).json() || {})[id];
  if (!d) throw new Error('steam gave no answer');
  if (!d.success) return [];
  return [`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/library_hero.jpg`, ...(d.data.screenshots || []).slice(0, 12).map(x => x.path_full.replace(/\?.*$/, ''))];
}

/* ---- Wikipedia ---- */
// Wikipedia limits how many questions a program may ask each minute, so one question brings
// everything: the articles found, every other name they go by, and the box at their top.
const api = async q => { const u = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&action=query&prop=revisions%7Credirects&rvprop=content&rvslots=main&rvsection=0&rdlimit=max&' + q, r = await get(u); if (!r.ok) throw new Error('wikipedia ' + r.status); let d = await r.json(); if (/too-busy/.test((d.error || {}).code)) { await new Promise(z => setTimeout(z, 8000)); d = await (await get(u)).json(); } if (d.error || !(d.query || d.batchcomplete)) throw new Error('wikipedia ' + ((d.error || {}).code || 'gave no answer')); return (d.query || {}).pages || []; };
/** The box of a game's article: { name, text, files }. Null if the page is not about one game. */
function boxOf(p) {
  const rev = (p.revisions || [])[0], s = String((rev && rev.slots && rev.slots.main.content) || '').replace(/<!--[\s\S]*?-->/g, '');
  const at = s.search(/\{\{\s*Infobox (?:video ?game|VG)\s*(?:\||\n)/i);
  if (at < 0) return null;
  let end = at, deep = 0;
  for (const m of s.slice(at).matchAll(/\{\{|\}\}/g)) { deep += m[0] === '{{' ? 1 : -1; if (!deep) { end = at + m.index; break; } }
  const text = s.slice(at, end > at ? end : undefined), field = k => ((new RegExp('^\\s*\\|\\s*' + k + '[ \\t]*=[ \\t]*(.*)$', 'mi').exec(text) || [])[1] || '').trim();
  const m = /([^\[\]|{}=:<>]+\.(?:jpe?g|png|webp))/i.exec(field('image'));
  let files = [], file = '';
  if (m && !/logo|icon|wordmark|screenshot/i.test(m[1])) {
    let f = m[1].trim().replace(/&amp;/g, '&').replace(/[ _]+/g, '_'); f = f[0].toUpperCase() + f.slice(1);
    const h = crypto.createHash('md5').update(f).digest('hex');
    file = f;
    files = ['en', 'commons'].map(w => 'https://upload.wikimedia.org/wikipedia/' + w + '/' + h[0] + '/' + h.slice(0, 2) + '/' + encodeURIComponent(f));
  }
  return { name: field('title').replace(/<[^>]+>|'''?|\{\{[^}]*\}\}/g, ' ').trim(), names: field('title').split(/<br\s*\/?>/i).map(n => n.replace(/<[^>]+>|'''?/g, '').trim()), text, files, file };
}
/** The address of the box art, if it is there and has the shape of a box */
async function boxArt(box, platform) {
  const least = /snes|nintendo 64|virtual boy|arcade/i.test(platform || '') ? 0.6 : 0.85; // their boxes were wide
  for (const u of box ? box.files : []) { const s = await probe(u); if (s) return usable(s) && s[1] >= s[0] * least ? u : null; }
  if (!box || !box.file) return null;
  // Renamed since: only Wikipedia knows where it is now
  const r = await get('https://en.wikipedia.org/w/api.php?format=json&formatversion=2&action=query&redirects=1&prop=imageinfo&iiprop=url&titles=' + encodeURIComponent('File:' + box.file));
  if (!r.ok) throw new Error('wikipedia ' + r.status);
  const at = ((((await r.json()).query || {}).pages || [])[0] || {}).imageinfo, u = at && at[0] && String(at[0].url).replace(/\?.*$/, ''), s = u && await probe(u);
  return s && usable(s) && s[1] >= s[0] * least ? u : null;
}
async function wikiBox(page) {
  const box = boxOf((await api('redirects=1&titles=' + encodeURIComponent(page)))[0] || {});
  return box && { name: box.name, text: box.text, cover: await boxArt(box) };
}
// Handheld games that only came to PlayStation inside a collection: the collection's box is the one they came in
const COLLECTIONS = { 'kingdom hearts 358 2 days': 'Kingdom Hearts HD 1.5 Remix', 'kingdom hearts re coded': 'Kingdom Hearts HD 2.5 Remix', 'kingdom hearts dream drop distance': 'Kingdom Hearts HD 2.8 Final Chapter Prologue' };
// Wrong boxes that earlier versions chose for the PlayStation hall and may still have saved. None can be chosen any more
const outdated = (platform, cover) => consolesOf(platform).length > 0 && /\/(?:KingdomdaysNA|KH3D_Euro_Cover|Monopoly_(?:\(|%28)(?:2010_video_game(?:\)|%29)|1991(?:\)|%29)_Video_Game_Cover))\.jpg$/.test(cover || '');
async function wikiCover(title, platform) {
  const t = typed(title), mine = consolesOf(platform).map(c => c[1]), whole = mine.length && COLLECTIONS[norm(title)];
  if (whole) { const b = await wikiBox(whole); if (b && b.cover) return b.cover; }
  for (const q of [t + ' video game', t + ' ' + (mine[0] || String(platform || '').split('/')[0]) + ' game']) {
    const found = [];
    for (const p of await api('generator=search&gsrlimit=8&gsrsearch=' + encodeURIComponent(q))) {
      const box = !/^list of|soundtrack|\(series\)|characters|\(film\)|\(tv|season/i.test(p.title) && boxOf(p);
      if (!box || !box.files.length) continue;
      const names = [p.title, box.name, ...box.names].filter(Boolean), // "Ratchet & Clank (PS3)" leads to Tools of Destruction: a side name counts only when it needs no trimming
        also = (p.redirects || []).map(r => r.title).filter(n => !/\(/.test(n) && strict(n) === strict(title));
      if (!also.length && !names.some(n => same(n, title))) continue;
      const fits = consoleFits(platform, box.text);
      // Never on any console: an old computer game with the same name, not one that was brought over.
      // Only ever on Nintendo's: its box would show the wrong console
      if (mine.length && !fits && !/PlayStation|Xbox|Genesis|Mega Drive|Master System|arcade/i.test(box.text)) continue;
      // A new game by this name comes out every few years: without the right console it is another one
      if (!fits && loose(title) === 'monopoly') continue;
      const exact = names.some(n => strict(n) === strict(title)) ? 3 : names.some(n => same(n, title)) ? 2 : 1;
      const later = !fits && mine.length && !CONSOLES.some(c => c[2] <= Math.max(...consolesOf(platform).map(m => m[2])) && box.text.includes(c[1])) && CONSOLES.some(c => box.text.includes(c[1])); // made for a newer console only
      found.push({ box, fits, index: p.index, score: (fits ? 4 : 0) + exact - (later ? 1 : 0) });
    }
    found.sort((a, b) => b.score - a.score || a.index - b.index);
    // Once the right console's article is there, its remake is no substitute
    for (const f of found) { if (found[0].fits && !f.fits) return null; const u = await boxArt(f.box, platform); if (u) return u; }
  }
  return null;
}

/** { cover, shots, src, failed } for a game; `failed` when a site could not be reached. */
async function find(title, platform) {
  const out = { cover: null, shots: [], src: 'none', failed: false };
  const attempt = async (what, f) => { try { return await f(); } catch (e) { out.failed = true; log('covers:', what, title, e.message); return null; } };
  let hit = await attempt('steam', () => steamHit(title, platform, true));
  if (hit && hit.cover && !hit.old) { out.cover = hit.cover; out.src = 'steam'; }
  if (!out.cover) { const w = await attempt('wikipedia', () => wikiCover(title, platform)); if (w) { out.cover = w; out.src = 'wiki'; } }
  if (!out.cover && hit && hit.cover) { out.cover = hit.cover; out.src = 'steam'; }
  if (!hit) { hit = await attempt('steam', () => steamHit(title, platform, false)); if (hit && hit.cover && !out.cover) { out.cover = hit.cover; out.src = 'steam'; } }
  if (hit && !(hit.old && out.src === 'wiki')) out.shots = await attempt('steam pictures', () => steamShots(hit.id)) || [];
  return out;
}
module.exports = { init, find, wikiCover, wikiBox, outdated, same, norm, strict, loose };
