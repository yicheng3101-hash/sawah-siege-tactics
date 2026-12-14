// Sawah Siege — main: game flow, input, animation, sound and screenshot staging.
// Rules live in engine.js, drawing in render.js, content in data.js.

import { MAPS, TIPS } from './data.js';
import {
  activeUnit, battleOutcome, beginRound, enemiesOf, endRound, forecast, healUnit, heroesOf,
  hurt, isFloodedTile, makeBattle, manhattan, planEnemyTurn, pushLog, reachableTiles,
  starRating, targetsFrom, threatTiles, unitAt,
} from './engine.js';
import { actionButtons, drawScene, H, tileAtPixel, tileCenter, W } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W; canvas.height = H;

const view = {
  mode: 'title', state: makeBattle(0), active: null, focus: null, cursor: { x: 1, y: 3 },
  reach: null, threat: null, targets: [], path: null, forecast: null,
  phase: 'move', busy: false, canUndo: false, floats: [], banner: null,
  hint: '', hintTitle: '', muted: false, time: 0, stars: 0, endLine: '',
  campaign: freshCampaign(), bestStars: loadBest(), tip: TIPS[0],
};
let returnMode = 'title';
let mapStartHp = null;
let moveStart = null;      // where the active hero stood before walking (for Undo)
let generation = 0;        // bumped on restart so stale animations stop
let tipIndex = 0;

function freshCampaign() {
  return { rounds: 0, defeats: 0, damageDealt: 0, damageTaken: 0, heals: 0, standing: 5, stars: 0 };
}
function loadBest() {
  try { return Number(localStorage.getItem('sawah-siege-best-stars')) || 0; } catch { return 0; }
}
function saveBest(n) {
  try { localStorage.setItem('sawah-siege-best-stars', String(n)); } catch { /* private mode */ }
}

// ---- Sound: tiny WebAudio bleeps, no audio files ---------------------------
let audio = null;
function beep(freq, dur = 0.09, type = 'sine', gain = 0.05, slide = 0) {
  if (view.muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audio.currentTime + dur);
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination);
    o.start(); o.stop(audio.currentTime + dur);
  } catch { /* audio unavailable */ }
}
const sfx = {
  select: () => beep(660, 0.06, 'triangle'),
  step: () => beep(300 + Math.random() * 80, 0.05, 'triangle', 0.025),
  hit: () => beep(180, 0.14, 'square', 0.05, -110),
  miss: () => beep(520, 0.12, 'sine', 0.04, 260),
  heal: () => { beep(740, 0.12, 'sine', 0.045); setTimeout(() => beep(990, 0.16, 'sine', 0.04), 90); },
  splash: () => beep(240, 0.3, 'sawtooth', 0.03, -160),
  fanfare: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'triangle', 0.055), i * 130)),
  doom: () => [392, 330, 262].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'triangle', 0.05), i * 190)),
};

// ---- Animation helpers ------------------------------------------------------
const sleep = ms => new Promise(r => setTimeout(r, ms));
function addFloat(unit, text, color, big = false) {
  const [x, y] = tileCenter(unit.px, unit.py);
  view.floats.push({ x, y: y - 44, text, color, big, age: 0 });
}
function showBanner(text, sub, ms = 1500) {
  view.banner = { text, sub, alpha: 1 };
  const gen = generation;
  setTimeout(() => { if (gen === generation && view.banner && view.banner.text === text) view.banner.alpha = 0; }, ms);
}
async function slideAlong(unit, path, gen) {
  for (let i = 1; i < path.length; i++) {
    const from = { x: unit.px, y: unit.py }, to = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      if (gen !== generation) return;
      unit.px = from.x + (to.x - from.x) * s / steps;
      unit.py = from.y + (to.y - from.y) * s / steps - Math.sin(s / steps * Math.PI) * 0.12;
      await sleep(26);
    }
    unit.x = to.x; unit.y = to.y; unit.px = to.x; unit.py = to.y;
    sfx.step();
  }
}
async function lunge(unit, target, gen) {
  unit.lungeDir = [Math.sign(target.x - unit.x), Math.sign(target.y - unit.y)];
  for (const v of [0.5, 1, 0.6, 0.25, 0]) {
    if (gen !== generation) return;
    unit.lunge = v;
    await sleep(45);
  }
}

// ---- Battle flow ------------------------------------------------------------
function startCampaign() {
  generation++;
  view.campaign = freshCampaign();
  startMap(0, null);
}
function startMap(index, carryHp) {
  generation++;
  view.state = makeBattle(index, carryHp);
  mapStartHp = carryHp;
  view.mode = 'battle';
  view.floats = [];
  showBanner(view.state.map.name, view.state.map.place + ' — ' + view.state.map.objective, 2100);
  sfx.fanfare();
  nextActivation();
}
function restartMap() {
  if (view.mode !== 'battle' && view.mode !== 'defeat') return;
  generation++;
  view.state = makeBattle(view.state.mapIndex, mapStartHp);
  view.mode = 'battle';
  view.floats = [];
  showBanner(view.state.map.name, 'The defence begins again.', 1300);
  nextActivation();
}

function refreshOverlays() {
  const u = view.active;
  view.forecast = null;
  if (!u || !u.hero || view.busy) { view.reach = null; view.threat = null; view.targets = []; view.path = null; return; }
  if (view.phase === 'move') {
    view.reach = reachableTiles(view.state, u);
    view.threat = threatTiles(view.state, u, view.reach);
    view.targets = targetsFrom(view.state, u, u.x, u.y, 'attack');
    view.hintTitle = `${u.name}'s turn — move, then act`;
    view.hint = 'Blue tiles: walk there. Red tiles: strike reach. Click a ringed raider to attack at once, or click your own tile to stay.';
  } else {
    view.reach = null; view.threat = null; view.path = null;
    view.targets = view.phase === 'act' ? targetsFrom(view.state, u, u.x, u.y, 'attack')
      : targetsFrom(view.state, u, u.x, u.y, view.phase);
    view.hintTitle = view.phase === 'skill' ? u.skillName : view.phase === 'heal' ? 'Mend ally' : `${u.name} — choose an action`;
    view.hint = view.phase === 'skill' ? skillHint(u)
      : view.phase === 'heal' ? 'Click a ringed ally to mend 10 HP.'
      : view.targets.length ? 'Click a ringed raider to attack, use a skill, or Wait.'
      : 'No raider in reach. Use a skill if you have one, or Wait.';
  }
  view.canUndo = !!moveStart && view.phase !== 'move';
}
function skillHint(u) {
  return {
    dive: 'Click a raider exactly 2 tiles away: +3 damage, no counter.',
    shove: 'Click an adjacent raider to shove it 2 tiles. Walls, allies and floodwater add +4 damage.',
    volley: 'Click a raider in range: it and every raider beside it take 60% damage.',
    tongue: 'Click a raider within 3 tiles to drag it to the tile in front of Koko.',
    glow: 'Dawn Glow mends every ally within 2 tiles for 7 HP.',
  }[u.skill] || '';
}

async function nextActivation() {
  const gen = generation;
  const state = view.state;
  let u = activeUnit(state);
  if (!u) {
    const events = endRound(state);
    view.active = null; refreshOverlays();
    for (const e of events) {
      addFloat(e.unit, e.text, e.type === 'heal' ? '#7ee08a' : '#8fd8ff', e.type === 'flood');
    }
    if (events.some(e => e.type === 'flood')) {
      showBanner('🌊 THE FLOOD RISES', 'Low paddies go under. Grounded units there take 4 damage.', 1900);
      sfx.splash();
      await sleep(1200);
    } else {
      showBanner(`Round ${state.round}`, floodLine(state), 1050);
      await sleep(650);
    }
    if (gen !== generation) return;
    if (checkOutcome()) return;
    u = activeUnit(state);
    if (!u) return;
  }
  view.active = u;
  view.focus = u;
  view.cursor = { x: u.x, y: u.y };
  moveStart = null;
  if (u.hero) {
    view.phase = 'move';
    view.busy = false;
    refreshOverlays();
    sfx.select();
  } else {
    view.phase = 'act';
    view.busy = true;
    refreshOverlays();
    await sleep(420);
    if (gen !== generation) return;
    await enemyAct(u, gen);
    if (gen !== generation) return;
    finishActivation(u);
  }
}
function floodLine(state) {
  if (state.flooded) return 'The low ground is water now. Flyers and swimmers rule it.';
  const left = state.map.floodRound - state.round + 1;
  return left <= 1 ? 'The flood comes at the end of this round — marked ≈ tiles go under!'
    : `Flood in ${left} rounds. Finish it on dry ground.`;
}

function finishActivation(u) {
  u.acted = true;
  view.state.turnPtr++;
  view.busy = false;
  moveStart = null;
  if (checkOutcome()) return;
  nextActivation();
}

function checkOutcome() {
  const outcome = battleOutcome(view.state);
  if (!outcome) return false;
  const s = view.state;
  view.campaign.rounds += s.round;
  view.campaign.defeats += s.stats.defeats;
  view.campaign.damageDealt += s.stats.damageDealt;
  view.campaign.damageTaken += s.stats.damageTaken;
  view.campaign.heals += s.stats.heals;
  view.campaign.standing = heroesOf(s).length;
  view.active = null; view.reach = null; view.threat = null; view.targets = [];
  if (outcome === 'lost') {
    view.mode = 'defeat';
    view.endLine = `${s.map.name} falls to the raiders. The granary keys change claws.`;
    sfx.doom();
  } else {
    view.stars = starRating(s);
    view.campaign.stars += view.stars;
    if (s.mapIndex >= MAPS.length - 1) {
      view.mode = 'victory';
      view.stars = Math.min(3, Math.round(view.campaign.stars / MAPS.length));
      view.endLine = 'Old Mud King retreats to the deep channel. Kampung Padi keeps its harvest.';
      if (view.campaign.stars > view.bestStars) { view.bestStars = view.campaign.stars; saveBest(view.bestStars); }
    } else {
      view.mode = 'mapclear';
      view.endLine = `${s.map.name} is safe. The heroes rest, mend, and climb to the next terrace.`;
    }
    sfx.fanfare();
  }
  return true;
}

// ---- Combat -----------------------------------------------------------------
async function strike(attacker, defender, gen, opts = {}) {
  const f = forecast(view.state, attacker, defender, opts);
  await lunge(attacker, defender, gen);
  if (gen !== generation) return;
  if (Math.random() * 100 < f.hit) {
    const fell = hurt(view.state, defender, f.dmg, attacker);
    addFloat(defender, `-${f.dmg}`, defender.hero ? '#ff9a7a' : '#ffd94a', f.kills);
    pushLog(view.state, `${attacker.name} hits ${defender.name} for ${f.dmg}${fell ? ' — defeated!' : ''}.`,
      attacker.hero ? 'good' : 'bad');
    sfx.hit();
  } else {
    addFloat(defender, 'MISS', '#d8e8dc');
    pushLog(view.state, `${attacker.name} misses ${defender.name} (${f.ground}).`);
    sfx.miss();
  }
  await sleep(380);
  if (gen !== generation || !defender.alive || !attacker.alive || opts.noCounter) return;
  const back = forecast(view.state, defender, attacker);
  const [lo, hi] = defender.range;
  const d = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (d < lo || d > hi) return;
  await lunge(defender, attacker, gen);
  if (Math.random() * 100 < back.hit) {
    hurt(view.state, attacker, back.dmg, defender);
    addFloat(attacker, `-${back.dmg}`, attacker.hero ? '#ff9a7a' : '#ffd94a');
    pushLog(view.state, `${defender.name} counters ${attacker.name} for ${back.dmg}.`,
      defender.hero ? 'good' : 'bad');
    sfx.hit();
  } else {
    addFloat(attacker, 'MISS', '#d8e8dc');
    sfx.miss();
  }
  await sleep(340);
}

async function enemyAct(u, gen) {
  const plan = planEnemyTurn(view.state, u);
  view.focus = u;
  if (plan.path.length > 1) await slideAlong(u, plan.path, gen);
  if (gen !== generation) return;
  if (plan.target && plan.target.alive) await strike(u, plan.target, gen);
  else pushLog(view.state, `${u.name} advances through the ${isFloodedTile(view.state, u.x, u.y) ? 'floodwater' : 'paddies'}.`);
}

async function heroAttack(target) {
  const gen = generation, u = view.active;
  view.busy = true; refreshOverlays();
  await strike(u, target, gen);
  if (gen === generation) finishActivation(u);
}

async function heroSkill(target) {
  const gen = generation, u = view.active, state = view.state;
  view.busy = true; refreshOverlays();
  u.cooldown = 2;
  if (u.skill === 'dive') {
    pushLog(state, `${u.name} folds her wings — Sky Dive!`, 'good');
    await strike(u, target, gen, { bonus: 3, noCounter: true });
  } else if (u.skill === 'volley') {
    pushLog(state, `${u.name} looses a Monsoon Volley!`, 'good');
    const splash = enemiesOf(state).filter(e => e.id !== target.id && manhattan(e.x, e.y, target.x, target.y) === 1);
    await strike(u, target, gen, { scale: 0.6, noCounter: true });
    for (const e of splash) {
      if (!e.alive) continue;
      const f = forecast(state, u, e, { scale: 0.6 });
      hurt(state, e, f.dmg, u);
      addFloat(e, `-${f.dmg}`, '#ffd94a');
      pushLog(state, `Volley splashes ${e.name} for ${f.dmg}.`, 'good');
      await sleep(260);
    }
  } else if (u.skill === 'shove') {
    await lunge(u, target, gen);
    const dx = Math.sign(target.x - u.x), dy = Math.sign(target.y - u.y);
    let dmg = 3, note = '';
    for (let step = 0; step < 2; step++) {
      const nx = target.x + dx, ny = target.y + dy;
      const blocked = nx < 0 || ny < 0 || nx >= 12 || ny >= 8 || unitAt(state, nx, ny);
      if (blocked) { dmg += 4; note = ' — slammed into an obstacle!'; break; }
      target.x = nx; target.y = ny; target.px = nx; target.py = ny;
      sfx.step(); await sleep(160);
      if (isFloodedTile(state, nx, ny) || state.map.grid[ny][nx] === 'W') { dmg += 4; note = ' — into the water!'; sfx.splash(); break; }
    }
    hurt(state, target, dmg, u);
    addFloat(target, `-${dmg}`, '#ffd94a', dmg > 3);
    pushLog(state, `${u.name} shoves ${target.name} for ${dmg}${note}`, 'good');
    sfx.hit();
    await sleep(360);
  } else if (u.skill === 'tongue') {
    pushLog(state, `${u.name}'s tongue snaps out — Tongue Yank!`, 'good');
    sfx.miss();
    const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => ({ x: u.x + dx, y: u.y + dy }))
      .filter(p => p.x >= 0 && p.y >= 0 && p.x < 12 && p.y < 8 && !unitAt(state, p.x, p.y))
      .sort((a, b) => manhattan(a.x, a.y, target.x, target.y) - manhattan(b.x, b.y, target.x, target.y));
    if (spots.length) {
      const to = spots[0];
      await slideAlong(target, [{ x: target.x, y: target.y }, to], gen);
      if (isFloodedTile(state, to.x, to.y)) {
        hurt(state, target, 4, u);
        addFloat(target, '-4 flood', '#8fd8ff');
      }
      pushLog(state, `${target.name} is dragged in front of ${u.name}.`, 'good');
    }
    await sleep(300);
  } else if (u.skill === 'glow') {
    pushLog(state, `${u.name} opens the jar — Dawn Glow!`, 'good');
    for (const ally of heroesOf(state)) {
      if (manhattan(ally.x, ally.y, u.x, u.y) <= 2 && ally.hp < ally.maxHp) {
        const got = healUnit(state, ally, 7);
        addFloat(ally, `+${got}`, '#7ee08a');
      }
    }
    sfx.heal();
    await sleep(520);
  }
  if (gen === generation) finishActivation(u);
}

async function heroMend(target) {
  const gen = generation, u = view.active;
  view.busy = true; refreshOverlays();
  const got = healUnit(view.state, target, 10);
  addFloat(target, `+${got}`, '#7ee08a', true);
  pushLog(view.state, `${u.name} mends ${target.name} for ${got} HP.`, 'good');
  sfx.heal();
  await sleep(520);
  if (gen === generation) finishActivation(u);
}

// ---- Input ------------------------------------------------------------------
function forecastFor(target) {
  const u = view.active;
  if (!u || !target || target.hero === u.hero) return null;
  if (view.phase === 'skill') {
    if (u.skill === 'dive') return { ...forecast(view.state, u, target, { bonus: 3, noCounter: true }), attacker: u, defender: target, note: 'Sky Dive: no counterattack.' };
    if (u.skill === 'volley') return { ...forecast(view.state, u, target, { scale: 0.6, noCounter: true }), attacker: u, defender: target, note: 'Splashes raiders beside the target too.' };
    if (u.skill === 'shove') return { dmg: 3, hit: 100, counter: null, kills: target.hp <= 3, attacker: u, defender: target, note: '+4 more if the shove ends in water or a wall.' };
    if (u.skill === 'tongue') return { dmg: 0, hit: 100, counter: null, kills: false, attacker: u, defender: target, note: 'Drags the raider to the tile in front of Koko.' };
    return null;
  }
  return { ...forecast(view.state, u, target), attacker: u, defender: target };
}

async function clickTile(tile) {
  const state = view.state, u = view.active;
  if (view.mode !== 'battle' || view.busy || !u || !u.hero) return;
  const clicked = unitAt(state, tile.x, tile.y);
  if (clicked) view.focus = clicked;
  const isTarget = clicked && view.targets.some(t => t.id === clicked.id);
  if (isTarget) {
    if (view.phase === 'heal') return heroMend(clicked);
    if (view.phase === 'skill') return heroSkill(clicked);
    return heroAttack(clicked);
  }
  if (view.phase === 'move') {
    const node = view.reach && view.reach.get(tile.x + ',' + tile.y);
    if (node) {
      const gen = generation;
      moveStart = { x: u.x, y: u.y };
      view.busy = true; view.path = node.path; refreshOverlays();
      view.path = node.path;
      await slideAlong(u, node.path, gen);
      if (gen !== generation) return;
      view.busy = false;
      view.phase = 'act';
      refreshOverlays();
      sfx.select();
    }
  } else if (clicked && clicked.id === u.id) {
    view.phase = 'act'; refreshOverlays();
  }
}

function pressButton(id) {
  const u = view.active;
  if (!u || view.busy) return;
  if (id === 'wait') {
    pushLog(view.state, `${u.name} holds position.`);
    finishActivation(u);
  } else if (id === 'undo' && moveStart) {
    u.x = moveStart.x; u.y = moveStart.y; u.px = u.x; u.py = u.y;
    moveStart = null;
    view.phase = 'move';
    refreshOverlays();
    sfx.select();
  } else if (id === 'skill') {
    if (u.skill === 'glow') { heroSkill(null); return; }
    view.phase = view.phase === 'skill' ? 'act' : 'skill';
    refreshOverlays();
    sfx.select();
  } else if (id === 'heal') {
    view.phase = view.phase === 'heal' ? 'act' : 'heal';
    refreshOverlays();
    sfx.select();
  }
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return [(event.clientX - rect.left) * W / rect.width, (event.clientY - rect.top) * H / rect.height];
}

canvas.addEventListener('pointermove', event => {
  const [px, py] = canvasPos(event);
  const tile = tileAtPixel(px, py);
  if (!tile || view.mode !== 'battle') return;
  view.cursor = tile;
  const hovered = unitAt(view.state, tile.x, tile.y);
  if (hovered) view.focus = hovered;
  else if (view.active) view.focus = view.active;
  view.forecast = hovered && view.targets.some(t => t.id === hovered.id) ? forecastFor(hovered) : null;
  view.path = null;
  if (view.phase === 'move' && view.reach) {
    const node = view.reach.get(tile.x + ',' + tile.y);
    if (node && node.path.length > 1) view.path = node.path;
  }
});

function advanceFromEndCard() {
  if (view.mode === 'mapclear') {
    const carry = {};
    for (const h of view.state.units.filter(v => v.hero)) {
      carry[h.name] = h.alive ? Math.min(h.maxHp, h.hp + Math.ceil(h.maxHp * 0.4)) : Math.ceil(h.maxHp * 0.5);
    }
    startMap(view.state.mapIndex + 1, carry);
  } else if (view.mode === 'victory' || view.mode === 'defeat') {
    startCampaign();
  }
}

canvas.addEventListener('pointerdown', event => {
  const [px, py] = canvasPos(event);
  beep(0, 0.01, 'sine', 0.0001); // unlock audio on first gesture
  if (view.mode === 'title') {
    if (px > W / 2 - 190 && px < W / 2 + 190 && py > 476 && py < 540) startCampaign();
    return;
  }
  if (view.mode === 'help') { view.mode = returnMode; return; }
  if (view.mode === 'mapclear' || view.mode === 'victory' || view.mode === 'defeat') {
    if (px > W / 2 - 230 && px < W / 2 + 230 && py > 498 && py < 550) advanceFromEndCard();
    return;
  }
  for (const b of actionButtons(view)) {
    if (b.enabled && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) { pressButton(b.id); return; }
  }
  const tile = tileAtPixel(px, py);
  if (tile) { view.cursor = tile; clickTile(tile); }
});

window.addEventListener('keydown', event => {
  const k = event.key.toLowerCase();
  if (k === 'm') { view.muted = !view.muted; return; }
  if (k === 'h') {
    if (view.mode === 'help') view.mode = returnMode;
    else { returnMode = view.mode; view.mode = 'help'; view.tip = TIPS[tipIndex++ % TIPS.length]; }
    return;
  }
  if (view.mode === 'help' && (k === 'escape' || k === 'enter')) { view.mode = returnMode; return; }
  if (view.mode === 'title' && (k === 'enter' || k === ' ')) { startCampaign(); return; }
  if ((view.mode === 'mapclear' || view.mode === 'victory' || view.mode === 'defeat') && k === 'enter') {
    advanceFromEndCard();
    return;
  }
  if (k === 'r') { restartMap(); return; }
  if (view.mode !== 'battle') return;
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k]) {
    view.cursor.x = Math.max(0, Math.min(11, view.cursor.x + dirs[k][0]));
    view.cursor.y = Math.max(0, Math.min(7, view.cursor.y + dirs[k][1]));
    const hovered = unitAt(view.state, view.cursor.x, view.cursor.y);
    if (hovered) view.focus = hovered;
    view.forecast = hovered && view.targets.some(t => t.id === hovered.id) ? forecastFor(hovered) : null;
    event.preventDefault();
  } else if (k === 'enter' || k === ' ') {
    clickTile({ ...view.cursor });
    event.preventDefault();
  } else if (k === 'escape') {
    if (view.phase === 'skill' || view.phase === 'heal') { view.phase = 'act'; refreshOverlays(); }
    else pressButton('undo');
  } else if (k === 'q') pressButton('skill');
  else if (k === 'e') pressButton('wait');
});

// ---- Screenshot staging -----------------------------------------------------
// Deterministic mid-battle states reached through the URL hash, so the entry's
// screenshots are real renders of this code in honest game positions.
function place(state, name, x, y, hp) {
  const u = state.units.find(v => v.name === name);
  u.x = x; u.y = y; u.px = x; u.py = y;
  if (hp != null) u.hp = hp;
  return u;
}
function stageBattle(mapIndex, round, flooded, activeName, actedNames, logLines) {
  generation++;
  view.state = makeBattle(mapIndex);
  view.state.round = round;
  view.state.flooded = flooded;
  view.mode = 'battle';
  view.busy = false;
  view.state.log = logLines.map(([text, tone]) => ({ text, tone }));
  return view.state;
}
function activateStaged(activeName, actedNames, phase) {
  const state = view.state;
  beginRound(state);
  for (const name of actedNames) state.units.find(u => u.name === name).acted = true;
  const active = state.units.find(u => u.name === activeName);
  state.turnPtr = state.order.indexOf(active.id);
  view.active = active;
  view.focus = active;
  view.phase = phase;
  moveStart = phase === 'act' ? { x: active.x - 1, y: active.y } : null;
  refreshOverlays();
  return active;
}

function stageFromHash() {
  const hash = location.hash;
  if (hash === '#shot-cover') {
    const s = stageBattle(0, 3, false, 'Sari', [], [
      ['Aina dives on Pincer for 8 — no counter!', 'good'],
      ['Slick bites Bimo for 2 through the bamboo.', 'bad'],
      ['Koko drags Nib out of the reeds.', 'good'],
      ['Flood in 4 rounds. Finish it on dry ground.', 'info'],
    ]);
    place(s, 'Aina', 4, 2, 19); place(s, 'Bimo', 3, 4, 31); place(s, 'Sari', 5, 4, 19);
    place(s, 'Koko', 5, 6, 16); place(s, 'Lila', 2, 4, 18);
    place(s, 'Pincer', 7, 3, 13); place(s, 'Clacker', 8, 5, 21); place(s, 'Slick', 6, 1, 11);
    place(s, 'Nib', 6, 6, 16); place(s, 'Old Roof', 8, 3, 26);
    const sari = activateStaged('Sari', ['Aina', 'Koko', 'Slick', 'Nib'], 'move');
    view.cursor = { x: 7, y: 3 };
    view.forecast = forecastFor(s.units.find(u => u.name === 'Pincer'));
    view.focus = sari;
    view.path = view.reach.get('6,4')?.path || null;
  } else if (hash === '#shot-flood') {
    const s = stageBattle(1, 5, true, 'Koko', [], [
      ['The monsoon breaks — the low paddies flood!', 'bad'],
      ['Vice is caught in the flood for 4!', 'good'],
      ['Lila mends Bimo for 10 HP.', 'good'],
      ['Koko swims the flood like a road.', 'info'],
    ]);
    place(s, 'Aina', 5, 2, 15); place(s, 'Bimo', 6, 4, 24); place(s, 'Sari', 2, 2, 12);
    place(s, 'Koko', 6, 6, 20); place(s, 'Lila', 2, 3, 14);
    place(s, 'Vice', 8, 3, 9); place(s, 'Snapper', 9, 5, 18); place(s, 'Current', 7, 2, 16);
    place(s, 'Undertow', 7, 6, 7); place(s, 'Bastion', 9, 4, 22); place(s, 'Pincer II', 10, 2, 21);
    activateStaged('Koko', ['Aina', 'Current'], 'move');
    view.banner = { text: '🌊 THE FLOOD RISES', sub: 'Low paddies go under — shove raiders into the water!', alpha: 0.96 };
    view.cursor = { x: 7, y: 6 };
  } else if (hash === '#shot-boss') {
    const s = stageBattle(2, 4, false, 'Bimo', [], [
      ['Old Mud King claims the granary court!', 'bad'],
      ['Sari\'s Monsoon Volley splashes Left Claw for 4.', 'good'],
      ['Dawn Glow mends the whole line for 7.', 'good'],
      ['The flood comes at the end of this round!', 'bad'],
    ]);
    place(s, 'Aina', 6, 2, 13); place(s, 'Bimo', 8, 3, 22); place(s, 'Sari', 5, 4, 11);
    place(s, 'Koko', 6, 6, 14); place(s, 'Lila', 4, 4, 16);
    place(s, 'Old Mud King', 9, 3, 31); place(s, 'Gatehouse', 9, 5, 24);
    place(s, 'Left Claw', 8, 1, 10); place(s, 'Right Claw', 10, 5, 17);
    place(s, 'Dusk', 7, 1, 16); place(s, 'Gloam', 8, 6, 9);
    activateStaged('Bimo', ['Aina', 'Koko', 'Dusk'], 'act');
    view.cursor = { x: 9, y: 3 };
    view.forecast = forecastFor(s.units.find(u => u.name === 'Old Mud King'));
  } else if (hash === '#shot-victory') {
    const s = stageBattle(2, 6, true, 'Aina', [], [['Old Mud King is defeated!', 'good']]);
    place(s, 'Aina', 8, 2, 15); place(s, 'Bimo', 8, 4, 20); place(s, 'Sari', 6, 3, 12);
    place(s, 'Koko', 7, 6, 14); place(s, 'Lila', 5, 4, 16);
    for (const e of enemiesOf(s)) { e.alive = false; e.hp = 0; }
    view.mode = 'victory';
    view.stars = 3;
    view.endLine = 'Old Mud King retreats to the deep channel. Kampung Padi keeps its harvest.';
    view.campaign = { rounds: 15, defeats: 17, damageDealt: 214, damageTaken: 96, heals: 58, standing: 5, stars: 8 };
    view.active = null;
  }
}

// ---- Main loop ---------------------------------------------------------------
let last = performance.now();
const staged = location.hash.startsWith('#shot-');
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  view.time = staged ? 2.4 : now / 1000;
  for (const f of view.floats) f.age += dt;
  view.floats = view.floats.filter(f => f.age < 1.4);
  for (const u of view.state.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 3);
  drawScene(ctx, view);
  requestAnimationFrame(frame);
}
stageFromHash();
requestAnimationFrame(frame);
