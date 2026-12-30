// The rooms every theme needs, each as large as its games ask for; used by ring-plan.js (the ring), and in the Godot folder by tools/one/plan.js (a building with right angles).
// make({ angle, items, CASE, GAP }) says how things share out the walls of a room, and how large that room must be: { share, need }.
module.exports = (d, make) => {
const PER = 0.42, COVER = 2.1, GAP = 0.75, CASE = 1.35, MOST = 3.0;
const ORDER = ['toys', 'arcade', 'speed', 'mind', 'city', 'war', 'ages', 'lost', 'space', 'after', 'horror', 'magic'];   // from the ground up
const done = new Set(d.games.filter(g => g.copies.some(c => c.full)).map(g => g.id));   // platinum, Mythic or 100%
const won = g => g.copies.reduce((n, c) => n + c.done, 0);
const fits = r => (r < 2.95 ? 5 : 8) * Math.floor((Math.PI * r - COVER) / PER);

// ---- one game: one bay, or several side by side
function bays(g) {
  const n = won(g), parts = Math.max(1, Math.ceil(n / fits(MOST))), each = n / parts;
  let r = 1.6; while (r < MOST && fits(r) < each) r = Math.round(r * 10 + 1) / 10;
  const rows = r < 2.95 ? 5 : 8;
  return { game: g.id, r, rows, s: rows === 5 ? 2.95 : 4.3, h: rows === 5 ? 1.5 : 1.0, parts, wide: parts * 2 * r + (parts - 1) * 0.5 };
}
// ---- the rooms of every theme, each as large as its games need
// What stands on the half of a room between its two doors, at a radius: the angle everything takes there
const mouth = (r, rho) => 4 * Math.asin(r / (2 * rho));
const angle = (b, rho) => b.games ? CASE / rho : b.parts * mouth(b.r, rho) + (b.parts - 1) * 0.5 / rho;
const items = c => { const big = [...c.big.filter(b => done.has(b.game)), ...c.big.filter(b => !done.has(b.game))], cases = []; for (let i = 0; i < c.few.length; i += 2) cases.push({ games: c.few.slice(i, i + 2), r: 0.5, wide: CASE }); return [...big, ...cases]; };
const { share, need } = make({ angle, items, CASE, GAP });
const front = c => items(c).reduce((n, b) => n + (b.games ? CASE + 0.25 : b.wide + GAP), 0);
const themes = ORDER.map(k => d.wings.find(w => w.key === k)).filter(Boolean).map(w => {
  let chapters = w.rooms.map((name, i) => {
    const mine = d.games.filter(g => g.wing === w.key && g.room === i).sort((a, b) => won(b) - won(a));
    return { name, wing: w.key, big: mine.filter(g => won(g) >= 5).map(bays), few: mine.filter(g => won(g) < 5).map(g => g.id) };
  }).filter(c => c.big.length + c.few.length);
  return { key: w.key, name: w.name, line: w.line, chapters };
}).filter(t => t.chapters.length);
const join = (a, b, name) => ({ name, wing: a.wing, also: [...(a.also || []), ...(a.wing === b.wing ? [] : [b.wing])], big: [...a.big, ...b.big], few: [...a.few, ...b.few] });
for (const t of themes) {   // chapters too small for a room of their own go together
  for (let i = 0; i < t.chapters.length;) {
    const c = t.chapters[i], n = t.chapters[i + 1] || t.chapters[i - 1];
    if (n && front(c) < 30 && need({ big: [...c.big, ...n.big], few: [...c.few, ...n.few] })) {
      const at = Math.min(i, t.chapters.indexOf(n)), [p, q] = [t.chapters[at], t.chapters[at + 1]], names = p.name.split(' · ').length + q.name.split(' · ').length;
      t.chapters.splice(at, 2, join(p, q, names > 3 ? t.name : p.name + ' · ' + q.name)); i = at;
    } else i++;
  }
  if (t.chapters.length === 1) t.chapters[0].name = t.name;
}
for (let i = 0; i + 1 < themes.length;) {   // and so do themes, in a small museum
  const a = themes[i], b = themes[i + 1], load = t => t.chapters.reduce((n, c) => n + front(c), 0) / 2;
  if (load(a) < 12 && load(b) < 12 && load(a) + load(b) < 30 && a.name.split(' · ').length < 3) {
    const all = [...a.chapters, ...b.chapters].reduce((p, q) => join(p, q, a.name + ' · ' + b.name));
    themes.splice(i, 2, { key: a.key, name: a.name + ' · ' + b.name, line: a.line, chapters: [all] });
  } else i++;
}
// A series that needs several rooms: the finished games go together, so that one walks into a room full of platinums.
// What does not fit there begins the next room, which the others then fill up.
function split(c) {
  if (need(c)) return [{ ...c, parts: 1, rho: need(c) }];
  const pure = [], few = c.few.filter(g => done.has(g)), rest = { big: c.big.filter(b => !done.has(b.game)), few: c.few.filter(g => !done.has(g)) };
  for (const [kind, one] of [...c.big.filter(b => done.has(b.game)).map(b => ['big', b]), ...few.map(g => ['few', g])]) {
    const into = pure.find(p => need({ ...p, [kind]: [...p[kind], one] }));
    if (into) into[kind].push(one); else pure.push({ big: [], few: [], [kind]: [one] });
  }
  const size = p => p.big.length + p.few.length;
  const seed = pure.length && (pure.length > 1 || size(pure[0]) < 6) ? pure.pop() : { big: [], few: [] };
  for (let m = 1; ; m++) {
    const out = Array.from({ length: m }, (_, i) => i ? { big: [], few: [] } : { big: seed.big.slice(), few: seed.few.slice() });
    for (const b of rest.big) out.reduce((p, q) => front(q) < front(p) ? q : p).big.push(b);
    rest.few.forEach(g => out.reduce((p, q) => front(q) < front(p) ? q : p).few.push(g));
    if (!out.every(need)) continue;
    const all = [...pure, ...out.filter(size)];
    return all.map((r, i) => ({ ...c, ...r, part: i + 1, parts: all.length, rho: need(r),
      title: i < pure.length ? c.name + ', completed' + (pure.length > 1 ? ' ' + (i + 1) : '') : pure.length ? c.name + ', more' + (all.length - pure.length > 1 ? ' ' + (i - pure.length + 1) : '') : c.name + ' ' + (i + 1) }));
  }
}
for (const t of themes) {
  const sets = t.chapters.map(split), finished = r => r.big.filter(b => done.has(b.game)).length;
  t.pair = sets.filter(s => s.length > 1).sort((p, q) => finished(q[0]) - finished(p[0]))[0];   // two storeys high, if there is a floor above
  if (t.pair) t.pair = t.pair.slice(0, 2);
  t.rooms = sets.flat();
}
return { themes, done, won, mouth, angle, items, front, share, need, CASE, GAP };
};
