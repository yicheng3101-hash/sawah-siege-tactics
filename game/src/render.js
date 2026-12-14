// Sawah Siege — render: every pixel is drawn with canvas paths at run time.
// No images, no fonts, no network: sky, terraces, creatures and panels are all code.

import { COLS, MAPS, ROWS, TERRAIN, TIPS } from './data.js';
import { isFloodedTile, terrainAt, tileChar } from './engine.js';

export const W = 1280;
export const H = 720;
export const TILE = 72;
export const BOARD_X = 24;
export const BOARD_Y = 86;
const PANEL_X = 904;
const PANEL_W = 352;

export const tileCenter = (x, y) => [BOARD_X + x * TILE + TILE / 2, BOARD_Y + y * TILE + TILE / 2];
export function tileAtPixel(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

const INK = '#f7ecd2';
const GOLD = '#f2c14e';
const PANEL = 'rgba(14,44,44,0.92)';
const hash = (x, y, n) => { const v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453; return v - Math.floor(v); };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, align = 'left', weight = '700', font = '"Trebuchet MS",Verdana,sans-serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function wrap(ctx, s, x, y, maxW, size, color, lineH) {
  ctx.font = `600 ${size}px "Trebuchet MS",Verdana,sans-serif`;
  const words = s.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) {
      text(ctx, line, x, yy, size, color, 'left', '600');
      line = w; yy += lineH;
    } else line = line ? line + ' ' + w : w;
  }
  if (line) text(ctx, line, x, yy, size, color, 'left', '600');
  return yy + lineH;
}

// Buttons live in the right panel; main.js hit-tests the same rectangles.
export function actionButtons(view) {
  const u = view.active;
  const y = 470;
  const btns = [];
  if (view.mode === 'battle' && u && u.hero && !view.busy) {
    if (u.skill) btns.push({ id: 'skill', x: PANEL_X + 14, y, w: 158, h: 44, enabled: u.cooldown === 0 && view.phase !== 'skill',
      label: u.cooldown > 0 ? `${u.skillName} (${u.cooldown})` : '✦ ' + u.skillName });
    if (u.cls === 'mender') btns.push({ id: 'heal', x: PANEL_X + 180, y, w: 158, h: 44, enabled: view.phase !== 'heal', label: '✚ Mend ally' });
    btns.push({ id: 'wait', x: PANEL_X + 14, y: y + 52, w: 158, h: 44, enabled: true, label: '➜ Wait / end turn' });
    btns.push({ id: 'undo', x: PANEL_X + 180, y: y + 52, w: 158, h: 44, enabled: !!view.canUndo, label: '↩ Undo move' });
  }
  return btns;
}

export function drawScene(ctx, view) {
  const { state, time } = view;
  drawBackdrop(ctx, state, time);
  drawTopBar(ctx, view);
  drawBoard(ctx, view);
  drawPanel(ctx, view);
  drawBottomStrip(ctx, view);
  for (const f of view.floats) {
    ctx.globalAlpha = Math.max(0, 1 - f.age / 1.4);
    text(ctx, f.text, f.x, f.y - f.age * 42, f.big ? 30 : 22, f.color, 'center', '900');
    ctx.globalAlpha = 1;
  }
  if (view.banner && view.banner.alpha > 0) drawBanner(ctx, view.banner);
  if (view.mode === 'title') drawTitle(ctx, view);
  if (view.mode === 'help') drawHelp(ctx, view);
  if (view.mode === 'mapclear' || view.mode === 'victory' || view.mode === 'defeat') drawEndCard(ctx, view);
}

function drawBackdrop(ctx, state, time) {
  const sky = state ? state.map.sky : MAPS[0].sky;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, sky[2]); g.addColorStop(0.45, sky[1]); g.addColorStop(1, sky[0]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // sun / moon disc with halo
  const sx = 1120, sy = 120;
  const halo = ctx.createRadialGradient(sx, sy, 8, sx, sy, 150);
  halo.addColorStop(0, 'rgba(255,240,200,0.85)'); halo.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = halo; ctx.fillRect(sx - 160, sy - 160, 320, 320);
  ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(sx, sy, 34, 0, 7); ctx.fill();
  // far hills and terrace steps
  ctx.fillStyle = 'rgba(38,92,84,0.55)';
  ctx.beginPath(); ctx.moveTo(0, 300);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 268 + Math.sin(x * 0.011) * 34 + hash(x, 3, 1) * 16);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 40) {
      const y = 330 + i * 46 + Math.sin(x * 0.008 + i) * 12;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // palm silhouettes
  for (const [px, py, s] of [[70, 250, 1], [1210, 300, 1.2], [180, 210, 0.7]]) drawPalm(ctx, px, py, s);
  // drifting clouds
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 6; i++) {
    const cx = ((hash(i, 7, 2) * W + time * (6 + i * 2)) % (W + 240)) - 120;
    const cy = 36 + hash(i, 9, 3) * 90;
    for (const [dx, dy, r] of [[0, 0, 26], [30, 6, 20], [-30, 8, 18]]) {
      ctx.beginPath(); ctx.ellipse(cx + dx, cy + dy, r * 1.7, r * 0.55, 0, 0, 7); ctx.fill();
    }
  }
  // monsoon rain once the flood is up (or on the later maps)
  if (state && (state.flooded || state.mapIndex > 0)) {
    ctx.strokeStyle = state.flooded ? 'rgba(220,240,255,0.5)' : 'rgba(220,240,255,0.28)';
    ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const rx = (hash(i, 1, 5) * W + time * 130) % W;
      const ry = (hash(i, 2, 6) * H + time * 520) % H;
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 15);
    }
    ctx.stroke();
  }
}

function drawPalm(ctx, x, y, s) {
  ctx.strokeStyle = 'rgba(24,64,54,0.8)'; ctx.lineCap = 'round';
  ctx.lineWidth = 7 * s; ctx.beginPath();
  ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 14 * s, y - 60 * s, x + 30 * s, y - 104 * s); ctx.stroke();
  ctx.lineWidth = 4 * s;
  for (let i = 0; i < 7; i++) {
    const a = -0.4 - i * 0.42;
    ctx.beginPath(); ctx.moveTo(x + 30 * s, y - 104 * s);
    ctx.quadraticCurveTo(x + 30 * s + Math.cos(a) * 44 * s, y - 104 * s + Math.sin(a) * 34 * s - 12 * s,
      x + 30 * s + Math.cos(a) * 72 * s, y - 104 * s + Math.sin(a) * 52 * s + 16 * s);
    ctx.stroke();
  }
}

const KIND_COLOR = { heron: '#f4f1e6', buffalo: '#8a5a3b', archer: '#2e9e8f', frog: '#57b24a', mender: '#9a6ad8', crab: '#d84a35', eel: '#2b7f8c', turtle: '#5d7a3a', kingcrab: '#e08a1e' };

function drawTopBar(ctx, view) {
  const { state } = view;
  ctx.fillStyle = 'rgba(10,38,40,0.88)'; ctx.fillRect(0, 0, W, 72);
  ctx.fillStyle = GOLD; ctx.fillRect(0, 72, W, 3);
  text(ctx, 'SAWAH SIEGE', 22, 26, 25, GOLD, 'left', '900', 'Georgia,serif');
  text(ctx, state ? state.map.name : 'monsoon tactics', 22, 52, 14, '#bfe3d8', 'left', '600');
  if (!state) return;
  // turn order strip
  text(ctx, 'TURN ORDER', 300, 18, 12, '#9fd8c8', 'left', '800');
  const order = state.order.map(id => state.units.find(u => u.id === id)).filter(Boolean);
  order.forEach((u, i) => {
    const cx = 318 + i * 52, cy = 46;
    const isActive = view.active && u.id === view.active.id;
    ctx.globalAlpha = !u.alive ? 0.25 : u.acted ? 0.45 : 1;
    ctx.fillStyle = isActive ? GOLD : u.hero ? '#1d6a5e' : '#7a2e22';
    ctx.beginPath(); ctx.arc(cx, cy, isActive ? 21 : 17, 0, 7); ctx.fill();
    ctx.strokeStyle = isActive ? '#fff3cf' : 'rgba(255,255,255,0.35)'; ctx.lineWidth = isActive ? 3 : 1.5; ctx.stroke();
    ctx.fillStyle = KIND_COLOR[u.kind];
    ctx.beginPath(); ctx.arc(cx, cy - 2, 9, 0, 7); ctx.fill();
    text(ctx, u.name[0], cx, cy - 2, 13, u.kind === 'heron' ? '#335' : '#fff', 'center', '900');
    // hp pip
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(cx - 14, cy + 13, 28, 4);
    ctx.fillStyle = u.hp / u.maxHp > 0.35 ? '#7ee08a' : '#ff7a5c';
    ctx.fillRect(cx - 14, cy + 13, 28 * Math.max(0, u.hp / u.maxHp), 4);
    ctx.globalAlpha = 1;
    if (i < order.length - 1) text(ctx, '›', cx + 26, cy, 18, '#9fd8c8', 'center', '900');
  });
  // round + flood gauge
  const gx = 1010;
  text(ctx, `ROUND ${state.round} / 14`, gx, 20, 17, INK, 'left', '900');
  const toFlood = state.map.floodRound - state.round;
  const label = state.flooded ? '🌊 FLOODED — low ground under'
    : toFlood <= 0 ? '🌊 Flood at end of this round!' : `🌊 Flood in ${toFlood + 1} round${toFlood ? 's' : ''}`;
  text(ctx, label, gx, 42, 14, state.flooded || toFlood <= 0 ? '#8fd8ff' : '#bfe3d8', 'left', '800');
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(ctx, gx, 54, 240, 9, 4); ctx.fill();
  const frac = state.flooded ? 1 : Math.min(1, state.round / (state.map.floodRound + 1));
  ctx.fillStyle = '#3fa8d8'; rr(ctx, gx, 54, 240 * frac, 9, 4); ctx.fill();
}

function drawBoard(ctx, view) {
  const { state, time } = view;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#173f36';
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 14); ctx.fill();
  ctx.restore();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, time);
  // movement / threat overlays
  if (view.reach) {
    for (const node of view.reach.values()) {
      if (node.x === view.active.x && node.y === view.active.y) continue;
      ctx.fillStyle = 'rgba(70,150,255,0.45)';
      rr(ctx, BOARD_X + node.x * TILE + 3, BOARD_Y + node.y * TILE + 3, TILE - 6, TILE - 6, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(230,248,255,0.75)'; ctx.lineWidth = 2;
      rr(ctx, BOARD_X + node.x * TILE + 3, BOARD_Y + node.y * TILE + 3, TILE - 6, TILE - 6, 9); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(...tileCenter(node.x, node.y), 4, 0, 7); ctx.fill();
    }
  }
  if (view.threat) {
    for (const k of view.threat.tiles) {
      const [x, y] = k.split(',').map(Number);
      if (view.reach && view.reach.has(k)) continue;
      ctx.fillStyle = 'rgba(255,70,50,0.34)';
      ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,90,60,0.6)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // path preview
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = '#fff3cf'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.setLineDash([2, 10]);
    ctx.beginPath();
    view.path.forEach((p, i) => { const [cx, cy] = tileCenter(p.x, p.y); i ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy); });
    ctx.stroke(); ctx.setLineDash([]);
  }
  // target rings
  for (const u of view.targets || []) {
    const [cx, cy] = tileCenter(u.x, u.y);
    const pulse = 3 + Math.sin(time * 6) * 2;
    ctx.strokeStyle = view.phase === 'heal' ? '#7ee08a' : '#ff5340'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(cx, cy + 4, 27 + pulse, 0, 7); ctx.stroke();
    text(ctx, view.phase === 'heal' ? '✚' : '◎', cx, cy - 34, 20, view.phase === 'heal' ? '#7ee08a' : '#ff7a5c', 'center', '900');
  }
  // cursor
  if (view.cursor && view.mode === 'battle') {
    const { x, y } = view.cursor;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE, L = 16;
    for (const [cx, cy, dx, dy] of [[px, py, 1, 1], [px + TILE, py, -1, 1], [px, py + TILE, 1, -1], [px + TILE, py + TILE, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L); ctx.stroke();
    }
  }
  // units, back row first
  const sorted = [...state.units].filter(u => u.alive).sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnitOnBoard(ctx, view, u, time);
  // flood warning marks on low tiles the round before the water comes
  if (!state.flooded && state.round >= state.map.floodRound) {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (!TERRAIN[tileChar(state, x, y)].low) continue;
      const [cx, cy] = tileCenter(x, y);
      text(ctx, '≈', cx + 24, cy - 24, 20, 'rgba(140,220,255,0.95)', 'center', '900');
    }
  }
}

function drawTile(ctx, state, x, y, time) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const ch = tileChar(state, x, y);
  const flooded = isFloodedTile(state, x, y);
  const h = hash(x, y, 1);
  const base = { '.': ['#69b84e', '#5da844'], ',': ['#93c95a', '#84ba4e'], F: ['#3f7d43', '#356e3a'], H: ['#a8c95e', '#98ba50'], W: ['#2e8fb8', '#257ca6'], T: ['#7fae54', '#719e4a'], R: ['#5da06b', '#4f8f5c'], B: ['#2e8fb8', '#257ca6'], S: ['#9a7a52', '#8a6c46'] }[ch];
  ctx.fillStyle = base[h > 0.5 ? 0 : 1];
  ctx.fillRect(px, py, TILE, TILE);
  // terrace step shading: light lip on top, shadow at the bottom
  ctx.fillStyle = 'rgba(255,255,220,0.20)'; ctx.fillRect(px, py, TILE, 5);
  ctx.fillStyle = 'rgba(20,60,30,0.28)'; ctx.fillRect(px, py + TILE - 6, TILE, 6);
  ctx.strokeStyle = 'rgba(18,52,38,0.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);

  const shoots = (n, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const sx = px + 8 + hash(x, y, 10 + i) * (TILE - 16);
      const sy = py + 14 + hash(x, y, 20 + i) * (TILE - 22);
      ctx.beginPath();
      ctx.moveTo(sx, sy); ctx.lineTo(sx - 3, sy - 8);
      ctx.moveTo(sx, sy); ctx.lineTo(sx + 3, sy - 9);
      ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 11);
      ctx.stroke();
    }
  };
  const waves = (color, n = 3) => {
    ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const wy = py + 16 + i * 20 + Math.sin(time * 2 + x + i * 2) * 2;
      const wx = px + 8 + ((hash(x, y, 30 + i) * 18 + time * 9) % 20);
      ctx.beginPath(); ctx.arc(wx, wy, 7, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      ctx.beginPath(); ctx.arc(wx + 24, wy + 3, 6, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    }
  };

  if (ch === '.' || ch === ',') {
    ctx.fillStyle = 'rgba(140,220,240,0.30)'; ctx.fillRect(px + 4, py + TILE - 20, TILE - 8, 12);
    shoots(6, ch === ',' ? '#cde98a' : '#a8e07a');
  } else if (ch === 'F') {
    for (let i = 0; i < 5; i++) {
      const bx = px + 10 + i * 13 + hash(x, y, 40 + i) * 5;
      ctx.strokeStyle = '#7ab648'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(bx, py + TILE - 6); ctx.lineTo(bx + (hash(x, y, 50 + i) - 0.5) * 8, py + 8); ctx.stroke();
      ctx.strokeStyle = '#4e7d2e'; ctx.lineWidth = 1.6;
      for (let j = 1; j < 4; j++) { ctx.beginPath(); ctx.moveTo(bx - 3, py + TILE - j * 16); ctx.lineTo(bx + 3, py + TILE - j * 16); ctx.stroke(); }
      ctx.fillStyle = '#8fd45e';
      ctx.beginPath(); ctx.ellipse(bx + 6, py + 14 + hash(x, y, 60 + i) * 14, 9, 3.4, 0.6, 0, 7); ctx.fill();
    }
  } else if (ch === 'H') {
    ctx.strokeStyle = 'rgba(120,90,40,0.55)'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE + 6, 18 + i * 15, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
    shoots(4, '#e3f09a');
    text(ctx, '▲', px + TILE - 13, py + 13, 13, 'rgba(90,70,30,0.8)', 'center', '900');
  } else if (ch === 'W') {
    const g = ctx.createLinearGradient(px, py, px, py + TILE);
    g.addColorStop(0, '#3aa8cc'); g.addColorStop(1, '#1f6f9e');
    ctx.fillStyle = g; ctx.fillRect(px, py, TILE, TILE);
    waves('rgba(220,248,255,0.8)');
  } else if (ch === 'T') {
    shoots(3, '#a8e07a');
    ctx.strokeStyle = '#6a4a2c'; ctx.lineWidth = 4;
    for (const dx of [18, 54]) { ctx.beginPath(); ctx.moveTo(px + dx, py + 66); ctx.lineTo(px + dx, py + 40); ctx.stroke(); }
    ctx.fillStyle = '#a8763e'; ctx.fillRect(px + 14, py + 30, 44, 24);
    ctx.fillStyle = '#7a4a24'; ctx.fillRect(px + 30, py + 38, 12, 16);
    ctx.fillStyle = '#e8c87a'; ctx.fillRect(px + 18, py + 36, 8, 8);
    ctx.fillStyle = '#c98a3a';
    ctx.beginPath(); ctx.moveTo(px + 6, py + 32); ctx.lineTo(px + 36, py + 8); ctx.lineTo(px + 66, py + 32); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,74,30,0.7)'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(px + 14 + i * 4, py + 30 - i * 5); ctx.lineTo(px + 58 - i * 4, py + 30 - i * 5); ctx.stroke(); }
  } else if (ch === 'R') {
    ctx.fillStyle = 'rgba(140,220,240,0.35)'; ctx.fillRect(px + 3, py + TILE - 18, TILE - 6, 12);
    for (let i = 0; i < 7; i++) {
      const rx = px + 8 + hash(x, y, 70 + i) * (TILE - 16);
      const rh = 30 + hash(x, y, 80 + i) * 26;
      ctx.strokeStyle = '#3e7d4a'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(rx, py + TILE - 8);
      ctx.quadraticCurveTo(rx + 3, py + TILE - rh * 0.6, rx + (hash(x, y, 90 + i) - 0.5) * 10, py + TILE - rh); ctx.stroke();
      if (i % 2 === 0) { ctx.fillStyle = '#8a5a30'; ctx.beginPath(); ctx.ellipse(rx, py + TILE - rh + 4, 3, 7, 0, 0, 7); ctx.fill(); }
    }
  } else if (ch === 'B') {
    const g = ctx.createLinearGradient(px, py, px, py + TILE);
    g.addColorStop(0, '#3aa8cc'); g.addColorStop(1, '#1f6f9e');
    ctx.fillStyle = g; ctx.fillRect(px, py, TILE, TILE);
    waves('rgba(220,248,255,0.55)', 2);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#b07a42' : '#c08a4e';
      ctx.fillRect(px + 2, py + 12 + i * 13, TILE - 4, 10);
      ctx.fillStyle = 'rgba(90,58,28,0.6)';
      ctx.fillRect(px + 8, py + 15 + i * 13, 3, 3); ctx.fillRect(px + TILE - 11, py + 15 + i * 13, 3, 3);
    }
    ctx.fillStyle = '#8a5f30'; ctx.fillRect(px + 2, py + 8, TILE - 4, 4); ctx.fillRect(px + 2, py + TILE - 12, TILE - 4, 4);
  } else if (ch === 'S') {
    ctx.fillStyle = 'rgba(110,160,190,0.5)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 14 + hash(x, y, 100 + i) * 44, py + 16 + hash(x, y, 110 + i) * 40, 11, 5, 0.3, 0, 7);
      ctx.fill();
    }
    shoots(2, '#b8c98a');
  }
  if (flooded) {
    ctx.fillStyle = 'rgba(38,130,190,0.72)'; ctx.fillRect(px, py, TILE, TILE);
    waves('rgba(225,250,255,0.9)');
  }
}

// ---- Creatures -------------------------------------------------------------
// Each kind is a little vector puppet drawn around (cx, cy) at scale s,
// facing `dir` (+1 right for heroes, -1 left for raiders).

function drawUnitOnBoard(ctx, view, u, time) {
  const [cx0, cy0] = tileCenter(u.px, u.py);
  const bob = Math.sin(time * 3 + u.bobSeed) * 2;
  const cx = cx0 + u.lunge * u.lungeDir[0] * 16;
  const cy = cy0 + 8 + bob * 0.4 + u.lunge * u.lungeDir[1] * 16;
  const isActive = view.active && u.id === view.active.id && view.mode === 'battle';
  // shadow + team ring
  ctx.fillStyle = 'rgba(10,40,30,0.35)';
  ctx.beginPath(); ctx.ellipse(cx0, cy0 + 27, 24, 7, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = u.hero ? '#ffe9a8' : '#ff8a70'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx0, cy0 + 27, 25, 8, 0, 0, 7); ctx.stroke();
  if (isActive) {
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(cx0, cy0 + 27, 30 + Math.sin(time * 5) * 3, 10, 0, 0, 7); ctx.stroke();
    text(ctx, '▼', cx0, cy0 - 52 + Math.sin(time * 5) * 3, 20, GOLD, 'center', '900');
  }
  ctx.save();
  if (u.acted && u.hero) ctx.globalAlpha = 0.62;
  if (u.flash > 0) { ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 22 * u.flash; }
  drawCreature(ctx, u.kind, cx, cy, u.boss ? 1.22 : 1, u.hero ? 1 : -1, time + u.bobSeed);
  ctx.restore();
  // name + hp bar
  const label = u.boss ? '👑 ' + u.name : u.name;
  ctx.font = '800 12.5px "Trebuchet MS",Verdana,sans-serif';
  const tw = ctx.measureText(label).width + 12;
  const labelY = cy0 - 46 - ((u.x + u.y) % 2) * 8;
  ctx.fillStyle = 'rgba(8,34,34,0.78)';
  rr(ctx, cx0 - tw / 2, labelY, tw, 16, 8); ctx.fill();
  text(ctx, label, cx0, labelY + 8, 12.5, u.hero ? '#ffe9a8' : '#ffb59f', 'center', '800');
  ctx.fillStyle = 'rgba(8,34,34,0.85)'; rr(ctx, cx0 - 23, cy0 - 29, 46, 7, 3); ctx.fill();
  ctx.fillStyle = u.hp / u.maxHp > 0.35 ? '#7ee08a' : '#ff7a5c';
  if (u.hp > 0) { rr(ctx, cx0 - 22, cy0 - 28, 44 * (u.hp / u.maxHp), 5, 2); ctx.fill(); }
  text(ctx, `${u.hp}`, cx0 + 30, cy0 - 25, 12, '#fff', 'left', '900');
  if (u.acted) text(ctx, '✓', cx0 - 30, cy0 - 25, 14, '#bfe3d8', 'center', '900');
}

export function drawCreature(ctx, kind, cx, cy, s, dir, t) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(dir * s, s);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const bob = Math.sin(t * 3.2) * 1.6;
  if (kind === 'heron') {
    ctx.strokeStyle = '#d88a3a'; ctx.lineWidth = 3;
    for (const dx of [-5, 6]) { ctx.beginPath(); ctx.moveTo(dx, 12); ctx.lineTo(dx, 26); ctx.stroke(); }
    ctx.fillStyle = '#f7f3e8';
    ctx.beginPath(); ctx.ellipse(-2, 2 + bob, 21, 13, -0.25, 0, 7); ctx.fill();
    ctx.fillStyle = '#cfd8dc';
    ctx.beginPath(); ctx.ellipse(-6, 0 + bob, 15, 9, -0.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#f7f3e8'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(13, -2 + bob); ctx.quadraticCurveTo(22, -16 + bob, 18, -26 + bob); ctx.stroke();
    ctx.fillStyle = '#f7f3e8'; ctx.beginPath(); ctx.arc(19, -27 + bob, 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#2e4a5a'; ctx.beginPath(); ctx.arc(17, -34 + bob, 4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#2e4a5a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(15, -35 + bob); ctx.quadraticCurveTo(4, -40 + bob, -4, -34 + bob); ctx.stroke();
    ctx.fillStyle = '#f2a03a';
    ctx.beginPath(); ctx.moveTo(25, -29 + bob); ctx.lineTo(42, -24 + bob); ctx.lineTo(25, -23 + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#223'; ctx.beginPath(); ctx.arc(21, -28 + bob, 1.8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-16, 14); ctx.lineTo(26, -12 + bob); ctx.stroke();
    ctx.fillStyle = '#d8dee2';
    ctx.beginPath(); ctx.moveTo(26, -12 + bob); ctx.lineTo(35, -19 + bob); ctx.lineTo(30, -8 + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d84a35'; ctx.fillRect(8, -8 + bob, 12, 5);
  } else if (kind === 'buffalo') {
    ctx.fillStyle = '#6e452a';
    for (const dx of [-15, -6, 10, 18]) ctx.fillRect(dx, 10, 6, 17);
    ctx.fillStyle = '#8a5a3b';
    ctx.beginPath(); ctx.ellipse(-2, 0 + bob * 0.4, 25, 15, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(6, -12 + bob * 0.4, 13, 9, 0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#75502f';
    ctx.beginPath(); ctx.ellipse(23, -4 + bob * 0.4, 11, 10, 0.3, 0, 7); ctx.fill();
    ctx.fillStyle = '#c9a37e'; ctx.beginPath(); ctx.ellipse(30, 2 + bob * 0.4, 7, 5.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a3220';
    ctx.beginPath(); ctx.arc(28, 1 + bob * 0.4, 1.6, 0, 7); ctx.arc(33, 1 + bob * 0.4, 1.6, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e8dcc4'; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.arc(19, -12 + bob * 0.4, 11, Math.PI * 0.95, Math.PI * 1.75); ctx.stroke();
    ctx.beginPath(); ctx.arc(27, -12 + bob * 0.4, 10, Math.PI * 1.15, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#223'; ctx.beginPath(); ctx.arc(24, -7 + bob * 0.4, 2, 0, 7); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(31, 7 + bob * 0.4, 4.4, 0.2, Math.PI * 1.5); ctx.stroke();
    ctx.strokeStyle = '#6e452a'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-26, -6); ctx.quadraticCurveTo(-32, 8, -28, 20 + Math.sin(t * 4) * 3); ctx.stroke();
    ctx.fillStyle = '#2e9e8f'; ctx.fillRect(-14, -17 + bob * 0.4, 22, 8);
    ctx.fillStyle = GOLD; ctx.fillRect(-14, -11 + bob * 0.4, 22, 2.6);
  } else if (kind === 'archer' || kind === 'mender') {
    const dress = kind === 'archer' ? '#2e9e8f' : '#7a52b8';
    const trim = kind === 'archer' ? GOLD : '#ffd9f2';
    ctx.fillStyle = dress;
    ctx.beginPath(); ctx.moveTo(-11, 26); ctx.lineTo(0, -8 + bob); ctx.lineTo(12, 26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(-9, 20, 20, 4);
    ctx.fillStyle = '#e8b08a'; ctx.beginPath(); ctx.arc(1, -17 + bob, 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#33241c';
    ctx.beginPath(); ctx.arc(0, -21 + bob, 8.4, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.arc(-6, -27 + bob, 4.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#223'; ctx.beginPath(); ctx.arc(4.5, -17 + bob, 1.6, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e8b08a'; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(3, -6 + bob); ctx.lineTo(15, 2 + bob); ctx.stroke();
    if (kind === 'archer') {
      ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(19, -2 + bob, 17, -Math.PI * 0.52, Math.PI * 0.52); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(19, -19 + bob); ctx.lineTo(13, -2 + bob); ctx.lineTo(19, 15 + bob); ctx.stroke();
      ctx.strokeStyle = '#d8b078'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(4, -2 + bob); ctx.lineTo(30, -2 + bob); ctx.stroke();
      // her kite, riding the monsoon wind
      const kx = -16 + Math.sin(t * 1.7) * 4, ky = -52 + Math.cos(t * 2.1) * 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(10, 0 + bob); ctx.quadraticCurveTo(-4, -26, kx, ky + 10); ctx.stroke();
      ctx.fillStyle = '#e84a6a';
      ctx.beginPath(); ctx.moveTo(kx, ky - 13); ctx.lineTo(kx + 11, ky); ctx.lineTo(kx, ky + 14); ctx.lineTo(kx - 11, ky); ctx.closePath(); ctx.fill();
      ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.moveTo(kx, ky - 13); ctx.lineTo(kx + 11, ky); ctx.lineTo(kx, ky); ctx.closePath(); ctx.fill();
    } else {
      ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(12, 8 + bob); ctx.lineTo(18, -22 + bob); ctx.stroke();
      const glow = ctx.createRadialGradient(19, -26 + bob, 2, 19, -26 + bob, 22);
      glow.addColorStop(0, 'rgba(255,240,160,0.95)'); glow.addColorStop(1, 'rgba(255,240,160,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(19, -26 + bob, 22, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(200,240,255,0.75)';
      rr(ctx, 12, -34 + bob, 14, 16, 4); ctx.fill();
      ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 2; rr(ctx, 12, -34 + bob, 14, 16, 4); ctx.stroke();
      ctx.fillStyle = '#fff2a8';
      for (let i = 0; i < 5; i++) {
        const fx = 15 + hash(i, 3, 1) * 8, fy = -31 + bob + hash(i, 4, 2) * 10 + Math.sin(t * 5 + i * 2) * 1.6;
        ctx.beginPath(); ctx.arc(fx, fy, 2, 0, 7); ctx.fill();
      }
    }
  } else if (kind === 'frog') {
    ctx.fillStyle = '#3f8f38';
    ctx.beginPath(); ctx.ellipse(-13, 20, 10, 6, 0.4, 0, 7); ctx.ellipse(14, 21, 10, 6, -0.3, 0, 7); ctx.fill();
    ctx.fillStyle = '#57b24a';
    ctx.beginPath(); ctx.ellipse(0, 6 + bob * 0.5, 19, 16, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#eaf5c8';
    ctx.beginPath(); ctx.ellipse(3, 12 + bob * 0.5, 11, 9, 0, 0, 7); ctx.fill();
    for (const dx of [-8, 8]) {
      ctx.strokeStyle = '#57b24a'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(dx, -6 + bob * 0.5); ctx.lineTo(dx, -14 + bob * 0.5); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(dx, -16 + bob * 0.5, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#223'; ctx.beginPath(); ctx.arc(dx + 2, -16 + bob * 0.5, 2.8, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(dx + 3, -17.5 + bob * 0.5, 1.1, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = '#2e6a28'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(4, 2 + bob * 0.5, 10, Math.PI * 0.15, Math.PI * 0.75); ctx.stroke();
    ctx.fillStyle = 'rgba(255,150,140,0.65)';
    ctx.beginPath(); ctx.arc(-11, 4 + bob * 0.5, 4.4, 0, 7); ctx.arc(16, 4 + bob * 0.5, 4.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#d84a35'; ctx.fillRect(-13, -3 + bob * 0.5, 27, 6);
    ctx.beginPath(); ctx.moveTo(-13, 3 + bob * 0.5); ctx.lineTo(-22, 14 + Math.sin(t * 4) * 2); ctx.lineTo(-9, 8 + bob * 0.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3f8f38'; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(13, 8 + bob * 0.5); ctx.quadraticCurveTo(24, 12, 26, 20); ctx.stroke();
  } else if (kind === 'crab' || kind === 'kingcrab') {
    const shell = kind === 'kingcrab' ? '#c96a1e' : '#d84a35';
    const dark = kind === 'kingcrab' ? '#9a4e12' : '#a83224';
    ctx.strokeStyle = dark; ctx.lineWidth = 3.6;
    for (let i = 0; i < 3; i++) {
      for (const sgn of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(sgn * 14, 8 + i * 4);
        ctx.lineTo(sgn * (26 + i * 3), 14 + i * 5 + Math.sin(t * 6 + i) * 1.6); ctx.stroke();
      }
    }
    ctx.fillStyle = shell;
    ctx.beginPath(); ctx.ellipse(0, 2 + bob * 0.4, 21, 14, 0, 0, 7); ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.ellipse(0, -3 + bob * 0.4, 16, 8, 0, Math.PI, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,180,0.5)';
    for (const dx of [-10, 0, 10]) { ctx.beginPath(); ctx.arc(dx, -4 + bob * 0.4, 2.6, 0, 7); ctx.fill(); }
    for (const sgn of [-1, 1]) {
      const lift = Math.sin(t * 3 + (sgn > 0 ? 0 : 2)) * 3;
      ctx.strokeStyle = shell; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(sgn * 15, -2); ctx.lineTo(sgn * 24, -10 + lift); ctx.stroke();
      ctx.fillStyle = shell;
      ctx.beginPath(); ctx.arc(sgn * 27, -13 + lift, 8.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#f2c9a8';
      ctx.beginPath(); ctx.moveTo(sgn * 27, -13 + lift);
      ctx.lineTo(sgn * 38, -19 + lift); ctx.lineTo(sgn * 34, -8 + lift); ctx.closePath(); ctx.fill();
    }
    for (const dx of [-6, 6]) {
      ctx.strokeStyle = dark; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(dx, -10 + bob * 0.4); ctx.lineTo(dx, -18 + bob * 0.4); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(dx, -20 + bob * 0.4, 4.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#223'; ctx.beginPath(); ctx.arc(dx - 1.4, -20 + bob * 0.4, 2.2, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = dark; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, 8 + bob * 0.4, 7, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    if (kind === 'kingcrab') {
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.moveTo(-11, -22 + bob * 0.4); ctx.lineTo(-11, -33 + bob * 0.4); ctx.lineTo(-4, -26 + bob * 0.4);
      ctx.lineTo(0, -36 + bob * 0.4); ctx.lineTo(5, -26 + bob * 0.4); ctx.lineTo(11, -33 + bob * 0.4);
      ctx.lineTo(11, -22 + bob * 0.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d84a6a'; ctx.beginPath(); ctx.arc(0, -27 + bob * 0.4, 3, 0, 7); ctx.fill();
    }
  } else if (kind === 'eel') {
    ctx.strokeStyle = '#2b7f8c'; ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(-24, 16);
    ctx.bezierCurveTo(-12, 2 + Math.sin(t * 4) * 3, 2, 20, 10, 4 + bob);
    ctx.stroke();
    ctx.strokeStyle = '#3fa3b0'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(-24, 13);
    ctx.bezierCurveTo(-12, 0 + Math.sin(t * 4) * 3, 2, 16, 10, 1 + bob); ctx.stroke();
    ctx.fillStyle = '#2b7f8c';
    ctx.beginPath(); ctx.ellipse(16, 0 + bob, 11, 8, -0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#bfe8e2';
    ctx.beginPath(); ctx.ellipse(19, 4 + bob, 7, 4, -0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(20 + i * 3.4, 3 + bob); ctx.lineTo(21.6 + i * 3.4, 7.5 + bob); ctx.lineTo(23 + i * 3.4, 3 + bob); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ffd94a'; ctx.beginPath(); ctx.arc(14, -4 + bob, 3.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#223'; ctx.beginPath(); ctx.arc(15, -4 + bob, 1.7, 0, 7); ctx.fill();
    ctx.strokeStyle = '#1f5f6a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(6, -8 + bob); ctx.quadraticCurveTo(0, -18 + bob, -8, -14 + bob); ctx.stroke();
  } else if (kind === 'turtle') {
    ctx.fillStyle = '#7a9a52';
    for (const dx of [-16, 14]) { ctx.beginPath(); ctx.ellipse(dx, 20, 8, 5.5, 0, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#5d7a3a';
    ctx.beginPath(); ctx.ellipse(-2, 4 + bob * 0.3, 24, 17, 0, Math.PI, 7); ctx.fill();
    ctx.fillRect(-26, 2 + bob * 0.3, 48, 8);
    ctx.strokeStyle = '#41582a'; ctx.lineWidth = 2.4;
    for (const [ex, ey, er] of [[-12, -4, 8], [4, -8, 9], [14, 0, 6], [-2, 2, 7]]) {
      ctx.beginPath(); ctx.ellipse(ex, ey + bob * 0.3, er, er * 0.72, 0, 0, 7); ctx.stroke();
    }
    ctx.fillStyle = '#8fae62';
    ctx.beginPath(); ctx.ellipse(25, 2 + bob * 0.3, 8, 6.6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#223'; ctx.beginPath(); ctx.arc(28, 0 + bob * 0.3, 1.9, 0, 7); ctx.fill();
    ctx.strokeStyle = '#5d7a3a'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(27, 6 + bob * 0.3); ctx.lineTo(32, 5 + bob * 0.3); ctx.stroke();
    ctx.fillStyle = '#d8c98a'; ctx.fillRect(-26, 8 + bob * 0.3, 48, 4);
  }
  ctx.restore();
}

// ---- Side panel, strip and overlays ----------------------------------------

function panelBox(ctx, x, y, w, h) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5;
  ctx.fillStyle = PANEL; rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(242,193,78,0.65)'; ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
}

function statChip(ctx, x, y, label, value, color) {
  ctx.fillStyle = 'rgba(255,255,255,0.09)'; rr(ctx, x, y, 76, 40, 9); ctx.fill();
  text(ctx, label, x + 38, y + 11, 11, '#9fd8c8', 'center', '800');
  text(ctx, value, x + 38, y + 28, 17, color, 'center', '900');
}

function drawPanel(ctx, view) {
  const { state } = view;
  panelBox(ctx, PANEL_X, BOARD_Y - 8, PANEL_W, ROWS * TILE + 16);
  const x = PANEL_X + 16, w = PANEL_W - 32;
  let y = BOARD_Y + 14;
  text(ctx, '🎯 OBJECTIVE', x, y, 13, GOLD, 'left', '900'); y += 20;
  y = wrap(ctx, state.map.objective, x, y, w, 14.5, INK, 19);
  const foes = state.units.filter(u => !u.hero && u.alive).length;
  const heroes = state.units.filter(u => u.hero && u.alive).length;
  text(ctx, `Heroes standing ${heroes}/5   ·   Raiders left ${foes}`, x, y + 2, 13.5, '#bfe3d8', 'left', '800');
  y += 26;
  ctx.strokeStyle = 'rgba(242,193,78,0.4)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
  y += 16;

  const focus = view.focus || view.active;
  if (focus) {
    drawCreature(ctx, focus.kind, x + 34, y + 42, 0.8, focus.hero ? 1 : -1, view.time);
    text(ctx, focus.name, x + 74, y + 12, 21, focus.hero ? '#ffe9a8' : '#ffb59f', 'left', '900');
    text(ctx, focus.title + (focus.boss ? ' · BOSS' : ''), x + 74, y + 34, 14, '#bfe3d8', 'left', '700');
    const tag = view.active && focus.id === view.active.id
      ? (focus.hero ? '▶ YOUR MOVE' : '▶ RAIDERS MOVING') : focus.acted ? '✓ acted this round' : 'waiting in the order';
    text(ctx, tag, x + 74, y + 55, 12.5, GOLD, 'left', '900');
    y += 76;
    // hp bar
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(ctx, x, y, w, 15, 7); ctx.fill();
    ctx.fillStyle = focus.hp / focus.maxHp > 0.35 ? '#7ee08a' : '#ff7a5c';
    if (focus.hp > 0) { rr(ctx, x, y, w * focus.hp / focus.maxHp, 15, 7); ctx.fill(); }
    text(ctx, `HP ${focus.hp} / ${focus.maxHp}`, x + w / 2, y + 7.5, 12.5, '#0e2c2c', 'center', '900');
    y += 24;
    const rangeLabel = focus.range[0] === focus.range[1] ? `${focus.range[0]}` : `${focus.range[0]}–${focus.range[1]}`;
    statChip(ctx, x, y, 'MOVE', `${focus.move}`, '#8fd8ff');
    statChip(ctx, x + 82, y, 'RANGE', rangeLabel, '#ffb59f');
    statChip(ctx, x + 164, y, 'ATK', `${focus.atk}`, '#ffd94a');
    statChip(ctx, x + 246, y, 'DEF · SPD', `${focus.def} · ${focus.spd}`, '#bfe3d8');
    y += 50;
    const ground = terrainAt(state, focus.x, focus.y);
    text(ctx, `Ground: ${ground.name} (+${ground.def} DEF${ground.evade ? `, -${ground.evade}% to be hit` : ''})`,
      x, y, 13, '#bfe3d8', 'left', '700');
    y += 18;
  }

  // forecast / hint card
  const cardY = 386;
  ctx.fillStyle = 'rgba(255,243,207,0.10)'; rr(ctx, x, cardY, w, 74, 11); ctx.fill();
  ctx.strokeStyle = 'rgba(242,193,78,0.45)'; ctx.lineWidth = 1.5; rr(ctx, x, cardY, w, 74, 11); ctx.stroke();
  if (view.forecast) {
    const f = view.forecast;
    text(ctx, `⚔ FORECAST — ${f.attacker.name} → ${f.defender.name}`, x + 12, cardY + 16, 14.5, GOLD, 'left', '900');
    text(ctx, `${f.dmg} damage · ${f.hit}% to hit${f.kills ? ' · 💀 DEFEATS!' : ''}`,
      x + 12, cardY + 38, 16, f.kills ? '#7ee08a' : INK, 'left', '900');
    text(ctx, f.counter ? `Counter: ${f.counter.dmg} damage · ${f.counter.hit}% to hit`
      : f.note || 'No counterattack.', x + 12, cardY + 59, 13.5, '#ffb59f', 'left', '700');
  } else {
    text(ctx, '💡 ' + (view.hintTitle || 'How a turn works'), x + 12, cardY + 16, 14.5, GOLD, 'left', '900');
    wrap(ctx, view.hint || 'Click a blue tile to move, then click a ringed raider to attack. Or press Wait.',
      x + 12, cardY + 38, w - 24, 13.5, INK, 18);
  }

  for (const b of actionButtons(view)) {
    ctx.fillStyle = b.enabled ? '#1d6a5e' : 'rgba(255,255,255,0.10)';
    rr(ctx, b.x, b.y, b.w, b.h, 11); ctx.fill();
    ctx.strokeStyle = b.enabled ? GOLD : 'rgba(255,255,255,0.2)'; ctx.lineWidth = 2;
    rr(ctx, b.x, b.y, b.w, b.h, 11); ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, 14.5, b.enabled ? '#fff3cf' : '#8aa89f', 'center', '900');
  }

  // combat log
  const logY = 578;
  text(ctx, '📜 BATTLE LOG', x, logY, 12.5, GOLD, 'left', '900');
  const lines = state.log.slice(-4);
  lines.forEach((entry, i) => {
    const color = entry.tone === 'good' ? '#7ee08a' : entry.tone === 'bad' ? '#ff9a7a' : '#d8e8dc';
    let s = entry.text;
    ctx.font = '600 12.5px "Trebuchet MS",Verdana,sans-serif';
    while (ctx.measureText(s).width > w - 16 && s.length > 4) s = s.slice(0, -1);
    if (s !== entry.text) s = s.trimEnd() + '…';
    text(ctx, '· ' + s, x, logY + 18 + i * 17, 12.5, color, 'left', '600');
  });
}

function drawBottomStrip(ctx, view) {
  ctx.fillStyle = 'rgba(10,38,40,0.88)'; ctx.fillRect(0, H - 52, W, 52);
  ctx.fillStyle = GOLD; ctx.fillRect(0, H - 52, W, 3);
  const legend = [['#69b84e', 'Paddy (floods)'], ['#3f7d43', 'Bamboo +2 DEF'], ['#a8c95e', 'Crest +range'],
    ['#2e8fb8', 'Water'], ['#c98a3a', 'Hut heals'], ['#5da06b', 'Reeds evade']];
  let x = 22;
  for (const [color, label] of legend) {
    ctx.fillStyle = color; rr(ctx, x, H - 38, 18, 18, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1; rr(ctx, x, H - 38, 18, 18, 4); ctx.stroke();
    text(ctx, label, x + 24, H - 29, 13, INK, 'left', '700');
    x += 24 + ctx.measureText(label).width + 26;
  }
  text(ctx, view.muted ? '🔇 M sound · H help · R restart map' : '🔊 M sound · H help · R restart map',
    W - 22, H - 29, 13, '#bfe3d8', 'right', '700');
}

function drawBanner(ctx, banner) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, banner.alpha);
  const w = 600, x = 456 - w / 2, y = 286;
  ctx.fillStyle = 'rgba(10,38,40,0.92)'; rr(ctx, x, y, w, banner.sub ? 104 : 76, 18); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3; rr(ctx, x, y, w, banner.sub ? 104 : 76, 18); ctx.stroke();
  text(ctx, banner.text, 456, y + 36, 34, '#fff3cf', 'center', '900', 'Georgia,serif');
  if (banner.sub) text(ctx, banner.sub, 456, y + 74, 16, '#bfe3d8', 'center', '700');
  ctx.restore();
}

function drawTitle(ctx, view) {
  ctx.fillStyle = 'rgba(8,30,34,0.55)'; ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  text(ctx, '🌧  MONSOON TACTICS ON THE FLOODED TERRACES  🌧', cx, 118, 16, '#bfe3d8', 'center', '900');
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  text(ctx, 'SAWAH SIEGE', cx, 182, 92, '#fff3cf', 'center', '900', 'Georgia,serif');
  ctx.restore();
  text(ctx, 'Command five terrace guardians against the Mud Crab raiders —', cx, 238, 20, INK, 'center', '700');
  text(ctx, 'and finish each battle before the flood takes the low ground.', cx, 266, 20, INK, 'center', '700');
  // hero line-up
  const kinds = ['heron', 'buffalo', 'archer', 'frog', 'mender'];
  const names = ['Aina · Heron Lancer', 'Bimo · Buffalo Guard', 'Sari · Kite Archer', 'Koko · Frog Sapper', 'Lila · Firefly Mender'];
  kinds.forEach((kind, i) => {
    const hx = cx - 360 + i * 180;
    ctx.fillStyle = 'rgba(14,44,44,0.88)'; rr(ctx, hx - 82, 300, 164, 138, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(242,193,78,0.7)'; ctx.lineWidth = 2; rr(ctx, hx - 82, 300, 164, 138, 16); ctx.stroke();
    drawCreature(ctx, kind, hx, 362, 1.05, 1, view.time + i * 1.3);
    text(ctx, names[i].split(' · ')[0], hx, 408, 17, '#ffe9a8', 'center', '900');
    text(ctx, names[i].split(' · ')[1], hx, 427, 12.5, '#bfe3d8', 'center', '700');
  });
  const pulse = 1 + Math.sin(view.time * 4) * 0.02;
  ctx.save(); ctx.translate(cx, 508); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#1d6a5e'; rr(ctx, -190, -32, 380, 64, 16); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3; rr(ctx, -190, -32, 380, 64, 16); ctx.stroke();
  text(ctx, '▶  BEGIN THE DEFENCE', 0, 1, 24, '#fff3cf', 'center', '900');
  ctx.restore();
  text(ctx, 'Mouse or WASD/arrows + Enter · H for how to play · 3 maps, rising flood, one very smug Mud King',
    cx, 572, 15, '#d8e8dc', 'center', '700');
  if (view.bestStars > 0) text(ctx, `★ Best campaign so far: ${view.bestStars} stars`, cx, 600, 15, GOLD, 'center', '900');
}

function drawHelp(ctx, view) {
  ctx.fillStyle = 'rgba(8,30,34,0.72)'; ctx.fillRect(0, 0, W, H);
  const x = 240, y = 84, w = 800, h = 552;
  panelBox(ctx, x, y, w, h);
  text(ctx, 'HOW TO PLAY', W / 2, y + 40, 34, '#fff3cf', 'center', '900', 'Georgia,serif');
  const rows = [
    ['Turn order', 'Units act one at a time, fastest first — the strip along the top. Gold ring = acting now.'],
    ['Move, then act', 'Click a blue tile to walk (red tiles show strike reach), then click a ringed raider to attack, use a skill, mend, or Wait. Undo takes the walk back.'],
    ['Forecast', 'Hover a raider to see damage, hit chance and the counterattack before you commit.'],
    ['Terrain', 'Bamboo +2 DEF and -15% to be hit · reeds -20% · crests +1 DEF and +1 ranged reach · huts heal 4 a round · water blocks all but flyers and swimmers.'],
    ['The flood', 'When the gauge fills, every low paddy, reed bed and mudflat goes under: grounded units there take 4 damage and the tiles become water. Shove and Tongue Yank feed raiders to it.'],
    ['Skills', 'Sky Dive (no counter) · Headlong Shove · Monsoon Volley (splash) · Tongue Yank (drag) · Dawn Glow (area heal). Each cools down for 2 rounds.'],
    ['Winning', 'Defeat every raider to clear the map — three maps end the campaign. If all five heroes fall, or round 14 ends with raiders standing, the terraces are lost.'],
    ['Keys', 'Arrows/WASD move the cursor · Enter/Space confirm · Esc cancel/undo · Q skill · E wait · H help · M mute · R restart map.'],
  ];
  let yy = y + 84;
  for (const [head, body] of rows) {
    text(ctx, head, x + 36, yy, 16, GOLD, 'left', '900');
    yy = wrap(ctx, body, x + 190, yy, w - 230, 15, INK, 20) + 8;
  }
  text(ctx, view.tip || TIPS[0], W / 2, y + h - 58, 14.5, '#bfe3d8', 'center', '700');
  text(ctx, 'Click anywhere or press H / Esc to return', W / 2, y + h - 30, 14, GOLD, 'center', '900');
}

function drawEndCard(ctx, view) {
  ctx.fillStyle = 'rgba(8,30,34,0.58)'; ctx.fillRect(0, 0, W, H);
  const cx = W / 2, y = 150;
  panelBox(ctx, cx - 330, y, 660, 420);
  const won = view.mode !== 'defeat';
  text(ctx, view.mode === 'victory' ? '🏆 THE TERRACES ARE SAFE' : view.mode === 'mapclear' ? '🌾 MAP CLEARED' : '🌊 THE WATER TAKES ALL',
    cx, y + 56, 36, won ? '#fff3cf' : '#ffb59f', 'center', '900', 'Georgia,serif');
  ctx.font = '700 16.5px "Trebuchet MS",Verdana,sans-serif';
  const endSize = ctx.measureText(view.endLine || '').width > 610 ? 14.5 : 16.5;
  text(ctx, view.endLine || '', cx, y + 96, endSize, INK, 'center', '700');
  if (won) {
    for (let i = 0; i < 3; i++) {
      text(ctx, i < view.stars ? '★' : '☆', cx - 62 + i * 62, y + 146, 54, i < view.stars ? GOLD : '#5a7a72', 'center', '900');
    }
  }
  const s = view.campaign;
  const rows = [
    ['Rounds fought', `${s.rounds}`], ['Raiders defeated', `${s.defeats}`],
    ['Damage dealt', `${s.damageDealt}`], ['Damage taken', `${s.damageTaken}`],
    ['Healing done', `${s.heals}`], ['Heroes standing', `${s.standing}/5`],
  ];
  rows.forEach(([label, value], i) => {
    const rx = cx - 250 + (i % 2) * 270, ry = y + 208 + Math.floor(i / 2) * 44;
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; rr(ctx, rx, ry, 240, 36, 10); ctx.fill();
    text(ctx, label, rx + 16, ry + 18, 14.5, '#bfe3d8', 'left', '700');
    text(ctx, value, rx + 224, ry + 18, 17, '#ffe9a8', 'right', '900');
  });
  const label = view.mode === 'mapclear' ? `▶  ON TO ${MAPS[view.state.mapIndex + 1].name.toUpperCase()}`
    : view.mode === 'victory' ? '▶  PLAY THE CAMPAIGN AGAIN' : '↻  TRY THE DEFENCE AGAIN';
  ctx.fillStyle = '#1d6a5e'; rr(ctx, cx - 230, y + 348, 460, 52, 14); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3; rr(ctx, cx - 230, y + 348, 460, 52, 14); ctx.stroke();
  text(ctx, label, cx, y + 374, 19, '#fff3cf', 'center', '900');
}
