'use strict';
// Version 2 of the museum: lays the ring out for whatever collection it gets, as sorted by ring-sort.js. Gives { plan, said }.
// (By hand: node tools/one/ring.js in the Godot folder.)
// Nobody draws it. The courtyard is the same for everybody. Rooms fill the ring from the Great Hall towards the last piece opposite, on both sides
// and on two floors; a theme's rooms stand next to and above each other, like a slice of the ring. More rooms begin another ring outside.
// The east and west ends of the garden paths, and from the second ring on the north too, are stair halls, in line in all rings.
// Angles: sin/cos on (x, z), 0 = towards the last piece, with the great window (+z).
module.exports = d => {
const said = [], console = { log: (...a) => said.push(a.join(' ')) };
const C = 175, WALK = 7, PITCH = 35.8, FH = 12.4, GROUND = -1.5, HALL = 22, GATE = 10, AVENUE = 12.45, NAVE = 9.2, BACK = C + 41, R1 = 14.5, R0 = 9, H = 8.4, DOOR = 2.6;
const WHOLE = true;      // for the time being the first ring is always complete: what is not earned yet stands as empty rooms, so the history hall is open to everybody
const PI = Math.PI, TAU = 2 * PI, edge = k => C + WALK + PITCH * k, mid = k => edge(k) + PITCH / 2;
const clear = rho => 2 * Math.asin((DOOR + 0.5) / rho);      // what the doors at the ends of a piece of wall take from it

// ---- how the things of a room share out its walls, piece by piece between the doors
let tools;
function deal(c, rho, caps) {
  const { angle, items, GAP, done } = tools, all = items(c), size = b => angle(b, rho) + (b.games ? 0.25 : GAP) / rho;
  const fin = b => !b.games && done && done.has(b.game) ? 1 : 0;
  const orders = [all, all.slice().sort((p, q) => size(q) - size(p)), all.slice().sort((p, q) => fin(q) - fin(p) || size(q) - size(p))];
  for (const list of orders) for (const pick of [(p, q) => q - p, (p, q) => p - q]) {
    const out = caps.map(() => []), left = caps.map(x => x - GAP / rho);
    if (list.every(b => { const i = left.map((_, i) => i).filter(i => left[i] >= size(b)).sort((p, q) => pick(left[p], left[q]))[0]; if (i === undefined) return false; out[i].push(b); left[i] -= size(b); return true; })) return out;
  }
  return null;
}
const lib = require('./ring-rooms.js')(d, t => {
  tools = t;      // a door to each neighbour
  return { share: null, need: c => { for (let rho = R0; rho <= R1 + 1e-6; rho += 0.25) if (deal(c, rho, [PI, 2.81].map(x => x - clear(rho)))) return rho; return 0; } };
});
const { themes, done, won, mouth, angle } = lib; tools.done = done;
const airy = r => !!deal(r, R1, [PI, 1.47, 1.34].map(x => x - clear(R1)));      // room for a third door, to the courtyard

// ---- the places: per side the columns in the order in which they fill
const cols = { 1: [], '-1': [] }, north = [];
function more(k) {
  const half = PITCH / 2 / mid(k), from = k ? PI - half : PI - Math.asin(HALL / C), to = Math.asin(k ? AVENUE / edge(k) : GATE / C);
  const cut = (p, q, spoke) => { const n = spoke ? 1 : Math.floor((p - q) * mid(k) / PITCH + 1e-6); return Array.from({ length: n }, (_, i) => [p - (p - q) * i / n, p - (p - q) * (i + 1) / n, spoke]); };
  const list = [...cut(from, PI / 2 + half), ...cut(PI / 2 + half, PI / 2 - half, true), ...cut(PI / 2 - half, to)];
  for (const s of [1, -1]) list.forEach(([p, q, spoke], c) => cols[s].push({ k, s, c, p, q, spoke: !!spoke, rooms: [null, null], last: c === list.length - 1 }));
  north.push(k ? { k, s: 0, c: -1, p: PI + half, q: PI - half, spoke: true, rooms: [null, null] } : null);
}
let K = 0; more(K++);
const state = { 1: { next: 0, holes: [], load: 0 }, '-1': { next: 0, holes: [], load: 0 } };
const column = s => {
  const st = state[s];
  for (;;) { while (st.next >= cols[s].length) more(K++); const col = cols[s][st.next++]; if (!col.spoke) return col; }
};
// which themes go to which side: as even as it gets
let even = null; const total = themes.reduce((n, t) => n + t.rooms.length, 0);
for (let m = 0; m < 1 << (themes.length - 1); m++) { const n = themes.reduce((n, t, i) => n + (m >> i & 1 ? 0 : t.rooms.length), 0), turns = themes.reduce((n, _, i) => n + (i && (m >> i & 1) === (m >> (i - 1) & 1) ? 1 : 0), 0), cost = Math.abs(2 * n - total) + turns * 0.1 + (n * 2 < total ? 0.05 : 0); if (!even || cost < even.cost) even = { cost, m }; }
const side = new Map(themes.map((t, i) => [t, even.m >> i & 1 ? -1 : 1]));
for (const t of themes) {
  const s = side.get(t), st = state[s]; st.load += t.rooms.length;
  const pair = t.pair || [], rest = t.rooms.filter(r => !pair.includes(r));
  const single = r => { if (st.holes.length) { st.holes.shift().rooms[1] = r; return; } const col = column(s); col.rooms[0] = r; st.holes.push(col); };
  while (st.holes.length && rest.length) single(rest.shift());
  if (pair.length) { const col = column(s); col.rooms = [{ ...pair[0], tall: 'low' }, { ...pair[1], tall: 'up' }]; }
  rest.forEach(single);
}
// the gift shop (owner's wish, 31 December 2026) is one of the rooms, on the ground, and always the last on its side: next to the history hall as long as
// there is a place for it in the first ring, else behind the last games of the ring that is being filled
{ const shop = { wing: 'shop', name: 'The Gift Shop', big: [], few: [], shop: true }, sides = state[1].next <= state[-1].next ? [1, -1] : [-1, 1];
  const below = col => { if (col.rooms[0]) { col.rooms = [shop, col.rooms[0]]; for (const s of sides) state[s].holes = state[s].holes.filter(o => o !== col); } else col.rooms[0] = shop; };
  const ends = sides.map(s => cols[s].find(o => !o.k && o.last)).filter(o => !o.rooms[1]);
  if (ends.length) below(ends[0]); else { const s = sides[0], last = cols[s][state[s].next - 1]; below(last && last.rooms[0] && !last.rooms[1] && !last.spoke ? last : column(s)); } }
// what stays open between others is for the games to come; at the end of a side the next room is simply not there yet
for (const s of [1, -1]) for (const col of state[s].holes) if (cols[s].indexOf(col) < state[s].next - 1) {
  const low = col.rooms[0]; col.rooms[1] = { wing: low.wing, name: 'Room to grow', title: '', big: [], few: [], spare: true };
}
// on the ground floor of the first ring rooms have a door to the courtyard, if their walls have a place for it: the fuller one goes upstairs
for (const s of [1, -1]) for (const col of cols[s]) if (!col.k && col.rooms[0]) {
  const [p, q] = col.rooms; if (!p.tall && !p.spare && !p.shop && !airy(p) && q && !q.spare && airy(q)) col.rooms = [q, p];
  col.shut = !airy(col.rooms[0]);
}
if (WHOLE) for (const s of [1, -1]) { let wing = themes.length ? themes[0].key : 'mind'; for (const col of cols[s]) if (!col.k && !col.spoke) { if (col.rooms[0]) wing = col.rooms[0].wing;
  for (const f of [0, 1]) if (!col.rooms[f]) col.rooms[f] = { wing, name: 'Room to grow', title: '', big: [], few: [], spare: true }; } }
// the stair halls that are reached
const stair = (col, name) => { const t = name + (col.k ? ', ring ' + (col.k + 1) : ''); col.rooms = ['low', 'up'].map(tall => ({ wing: 'porch', name: t, big: [], few: [], stair: true, tall })); };
for (const s of [1, -1]) for (let i = 0; i <= state[s].next && i < cols[s].length; i++) { const col = cols[s][i];
  if (col.spoke && (i < state[s].next || cols[s][i - 1].rooms[1])) stair(col, s > 0 ? 'The East Stairs' : 'The West Stairs');
  if (col.k && i < state[s].next && !north[col.k].rooms[0]) stair(north[col.k], 'The North Stairs'); }
for (let k = 1; k < K; k++) if (!north[k].rooms[0]) stair(north[k], 'The North Stairs');
// those of the first ring stand from the first day, if need be by themselves: they are also ways down to the arena
for (const s of [1, -1]) { const col = cols[s].find(o => !o.k && o.spoke); if (!col.rooms[0]) stair(col, s > 0 ? 'The East Stairs' : 'The West Stairs'); }

// ---- where everything goes
const all = [...north.filter(Boolean), ...cols[1], ...cols[-1]], rooms = [];
const at = (k, a) => [Math.sin(a) * mid(k), Math.cos(a) * mid(k)];
for (const col of all) {
  col.a = (col.s || 1) * (col.p + col.q) / 2;
  [col.x, col.z] = at(col.k, col.a);
  col.rooms = col.rooms.map((r, floor) => {
    if (!r) return -1;
    const room = { id: rooms.length, wing: r.wing, also: r.also || [], name: r.name, part: r.part || 0, parts: r.parts || 1, title: r.title || r.name, spare: !!r.spare, stair: !!r.stair, shop: !!r.shop, floor, k: col.k, side: col.s, c: col.c,
      all: !r.spare && !r.stair && !r.shop && [...r.big.map(b => b.game), ...r.few].every(g => done.has(g)), x: +col.x.toFixed(3), z: +col.z.toFixed(3), y: floor ? FH : GROUND, rho: R1, H, rise: floor ? R1 * 0.52 : 3.3, alcoves: [], cases: [], doors: [], from: r };
    if (r.tall) { room.tall = r.tall; room.face = +(col.a + PI).toFixed(4); if (floor) { room.pair = room.id - 1; rooms[room.id - 1].pair = room.id; } else room.H = FH - GROUND - 0.6; }
    rooms.push(room); return room.id;
  });
}
// the history hall opposite the Great Hall goes through every ring that is closed, from the courtyard outwards; there is a door to it on both sides
let through = 0; while (through < K && all.filter(o => o.k === through).every(o => o.rooms.every(i => i >= 0))) through++;
const find = (k, s, c) => c < 0 && k > 0 ? north[k] : cols[s].find(o => o.k === k && o.c === c);
for (const col of all) col.rooms.forEach((id, f) => {
  if (id < 0) return;
  const r = rooms[id], door = (a, to, long, more = {}) => r.doors.push({ a: +a.toFixed(4), hw: DOOR, to, long: +long.toFixed(3), other: 0, mine: true, ...more });
  const next = (o, bound) => {      // to another place; `bound`: the angle where the two meet
    const to = o.rooms[f], a = Math.atan2(o.x - col.x, o.z - col.z), far = Math.hypot(o.x - col.x, o.z - col.z);
    if (to >= 0) door(a, to, far, { other: R1, mine: id < to });
    else if (bound !== undefined) door(a, -3, far * Math.abs(col.p - bound) / (Math.abs(col.p - bound) + Math.abs(bound - (o.p + o.q) / 2) || 1), {});
  };
  if (col.k === 0 && f === 0 && !col.shut) door(col.a + PI, -4, mid(0) - edge(0));
  if (col.c < 0) {
    for (const s of [1, -1]) next(cols[s].find(o => o.k === col.k && o.c === 0), 0);
    if (col.k > 1) next(north[col.k - 1]); else if (!f) door(0, -1, Math.abs(col.z) - BACK, { drop: -GROUND });   // the Great Hall has no upper floor
  } else {
    if (col.c === 0 && col.k === 0) { if (!f) door(col.s > 0 ? -PI / 2 : PI / 2, -1, Math.abs(col.x) - HALL + 0.5, { drop: -GROUND }); }
    else next(find(col.k, col.s, col.c - 1), 0);
    if (!col.last) next(find(col.k, col.s, col.c + 1), 0);
    else if (col.k < through && f === 0) door(-col.s * PI / 2, -5, Math.abs(col.x) - NAVE);
    if (col.spoke && col.k) next(cols[col.s].find(o => o.k === col.k - 1 && o.spoke));
  }
  if (col.spoke) { const o = col.c < 0 ? north[col.k + 1] : cols[col.s].find(o => o.k === col.k + 1 && o.spoke); if (o && o.rooms[f] >= 0) next(o); }
});
for (const r of rooms) for (const o of r.doors) if (o.to === -3) o.long = +(mid(r.k) * Math.sin((d => (d.p - d.q) / 2)(all.find(col => col.rooms.includes(r.id))))).toFixed(3);      // to the end of its own place
// ---- what stands along the walls
const finished = d.games.flatMap(g => g.copies.map((c, i) => ({ game: g.id, copy: i, full: c.full, when: Math.max(0, ...c.trophies.map(t => +t.e || 0).filter(e => e > 1e8)) }))).filter(x => x.full).sort((p, q) => p.when - q.when).map(({ game, copy, when }) => ({ game, copy, when }));
const proud = [...new Set([...finished.map(x => x.game).reverse(), ...d.games.slice().sort((p, q) => won(q) - won(p)).map(g => g.id)])]; let hung = 0;
for (const r of rooms) {
  const doors = r.doors.map(o => (o.a + 2 * TAU) % TAU).sort((p, q) => p - q), rho = r.rho;
  const arcs = doors.map((a, i) => { const b = i + 1 < doors.length ? doors[i + 1] : doors[0] + TAU; return [a + clear(rho) / 2, b - clear(rho) / 2]; });
  const c = r.from; delete r.from;
  if (r.stair) { r.frames = []; for (const [p, q] of arcs) { const n = Math.min(4, Math.floor((q - p) * rho / 3.6)); for (let i = 0; i < n; i++) r.frames.push({ a: +(p + (q - p) * (i + 0.5) / n).toFixed(4), game: proud[hung++ % proud.length] }); } continue; }
  if (r.spare || r.shop) continue;
  const lists = deal(c, rho, arcs.map(([p, q]) => q - p));
  if (!lists) { console.log('WRONG: does not fit into its place:', r.title); continue; }
  lists.forEach((list, w) => {
    const bays = list.filter(b => !b.games).sort((p, q) => done.has(q.game) - done.has(p.game) || q.r * q.parts - p.r * p.parts), cases = list.filter(b => b.games), order = [], row = [];
    bays.forEach((b, i) => i % 2 ? row.push(b) : row.unshift(b));      // the finished and the largest in the middle
    const slots = Array.from({ length: row.length + 1 }, () => []), by = slots.map((_, i) => i).sort((p, q) => Math.abs(q - row.length / 2) - Math.abs(p - row.length / 2) || p - q);
    cases.forEach((c, i) => slots[by[i % slots.length]].push(c));
    slots.forEach((l, i) => { order.push(...l); if (row[i]) order.push(row[i]); });
    const [p, q] = arcs[w], gap = (q - p - order.reduce((n, b) => n + angle(b, rho), 0)) / (order.length + 1);
    let a = p + gap;
    for (const b of order) {
      const full = angle(b, rho);
      if (b.games) r.cases.push({ a: +(a + full / 2).toFixed(4), games: b.games });
      else for (let n = 0; n < b.parts; n++) r.alcoves.push({ game: b.game, a: +(a + mouth(b.r, rho) / 2 + n * (mouth(b.r, rho) + 0.5 / rho)).toFixed(4), r: b.r, rows: b.rows, s: b.s, h: b.h, part: n, parts: b.parts });
      a += full + gap;
    }
  });
}
const slots = all.map(({ k, s, c, p, q, spoke, rooms, last }) => ({ k, s, c, p, q, spoke, rooms, last: !!last }));
const real = rooms.filter(r => !r.stair), open = slots.filter(o => !o.spoke).reduce((n, o) => n + o.rooms.filter(i => i < 0).length, 0);
const plan = { F: 2, FH: FH - GROUND, K, through, R1, PITCH, DOOR, rooms, slots, open, count: real.length, best: finished,
  wings: themes.map(t => ({ key: t.key, name: t.name, line: t.line, rooms: rooms.filter(r => r.wing === t.key && !r.spare).map(r => r.id) })) };
// ---- does it all add up?
if (rooms.reduce((n, r) => n + r.doors.filter(o => o.to === -5).length, 0) !== 2 * through) console.log('WRONG: doors to the history hall');
const shown = new Set(rooms.flatMap(r => [...r.alcoves.map(a => a.game), ...r.cases.flatMap(c => c.games)]));
for (const g of d.games) if (!shown.has(g.id)) console.log('WRONG: no place for', g.title);
for (const r of rooms) {
  const l = [...r.alcoves.map(c => [c.a, mouth(c.r, r.rho) / 2]), ...r.cases.map(c => [c.a, 0.62 / r.rho]), ...r.doors.map(o => [o.a, Math.asin((DOOR + 0.3) / r.rho)])].map(([a, h]) => [(a + 2 * TAU) % TAU, h]).sort((p, q) => p[0] - q[0]);
  l.forEach((p, i) => { const q = l[(i + 1) % l.length], e = (q[0] - p[0] + TAU) % TAU - p[1] - q[1]; if (l.length > 1 && e * r.rho < 0.12) console.log('WRONG: too close in', r.title, (e * r.rho).toFixed(2)); });
  for (const q of rooms) if (q.id > r.id && q.floor === r.floor && Math.hypot(q.x - r.x, q.z - r.z) < 2 * (R1 + 3.3)) console.log('WRONG: rooms run into each other', r.title, '/', q.title, Math.hypot(q.x - r.x, q.z - r.z).toFixed(1));
  for (const o of r.doors) if (o.to >= 0 && !rooms[o.to].doors.some(e => e.to === r.id)) console.log('WRONG: a door without another side', r.title);
}
const reach = new Set([-1]), go = [...rooms.filter(r => r.doors.some(o => o.to === -1 || o.to === -4 || o.to === -5)).map(r => r.id)];
while (go.length) { const i = go.pop(); if (reach.has(i)) continue; reach.add(i); for (const o of rooms[i].doors) if (o.to >= 0) go.push(o.to); if (rooms[i].pair !== undefined) go.push(rooms[i].pair); }
for (const r of rooms) if (!reach.has(r.id)) console.log('WRONG: nobody can get to', r.title);
console.log(`history hall through ${through} ring(s); ${d.games.length} games, ${finished.length} finished: ${real.length} rooms and ${rooms.length - real.length} stair halls in ${K} ring(s), ${open} rooms still to be earned, ${all.filter(c => c.shut).length} without a door to the courtyard`);
for (const s of [1, -1]) console.log(s > 0 ? 'east' : 'west', cols[s].filter(o => o.rooms[0] >= 0).slice(0, 40).map(o => o.rooms.map(i => i < 0 ? '-' : rooms[i].title).join(rooms[o.rooms[0]].tall ? ' ^ ' : ' / ')).join(' | '));
return { plan, said };
};
