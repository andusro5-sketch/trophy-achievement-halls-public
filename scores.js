'use strict';
// The built-in Metacritic scores: what hangs on the information boards when there is no RAWG key,
// or when RAWG does not know the game. The list comes from Wikipedia (the review table of each game's
// article), never from RAWG, whose terms do not allow its data to be passed on.
// It is in creator/scores.json.gz, made by tools/scores/ (collect, wikidata, make). A copy without it simply has no built-in boards.
//   { "strict title|platform": [score, developer, first release, "" or whose score it is] }
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { strict } = require('./covers.js');
const FILE = path.join(__dirname, 'creator', 'scores.json.gz');
let list = null;
const key = g => strict(g.title) + '|' + (/vita/i.test(g.platform || '') ? 'PS Vita' : g.platform || '');
function load() { if (!list) { try { list = JSON.parse(zlib.gunzipSync(fs.readFileSync(FILE))); } catch { list = {}; } } return list; }
/** Fills in what is still missing. Marks it with "built", so that a live answer may replace it later. */
function apply(lib) {
  if (!lib || !Array.isArray(lib.games)) return lib;
  const all = { ...load(), ...(require('./creator-live.js').scores() || {}) }; // the online list may be newer
  for (const g of lib.games) {
    const f = g.facts || {}, s = f.meta ? null : all[key(g)];
    if (!s) continue;
    g.facts = { ...f, meta: s[0], dev: f.dev || s[1], rel: f.rel || s[2], built: 1 };
    if (s[3]) g.facts.of = s[3]; // "Xbox One version", "GameRankings"
  }
  return lib;
}
module.exports = { apply, key };
