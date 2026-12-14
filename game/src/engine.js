// Sawah Siege — engine: battle state, movement, combat maths, flood and enemy AI.
// Pure logic: nothing here touches the DOM, so the same rules drive play and previews.

import { CLASSES, COLS, HEROES, MAPS, ROWS, TERRAIN } from './data.js';

let nextId = 1;

export function makeUnit(clsKey, name, x, y) {
  const c = CLASSES[clsKey];
  return {
    id: nextId++, cls: clsKey, kind: c.kind, name, title: c.name,
    hero: c.hero, boss: !!c.boss, x, y, px: x, py: y,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, move: c.move, spd: c.spd,
    range: [...c.range], fly: !!c.fly, swim: !!c.swim,
    skill: c.skill || null, skillName: c.skillName || null, cooldown: 0,
    acted: false, alive: true, flash: 0, lunge: 0, lungeDir: [0, 0], bobSeed: Math.random() * 9,
  };
}

export function makeBattle(mapIndex, carryHp) {
  const map = MAPS[mapIndex];
  const units = [];
  HEROES.forEach((h, i) => {
    const u = makeUnit(h.cls, h.name, map.heroes[i][0], map.heroes[i][1]);
    if (carryHp && carryHp[h.name] != null) u.hp = Math.max(1, Math.min(u.maxHp, carryHp[h.name]));
    units.push(u);
  });
  for (const e of map.enemies) units.push(makeUnit(e.cls, e.name, e.at[0], e.at[1]));
  const state = {
    mapIndex, map, units, round: 1, flooded: false,
    order: [], turnPtr: 0, log: [], stats: { defeats: 0, damageDealt: 0, damageTaken: 0, heals: 0 },
    over: null,
  };
  beginRound(state);
  pushLog(state, `${map.name} — ${map.objective}`);
  return state;
}

export function pushLog(state, text, tone) {
  state.log.push({ text, tone: tone || 'info' });
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const tileChar = (state, x, y) => state.map.grid[y][x];
export const isFloodedTile = (state, x, y) => state.flooded && TERRAIN[tileChar(state, x, y)].low;
export const terrainAt = (state, x, y) =>
  isFloodedTile(state, x, y) ? { ...TERRAIN.W, name: 'Flooded paddy' } : TERRAIN[tileChar(state, x, y)];
export const unitAt = (state, x, y) => state.units.find(u => u.alive && u.x === x && u.y === y) || null;
export const heroesOf = state => state.units.filter(u => u.hero && u.alive);
export const enemiesOf = state => state.units.filter(u => !u.hero && u.alive);
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

// Turn order: every living unit, fastest first; heroes win ties so the player opens.
export function beginRound(state) {
  state.order = state.units.filter(u => u.alive)
    .sort((a, b) => b.spd - a.spd || (b.hero - a.hero) || a.id - b.id)
    .map(u => u.id);
  state.turnPtr = 0;
  for (const u of state.units) u.acted = false;
}

export function activeUnit(state) {
  while (state.turnPtr < state.order.length) {
    const u = state.units.find(v => v.id === state.order[state.turnPtr]);
    if (u && u.alive && !u.acted) return u;
    state.turnPtr++;
  }
  return null;
}

// Effective attack range: ranged units standing on a terrace crest reach one tile further.
export function rangeOf(state, unit, x = unit.x, y = unit.y) {
  const [lo, hi] = unit.range;
  const crest = tileChar(state, x, y) === 'H' && hi > 1 ? 1 : 0;
  return [lo, hi + crest];
}

function enterCost(state, unit, x, y) {
  if (!inBounds(x, y)) return Infinity;
  if (unit.fly) return 1;
  const t = terrainAt(state, x, y);
  if (t.cost === Infinity) return unit.swim ? 1 : Infinity;
  return t.cost;
}

// Dijkstra over the grid. Returns a Map "x,y" -> {x, y, cost, path:[{x,y}...]}.
// Occupied tiles block passage for everyone except flyers passing overhead,
// and nobody may stop on an occupied tile.
export function reachableTiles(state, unit) {
  const best = new Map();
  const key = (x, y) => x + ',' + y;
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = enterCost(state, unit, nx, ny);
      if (!isFinite(step)) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.id !== unit.id && !(unit.fly && occ.hero !== unit.hero)) {
        if (!(unit.fly && occ.hero === unit.hero)) continue;
      }
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const prev = best.get(key(nx, ny));
      if (!prev || cost < prev.cost) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
        best.set(key(nx, ny), node);
        frontier.push(node);
      }
    }
  }
  for (const [k, node] of best) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ.id !== unit.id) best.delete(k);
  }
  return best;
}

// Every tile the unit could strike from any tile it can reach (for the red overlay),
// plus the set of enemy units it could hit this turn.
export function threatTiles(state, unit, reach) {
  const tiles = new Set();
  const targets = new Set();
  for (const node of reach.values()) {
    const [lo, hi] = rangeOf(state, unit, node.x, node.y);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = manhattan(node.x, node.y, x, y);
      if (d >= lo && d <= hi) tiles.add(x + ',' + y);
    }
  }
  for (const foe of state.units) {
    if (!foe.alive || foe.hero === unit.hero) continue;
    if (tiles.has(foe.x + ',' + foe.y)) targets.add(foe.id);
  }
  return { tiles, targets };
}

export function targetsFrom(state, unit, x, y, mode) {
  const out = [];
  let lo, hi;
  if (mode === 'skill') {
    if (unit.skill === 'dive') { lo = 2; hi = 2; }
    else if (unit.skill === 'tongue') { lo = 1; hi = 3; }
    else if (unit.skill === 'shove') { lo = 1; hi = 1; }
    else if (unit.skill === 'volley') { lo = 2; hi = rangeOf(state, unit, x, y)[1]; }
    else return out;
  } else if (mode === 'heal') { lo = 1; hi = 2; }
  else { [lo, hi] = rangeOf(state, unit, x, y); }
  for (const other of state.units) {
    if (!other.alive || other.id === unit.id) continue;
    const wantAlly = mode === 'heal';
    if (wantAlly !== (other.hero === unit.hero)) continue;
    const d = manhattan(x, y, other.x, other.y);
    if (d >= lo && d <= hi) out.push(other);
  }
  return out;
}

// Bimo's aura: heroes beside a living Buffalo Guard gain +2 DEF.
export function auraDef(state, unit) {
  if (!unit.hero) return 0;
  const bimo = state.units.find(u => u.alive && u.cls === 'buffalo' && u.id !== unit.id);
  return bimo && manhattan(bimo.x, bimo.y, unit.x, unit.y) === 1 ? 2 : 0;
}

export function forecast(state, attacker, defender, opts = {}) {
  const bonus = opts.bonus || 0;
  const ground = terrainAt(state, defender.x, defender.y);
  const hit = Math.max(35, Math.min(100, 95 - ground.evade));
  const raw = attacker.atk + bonus;
  const dmg = Math.max(1, Math.round((raw - defender.def - ground.def - auraDef(state, defender)) * (opts.scale || 1)));
  let counter = null;
  if (!opts.noCounter && defender.alive && dmg < defender.hp) {
    const [lo, hi] = rangeOf(state, defender);
    const d = manhattan(attacker.x, attacker.y, defender.x, defender.y);
    if (d >= lo && d <= hi) {
      const aGround = terrainAt(state, attacker.x, attacker.y);
      counter = {
        dmg: Math.max(1, defender.atk - attacker.def - aGround.def - auraDef(state, attacker)),
        hit: Math.max(35, Math.min(100, 95 - aGround.evade)),
      };
    }
  }
  return { dmg, hit, counter, kills: dmg >= defender.hp, ground: ground.name };
}

// Applies damage, returns true when the unit falls.
export function hurt(state, unit, amount, source) {
  unit.hp -= amount;
  unit.flash = 1;
  if (source && source.hero && !unit.hero) state.stats.damageDealt += amount;
  if (unit.hero && source && !source.hero) state.stats.damageTaken += amount;
  if (unit.hp <= 0 && unit.alive) {
    unit.hp = 0;
    unit.alive = false;
    if (!unit.hero) state.stats.defeats++;
    pushLog(state, unit.hero ? `${unit.name} is carried from the field!` : `${unit.name} is defeated!`, unit.hero ? 'bad' : 'good');
    return true;
  }
  return false;
}

export function healUnit(state, unit, amount) {
  const before = unit.hp;
  unit.hp = Math.min(unit.maxHp, unit.hp + amount);
  state.stats.heals += unit.hp - before;
  return unit.hp - before;
}

// End-of-round: hut healing, cooldowns, then the monsoon flood if its round has come.
export function endRound(state) {
  const events = [];
  for (const u of state.units) {
    if (!u.alive) continue;
    if (u.cooldown > 0) u.cooldown--;
    if (tileChar(state, u.x, u.y) === 'T' && u.hp < u.maxHp) {
      const got = healUnit(state, u, 4);
      if (got > 0) events.push({ type: 'heal', unit: u, amount: got, text: 'Hut +' + got });
    }
  }
  if (!state.flooded && state.round >= state.map.floodRound) {
    state.flooded = true;
    pushLog(state, 'The monsoon breaks — the low paddies flood!', 'bad');
    for (const u of state.units) {
      if (!u.alive || u.fly || u.swim) continue;
      if (isFloodedTile(state, u.x, u.y)) {
        events.push({ type: 'flood', unit: u, amount: 4, text: 'Flood -4' });
        hurt(state, u, 4, null);
      }
    }
  }
  state.round++;
  beginRound(state);
  return events;
}

// A map always ends: clear the raiders, lose the heroes, or run out of
// rounds — after round 14 the granary boats leave without the harvest.
export const ROUND_LIMIT = 14;
export function battleOutcome(state) {
  if (enemiesOf(state).length === 0) return 'won';
  if (heroesOf(state).length === 0) return 'lost';
  if (state.round > ROUND_LIMIT) return 'lost';
  return null;
}

// ---- Enemy AI -------------------------------------------------------------
// Scores every (reachable tile, target) pair: damage and kills are good, eating a
// counter or standing in tomorrow's flood is bad, good ground is a small bonus.
// With no target in reach it advances on the nearest hero, preferring cover.
export function planEnemyTurn(state, unit) {
  const reach = reachableTiles(state, unit);
  let best = null;
  const floodSoon = !state.flooded && state.round >= state.map.floodRound - 1;
  for (const node of reach.values()) {
    const ground = terrainAt(state, node.x, node.y);
    let score = ground.def * 1.6 + ground.evade * 0.05;
    if (floodSoon && TERRAIN[tileChar(state, node.x, node.y)].low && !unit.swim) score -= 14;
    if (state.flooded && isFloodedTile(state, node.x, node.y)) score -= 20;
    const saved = { x: unit.x, y: unit.y };
    unit.x = node.x; unit.y = node.y;
    for (const target of targetsFrom(state, unit, node.x, node.y, 'attack')) {
      const f = forecast(state, unit, target);
      let s = score + f.dmg * (f.hit / 100) * 2.2 + (f.kills ? 26 : 0);
      if (target.hp <= 8) s += 5;
      if (f.counter) s -= f.counter.dmg * (f.counter.hit / 100) * 1.5;
      if (!best || s > best.score) best = { score: s, node, target };
    }
    unit.x = saved.x; unit.y = saved.y;
  }
  if (best) return { path: best.node.path, target: best.target };
  // Advance: minimise distance to the nearest hero, keep some cover.
  let bestNode = null, bestScore = -Infinity;
  for (const node of reach.values()) {
    const nearest = Math.min(...heroesOf(state).map(h => manhattan(node.x, node.y, h.x, h.y)));
    const ground = terrainAt(state, node.x, node.y);
    let s = -nearest * 3 + ground.def * 1.2;
    if (floodSoon && TERRAIN[tileChar(state, node.x, node.y)].low && !unit.swim) s -= 14;
    if (s > bestScore) { bestScore = s; bestNode = node; }
  }
  return { path: bestNode ? bestNode.path : [{ x: unit.x, y: unit.y }], target: null };
}

// Stars for a cleared map: speed, heroes standing, flood beaten.
export function starRating(state) {
  let stars = 1;
  if (heroesOf(state).length >= 4) stars++;
  if (!state.flooded || state.round <= state.map.floodRound + 1) stars++;
  return stars;
}
