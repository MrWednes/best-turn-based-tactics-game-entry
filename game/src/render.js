// Ashen Banner — canvas rendering. Terrain is pre-rendered once to an offscreen canvas
// (with seeded per-tile detail so it never shimmers), water and units animate every frame.
// This module only draws; all rules live in game.js.

import { COLS, ROWS, TILE, MAP_X, MAP_Y, MAP_ROWS, CLASSES } from './data.js';

const W = 960;
const H = 800;

// Small deterministic PRNG so terrain detail is identical on every load.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
  return `rgb(${r},${g},${b})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------------------------------------------------------------- terrain ---
function drawMeadow(ctx, x, y, rnd, dark) {
  const base = dark ? '#4a6b35' : '#55793c';
  const grad = ctx.createLinearGradient(x, y, x, y + TILE);
  grad.addColorStop(0, shade(base, 14));
  grad.addColorStop(1, shade(base, -16));
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, TILE, TILE);
  // grass blades
  for (let i = 0; i < 46; i++) {
    const gx = x + rnd() * TILE;
    const gy = y + 4 + rnd() * (TILE - 6);
    ctx.strokeStyle = rnd() < 0.5 ? 'rgba(30,52,22,0.5)' : 'rgba(150,190,100,0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + (rnd() - 0.5) * 4, gy - 3 - rnd() * 4);
    ctx.stroke();
  }
  // occasional wildflowers
  if (rnd() < 0.4) {
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = ['#e8d98a', '#e8a8c8', '#f2f2e8'][Math.floor(rnd() * 3)];
      ctx.beginPath();
      ctx.arc(x + 8 + rnd() * (TILE - 16), y + 8 + rnd() * (TILE - 16), 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPine(ctx, cx, cy, s, rnd) {
  ctx.fillStyle = 'rgba(20,34,16,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx + 3, cy + 2, 13 * s, 4.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(cx - 2 * s, cy - 6 * s, 4 * s, 8 * s);
  const layers = [[15, 0], [11.5, -11], [8, -21]];
  for (const [half, dy] of layers) {
    const top = cy + (dy - 15) * s;
    const grad = ctx.createLinearGradient(cx - half * s, top, cx + half * s, top);
    grad.addColorStop(0, '#24482a');
    grad.addColorStop(0.45, '#38663c');
    grad.addColorStop(1, '#1d3a22');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, top);
    ctx.lineTo(cx + half * s, cy + dy * s);
    ctx.lineTo(cx + half * 0.35 * s, cy + dy * s - 2 * s);
    ctx.lineTo(cx - half * 0.35 * s, cy + dy * s - 2 * s);
    ctx.lineTo(cx - half * s, cy + dy * s);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(190,225,160,0.5)';
  ctx.beginPath();
  ctx.arc(cx, cy - 35 * s, 1.6 * s, 0, Math.PI * 2);
  ctx.fill();
  void rnd;
}

function drawHill(ctx, x, y, rnd) {
  drawMeadow(ctx, x, y, rnd, false);
  const cx = x + TILE / 2;
  const cy = y + TILE / 2 + 6;
  const grad = ctx.createRadialGradient(cx - 10, cy - 14, 6, cx, cy, 34);
  grad.addColorStop(0, '#a8a86a');
  grad.addColorStop(0.55, '#7d8a4e');
  grad.addColorStop(1, 'rgba(85,121,60,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 31, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,80,40,0.55)';
  ctx.lineWidth = 1.6;
  for (const [rx, ry] of [[24, 17], [16, 11], [8.5, 5.5]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, rx, ry, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const rx = x + 10 + rnd() * (TILE - 20);
    const ry = y + TILE - 10 - rnd() * 12;
    ctx.fillStyle = '#8d8d84';
    ctx.beginPath();
    ctx.ellipse(rx, ry, 4 + rnd() * 3, 3 + rnd() * 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.ellipse(rx - 1.5, ry - 1.5, 2, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWaterBase(ctx, x, y) {
  const grad = ctx.createLinearGradient(x, y, x + TILE, y + TILE);
  grad.addColorStop(0, '#2a5d84');
  grad.addColorStop(0.5, '#35719c');
  grad.addColorStop(1, '#244f73');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, TILE, TILE);
}

function drawBridge(ctx, x, y, rnd) {
  drawWaterBase(ctx, x, y);
  // stone deck, inset so water shows at the top and bottom edges
  const deckY = y + 7;
  const deckH = TILE - 14;
  const grad = ctx.createLinearGradient(x, deckY, x, deckY + deckH);
  grad.addColorStop(0, '#9a8d78');
  grad.addColorStop(0.5, '#857761');
  grad.addColorStop(1, '#6e6150');
  ctx.fillStyle = grad;
  ctx.fillRect(x - 1, deckY, TILE + 2, deckH);
  ctx.strokeStyle = 'rgba(50,42,30,0.65)';
  ctx.lineWidth = 1.6;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x + (TILE / 4) * i, deckY);
    ctx.lineTo(x + (TILE / 4) * i, deckY + deckH);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x, deckY + deckH / 2);
  ctx.lineTo(x + TILE, deckY + deckH / 2);
  ctx.stroke();
  // rails
  ctx.fillStyle = '#5f4a33';
  ctx.fillRect(x - 1, deckY - 3, TILE + 2, 5);
  ctx.fillRect(x - 1, deckY + deckH - 2, TILE + 2, 5);
  for (const px of [x + 5, x + TILE / 2, x + TILE - 5]) {
    ctx.fillStyle = '#4e3b28';
    ctx.fillRect(px - 2.5, deckY - 7, 5, 9);
    ctx.fillRect(px - 2.5, deckY + deckH - 2, 5, 9);
  }
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = `rgba(40,34,24,${0.12 + rnd() * 0.15})`;
    ctx.beginPath();
    ctx.arc(x + rnd() * TILE, deckY + rnd() * deckH, 2 + rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFort(ctx, x, y, rnd) {
  drawMeadow(ctx, x, y, rnd, true);
  // worn stone floor
  const fx = x + 5;
  const fy = y + 5;
  const fs = TILE - 10;
  const grad = ctx.createLinearGradient(fx, fy, fx, fy + fs);
  grad.addColorStop(0, '#8d887c');
  grad.addColorStop(1, '#6f6a5e');
  ctx.fillStyle = grad;
  roundRect(ctx, fx, fy, fs, fs, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(52,48,40,0.7)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, fx, fy, fs, fs, 5);
  ctx.stroke();
  for (let i = 1; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(fx + (fs / 3) * i, fy);
    ctx.lineTo(fx + (fs / 3) * i, fy + fs);
    ctx.moveTo(fx, fy + (fs / 3) * i);
    ctx.lineTo(fx + fs, fy + (fs / 3) * i);
    ctx.stroke();
  }
  // broken corner walls with battlements
  const wall = (wx, wy, ww, wh) => {
    const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
    g.addColorStop(0, '#a39c8c');
    g.addColorStop(1, '#77705f');
    ctx.fillStyle = g;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeStyle = 'rgba(52,48,40,0.8)';
    ctx.strokeRect(wx, wy, ww, wh);
    ctx.fillStyle = '#8d8674';
    const teeth = Math.max(2, Math.floor(ww / 9));
    for (let i = 0; i < teeth; i++) ctx.fillRect(wx + 2 + i * 9, wy - 5, 5, 5);
  };
  wall(x + 2, y + 6, 26, 9);
  wall(x + TILE - 28, y + 6, 26, 9);
  wall(x + 2, y + TILE - 13, 20, 8);
  // rubble + moss
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(90,110,60,0.6)' : 'rgba(60,56,46,0.55)';
    ctx.beginPath();
    ctx.ellipse(x + 8 + rnd() * (TILE - 16), y + 14 + rnd() * (TILE - 22), 2.5 + rnd() * 3, 1.8 + rnd() * 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // a small pennant on a pole — the banner the squad defends
  ctx.strokeStyle = '#4e3b28';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x + TILE - 11, y + TILE - 6);
  ctx.lineTo(x + TILE - 11, y + 12);
  ctx.stroke();
  ctx.fillStyle = '#c8552e';
  ctx.beginPath();
  ctx.moveTo(x + TILE - 11, y + 12);
  ctx.lineTo(x + TILE + 3, y + 16);
  ctx.lineTo(x + TILE - 11, y + 21);
  ctx.closePath();
  ctx.fill();
}

function buildTerrain() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  // backdrop: dark earth around the map
  const bg = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, 720);
  bg.addColorStop(0, '#33402a');
  bg.addColorStop(1, '#1a2114');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const ch = MAP_ROWS[ty][tx];
      const x = MAP_X + tx * TILE;
      const y = MAP_Y + ty * TILE;
      const rnd = mulberry32(0x9e3779b9 ^ (tx * 131 + ty * 197));
      if (ch === '~') drawWaterBase(ctx, x, y);
      else if (ch === 'B') drawBridge(ctx, x, y, rnd);
      else if (ch === 'F') {
        drawMeadow(ctx, x, y, rnd, true);
        drawPine(ctx, x + 18, y + 34, 0.95, rnd);
        drawPine(ctx, x + 44, y + 30, 1.1, rnd);
        drawPine(ctx, x + 31, y + 52, 0.85, rnd);
      } else if (ch === 'H') drawHill(ctx, x, y, rnd);
      else if (ch === 'R') drawFort(ctx, x, y, rnd);
      else drawMeadow(ctx, x, y, rnd, (tx + ty) % 2 === 0);
    }
  }
  // sandy banks where meadow meets river
  ctx.fillStyle = 'rgba(196,172,120,0.85)';
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      if (MAP_ROWS[ty][tx] !== '~') continue;
      const x = MAP_X + tx * TILE;
      const y = MAP_Y + ty * TILE;
      if (tx > 0 && MAP_ROWS[ty][tx - 1] !== '~' && MAP_ROWS[ty][tx - 1] !== 'B') ctx.fillRect(x, y, 5, TILE);
      if (tx < COLS - 1 && MAP_ROWS[ty][tx + 1] !== '~' && MAP_ROWS[ty][tx + 1] !== 'B') ctx.fillRect(x + TILE - 5, y, 5, TILE);
    }
  }
  // grid + map frame
  ctx.strokeStyle = 'rgba(16,24,12,0.28)';
  ctx.lineWidth = 1;
  for (let tx = 0; tx <= COLS; tx++) {
    ctx.beginPath();
    ctx.moveTo(MAP_X + tx * TILE + 0.5, MAP_Y);
    ctx.lineTo(MAP_X + tx * TILE + 0.5, MAP_Y + ROWS * TILE);
    ctx.stroke();
  }
  for (let ty = 0; ty <= ROWS; ty++) {
    ctx.beginPath();
    ctx.moveTo(MAP_X, MAP_Y + ty * TILE + 0.5);
    ctx.lineTo(MAP_X + COLS * TILE, MAP_Y + ty * TILE + 0.5);
    ctx.stroke();
  }
  ctx.strokeStyle = '#0f1409';
  ctx.lineWidth = 5;
  ctx.strokeRect(MAP_X - 2, MAP_Y - 2, COLS * TILE + 4, ROWS * TILE + 4);
  ctx.strokeStyle = 'rgba(240,196,106,0.55)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(MAP_X - 5, MAP_Y - 5, COLS * TILE + 10, ROWS * TILE + 10);
  return c;
}

// Animated water streaks, drawn over the static river tiles each frame.
function drawWaterAnim(ctx, t) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(MAP_X, MAP_Y, COLS * TILE, ROWS * TILE);
  ctx.clip();
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const ch = MAP_ROWS[ty][tx];
      if (ch !== '~' && ch !== 'B') continue;
      const x = MAP_X + tx * TILE;
      const y = MAP_Y + ty * TILE;
      const rnd = mulberry32(tx * 71 + ty * 137);
      for (let i = 0; i < 3; i++) {
        const baseY = y + 12 + rnd() * (TILE - 24);
        const phase = rnd() * Math.PI * 2;
        const drift = ((t * 14 + phase * 20) % (TILE + 30)) - 15;
        ctx.strokeStyle = 'rgba(190,230,250,0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let s = 0; s <= 4; s++) {
          const sx = x + drift + s * 7;
          const sy = baseY + Math.sin(t * 2.4 + phase + s * 0.9) * 2.2;
          if (s === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ units ---
function drawWeapon(ctx, weapon, trim, t) {
  ctx.lineCap = 'round';
  switch (weapon) {
    case 'sword':
      ctx.strokeStyle = '#d9dee6'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(13, -16); ctx.lineTo(24, -34); ctx.stroke();
      ctx.strokeStyle = '#8a6420'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(9, -20); ctx.lineTo(17, -13); ctx.stroke();
      break;
    case 'spear':
      ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(11, 2); ctx.lineTo(19, -44); ctx.stroke();
      ctx.fillStyle = '#d9dee6';
      ctx.beginPath(); ctx.moveTo(19, -52); ctx.lineTo(23, -42); ctx.lineTo(15, -42); ctx.closePath(); ctx.fill();
      ctx.fillStyle = trim;
      ctx.beginPath(); ctx.moveTo(18, -40); ctx.lineTo(26, -36); ctx.lineTo(17, -33); ctx.closePath(); ctx.fill();
      break;
    case 'bow':
      ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(15, -20, 15, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.2;
      const bx = 15 + Math.cos(1.25) * 15;
      const by = Math.sin(1.25) * 15;
      ctx.beginPath(); ctx.moveTo(bx, -20 - by); ctx.lineTo(bx, -20 + by); ctx.stroke();
      break;
    case 'fire': {
      ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(12, 2); ctx.lineTo(17, -38); ctx.stroke();
      const flick = 1 + Math.sin(t * 9) * 0.16;
      const glow = ctx.createRadialGradient(17, -43, 1, 17, -43, 13 * flick);
      glow.addColorStop(0, 'rgba(255,220,150,0.95)');
      glow.addColorStop(0.4, 'rgba(255,140,50,0.75)');
      glow.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(17, -43, 13 * flick, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'mace':
      ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(12, -8); ctx.lineTo(19, -28); ctx.stroke();
      ctx.fillStyle = '#c9ced8';
      ctx.beginPath(); ctx.arc(20, -32, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(18, -34, 2, 0, Math.PI * 2); ctx.fill();
      break;
    case 'claw':
      ctx.strokeStyle = '#e6e2d4'; ctx.lineWidth = 2.4;
      for (const dy of [-4, 0, 4]) {
        ctx.beginPath(); ctx.moveTo(13, -14 + dy); ctx.lineTo(24, -18 + dy * 1.5); ctx.stroke();
      }
      break;
    case 'club':
      ctx.strokeStyle = '#6e4f30'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(13, -10); ctx.lineTo(22, -32); ctx.stroke();
      ctx.fillStyle = '#7d5c38';
      ctx.beginPath(); ctx.arc(23, -35, 6.5, 0, Math.PI * 2); ctx.fill();
      break;
    case 'spit':
      ctx.fillStyle = 'rgba(200,226,107,0.85)';
      ctx.beginPath(); ctx.ellipse(10, -26, 5.5, 7, 0.3, 0, Math.PI * 2); ctx.fill();
      break;
    default:
      break;
  }
}

function drawHeadgear(ctx, classKey, def) {
  switch (classKey) {
    case 'knight': {
      const g = ctx.createLinearGradient(-9, -48, 9, -34);
      g.addColorStop(0, '#c9ced8'); g.addColorStop(1, '#7d8494');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, -39, 9.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(-9.5, -40, 19, 3.4);
      ctx.fillStyle = '#c8552e';
      ctx.beginPath();
      ctx.moveTo(0, -49); ctx.quadraticCurveTo(-12, -52, -15, -42);
      ctx.quadraticCurveTo(-7, -45, 0, -44); ctx.closePath(); ctx.fill();
      break;
    }
    case 'lancer':
      ctx.fillStyle = def.cloak;
      ctx.beginPath(); ctx.arc(0, -40, 9, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = def.trim; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, -40, 9, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      break;
    case 'archer':
    case 'shade':
    case 'husk':
      ctx.fillStyle = shade(def.cloak, -18);
      ctx.beginPath();
      ctx.moveTo(-10, -30);
      ctx.quadraticCurveTo(-11, -50, 0, -51);
      ctx.quadraticCurveTo(11, -50, 10, -30);
      ctx.quadraticCurveTo(5, -35, 0, -35);
      ctx.quadraticCurveTo(-5, -35, -10, -30);
      ctx.closePath(); ctx.fill();
      break;
    case 'pyro':
      ctx.fillStyle = '#5c2a20';
      ctx.beginPath();
      ctx.moveTo(-12, -42); ctx.lineTo(3, -64); ctx.lineTo(11, -42); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6e3428';
      ctx.beginPath(); ctx.ellipse(0, -42, 13, 3.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = def.trim;
      ctx.fillRect(-8, -45, 17, 3);
      break;
    case 'cleric':
      ctx.strokeStyle = '#d8a84a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -41, 8.6, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      ctx.fillStyle = '#f0c46a';
      ctx.beginPath(); ctx.arc(0, -49.5, 2.6, 0, Math.PI * 2); ctx.fill();
      break;
    case 'brute':
      ctx.strokeStyle = '#e6dcc4'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-8, -44); ctx.quadraticCurveTo(-16, -50, -15, -58); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -44); ctx.quadraticCurveTo(16, -50, 15, -58); ctx.stroke();
      break;
    default:
      break;
  }
}

function drawUnit(ctx, unit, t) {
  const def = CLASSES[unit.classKey];
  const bob = Math.sin(t * 2.2 + unit.bobPhase) * 1.6;
  const cx = unit.px + (unit.ox || 0);
  const feetY = unit.py + 22 + (unit.oy || 0);
  const scale = unit.classKey === 'brute' ? 1.22 : 1;

  ctx.save();
  ctx.globalAlpha = unit.alpha;
  // ground shadow
  ctx.fillStyle = 'rgba(12,18,8,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, feetY + 2, 17 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(cx, feetY + bob);
  ctx.scale(unit.face * scale, scale);

  // cloak body
  const grad = ctx.createLinearGradient(-14, -38, 14, 0);
  grad.addColorStop(0, shade(def.cloak, 26));
  grad.addColorStop(0.5, def.cloak);
  grad.addColorStop(1, shade(def.cloak, -30));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-8, -36);
  ctx.quadraticCurveTo(-15, -18, -13, 0);
  ctx.quadraticCurveTo(0, 3.5, 13, 0);
  ctx.quadraticCurveTo(15, -18, 8, -36);
  ctx.quadraticCurveTo(0, -40, -8, -36);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // trim hem + belt + emblem
  ctx.strokeStyle = def.trim;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-12.4, -3.4);
  ctx.quadraticCurveTo(0, 0.4, 12.4, -3.4);
  ctx.stroke();
  ctx.fillStyle = 'rgba(40,28,16,0.85)';
  ctx.fillRect(-9.5, -19, 19, 4);
  ctx.fillStyle = def.trim;
  ctx.beginPath();
  ctx.arc(0, -27, 3.2, 0, Math.PI * 2);
  ctx.fill();
  // shoulders (brute gets pauldrons)
  if (unit.classKey === 'brute' || unit.classKey === 'knight') {
    ctx.fillStyle = unit.classKey === 'knight' ? '#9aa2b2' : shade(def.cloak, -22);
    for (const sx of [-11, 11]) {
      ctx.beginPath();
      ctx.arc(sx, -33, 6.4, Math.PI, 0);
      ctx.fill();
    }
  }
  // head
  ctx.fillStyle = def.skin;
  ctx.beginPath();
  ctx.arc(0, -41, 8.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // eyes (shade glows)
  if (unit.classKey === 'shade') {
    ctx.fillStyle = '#b8a8ff';
    ctx.shadowColor = '#8a7ad8';
    ctx.shadowBlur = 6;
  } else {
    ctx.fillStyle = '#26221c';
  }
  for (const ex of [-3, 3.4]) {
    ctx.beginPath();
    ctx.arc(ex, -40.5, 1.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  drawHeadgear(ctx, unit.classKey, def);
  drawWeapon(ctx, def.weapon, def.trim, t);

  // hit flash
  if (unit.flash > 0.02) {
    ctx.globalAlpha = unit.alpha * Math.min(0.85, unit.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, -26, 17, 27, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = unit.alpha;
  }
  ctx.restore();

  // acted: grey veil + check
  if (unit.acted && unit.side === 'player' && unit.alpha > 0.9) {
    ctx.save();
    ctx.fillStyle = 'rgba(30,30,34,0.42)';
    roundRect(ctx, cx - 17, feetY - 56, 34, 58, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,240,230,0.9)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 7, feetY - 24);
    ctx.lineTo(cx - 2, feetY - 18);
    ctx.lineTo(cx + 8, feetY - 31);
    ctx.stroke();
    ctx.restore();
  }

  // HP bar + team pip (screen space, above the head)
  if (unit.alpha > 0.5) {
    const bw = 42;
    const bx = cx - bw / 2;
    const by = feetY - 66 * scale + bob;
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = 'rgba(10,10,10,0.72)';
    roundRect(ctx, bx - 1.5, by - 1.5, bw + 3, 9, 3);
    ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#7ec850' : frac > 0.25 ? '#e8b84a' : '#e05a3a';
    if (frac > 0) {
      roundRect(ctx, bx, by, Math.max(3, bw * frac), 6, 2.5);
      ctx.fill();
    }
    ctx.fillStyle = unit.side === 'player' ? '#f0c46a' : '#b8a8ff';
    ctx.beginPath();
    ctx.moveTo(cx, by - 8);
    ctx.lineTo(cx - 4.5, by - 13);
    ctx.lineTo(cx + 4.5, by - 13);
    ctx.closePath();
    ctx.fill();
  }
}

// -------------------------------------------------------------- overlays ---
function drawBanner(ctx, banner, t) {
  if (!banner) return;
  const age = t - banner.at;
  const dur = 1.5;
  if (age > dur) return;
  const inK = Math.min(1, age / 0.22);
  const outK = Math.min(1, (dur - age) / 0.3);
  const alpha = Math.min(inK, outK);
  const slide = (1 - inK) * 60;
  ctx.save();
  ctx.globalAlpha = alpha;
  const y = 356 + slide;
  const grad = ctx.createLinearGradient(0, y - 52, 0, y + 52);
  grad.addColorStop(0, 'rgba(24,18,10,0)');
  grad.addColorStop(0.25, 'rgba(24,18,10,0.88)');
  grad.addColorStop(0.75, 'rgba(24,18,10,0.88)');
  grad.addColorStop(1, 'rgba(24,18,10,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, y - 52, W, 104);
  ctx.fillStyle = banner.color;
  ctx.fillRect(120, y - 34, W - 240, 2);
  ctx.fillRect(120, y + 32, W - 240, 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = banner.color;
  ctx.font = '700 44px Georgia, "Times New Roman", serif';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 8;
  ctx.fillText(banner.text, W / 2, y + 6);
  ctx.shadowBlur = 0;
  ctx.font = '15px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#e8dcc4';
  ctx.fillText(banner.sub || '', W / 2, y + 27);
  ctx.restore();
}

function drawTitle(ctx, t, roster) {
  ctx.save();
  const veil = ctx.createLinearGradient(0, 0, 0, H);
  veil.addColorStop(0, 'rgba(14,12,8,0.72)');
  veil.addColorStop(0.45, 'rgba(14,12,8,0.55)');
  veil.addColorStop(1, 'rgba(14,12,8,0.82)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#b39b6d';
  ctx.font = '600 16px "Segoe UI", Arial, sans-serif';
  ctx.fillText('A  T U R N - B A S E D   T A C T I C S   S K I R M I S H', W / 2, 196);
  ctx.font = '700 92px Georgia, "Times New Roman", serif';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#f0c46a';
  ctx.fillText('ASHEN BANNER', W / 2, 282);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#c8552e';
  ctx.fillRect(W / 2 - 190, 302, 380, 3);
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillStyle = '#e8dcc4';
  ctx.fillText('Five wardens. One bridge. The tide is coming over the ford.', W / 2, 342);

  // squad legend chips
  const chipW = 158;
  const startX = W / 2 - (chipW * roster.length) / 2;
  roster.forEach((entry, i) => {
    const def = CLASSES[entry.classKey];
    const x = startX + i * chipW + 6;
    const y = 392;
    ctx.fillStyle = 'rgba(24,18,10,0.78)';
    roundRect(ctx, x, y, chipW - 12, 92, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,196,106,0.4)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, x, y, chipW - 12, 92, 10);
    ctx.stroke();
    ctx.fillStyle = def.cloak;
    ctx.beginPath();
    ctx.arc(x + (chipW - 12) / 2, y + 26, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = def.trim;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#f5e9cf';
    ctx.font = '700 16px Georgia, serif';
    ctx.fillText(entry.name, x + (chipW - 12) / 2, y + 58);
    ctx.font = '12px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#b39b6d';
    ctx.fillText(def.label, x + (chipW - 12) / 2, y + 76);
  });

  const pulse = 0.65 + Math.sin(t * 3.2) * 0.35;
  ctx.globalAlpha = pulse;
  ctx.font = '700 24px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#fff3d8';
  ctx.fillText('Click or press Enter to begin', W / 2, 572);
  ctx.globalAlpha = 1;
  ctx.font = '14.5px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#c9b489';
  ctx.fillText('Mouse or WASD + Enter · Esc cancels · E ends the turn · M mutes', W / 2, 606);
  ctx.fillText('Forest and forts soak damage. Archers strike from afar. Keep Wren alive.', W / 2, 632);
  ctx.restore();
}

function drawEnd(ctx, state, t) {
  ctx.save();
  ctx.fillStyle = state.won ? 'rgba(20,26,12,0.68)' : 'rgba(26,12,10,0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = '700 84px Georgia, "Times New Roman", serif';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = state.won ? '#b7e26b' : '#f0927a';
  ctx.fillText(state.won ? 'VICTORY' : 'DEFEAT', W / 2, 300);
  ctx.shadowBlur = 0;
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillStyle = '#e8dcc4';
  ctx.fillText(
    state.won ? 'The ford is held. The banner still flies over the river.' : 'The tide takes the bridge, and the banner with it.',
    W / 2, 344,
  );
  ctx.font = '17px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#d8c69c';
  const lines = [
    `Turns fought: ${state.turn}`,
    `Tideborn felled: ${state.stats.kills}    Wardens lost: ${state.stats.lost}`,
    `Squad standing: ${state.units.filter((u) => u.side === 'player' && u.hp > 0).length} of 5`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 404 + i * 30));
  const pulse = 0.65 + Math.sin(t * 3.2) * 0.35;
  ctx.globalAlpha = pulse;
  ctx.font = '700 23px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#fff3d8';
  ctx.fillText('Click or press Enter to play again', W / 2, 548);
  ctx.restore();
}

function drawBars(ctx, state) {
  // top bar
  const grad = ctx.createLinearGradient(0, 0, 0, 88);
  grad.addColorStop(0, '#2e2417');
  grad.addColorStop(1, '#20180e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 88);
  ctx.fillStyle = '#c8552e';
  ctx.fillRect(0, 86, W, 2.5);
  ctx.textAlign = 'left';
  ctx.font = '700 27px Georgia, serif';
  ctx.fillStyle = '#f0c46a';
  ctx.fillText('ASHEN BANNER', 32, 42);
  ctx.font = '13px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#b39b6d';
  ctx.fillText('Hold the ford — defeat every Tideborn', 32, 66);
  ctx.textAlign = 'right';
  const phaseText = state.screen === 'title' ? 'THE FORD AT DUSK'
    : state.phase === 'player' ? 'PLAYER PHASE' : 'ENEMY PHASE';
  ctx.font = '700 24px Georgia, serif';
  ctx.fillStyle = state.phase === 'player' ? '#8fd8e8' : '#f0927a';
  ctx.fillText(phaseText, W - 32, 42);
  ctx.font = '14px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#d8c69c';
  const foes = state.units.filter((u) => u.side === 'enemy' && u.hp > 0).length;
  ctx.fillText(`Turn ${state.turn} · Tideborn remaining: ${foes}`, W - 32, 66);
  // bottom strip
  ctx.fillStyle = '#20180e';
  ctx.fillRect(0, MAP_Y + ROWS * TILE + 12, W, H - (MAP_Y + ROWS * TILE + 12));
  ctx.fillStyle = '#c8552e';
  ctx.fillRect(0, MAP_Y + ROWS * TILE + 12, W, 2);
  ctx.textAlign = 'center';
  ctx.font = '14px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#b39b6d';
  ctx.fillText(state.hint || '', W / 2, MAP_Y + ROWS * TILE + 40);
}

// ------------------------------------------------------------------ frame ---
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const terrain = buildTerrain();

  function draw(state, t) {
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(terrain, 0, 0);
    drawBars(ctx, state);

    ctx.save();
    if (state.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    drawWaterAnim(ctx, t);

    // highlights
    const hl = state.highlights;
    if (hl) {
      for (const key of hl.attack) {
        if (hl.move.has(key)) continue;
        const [tx, ty] = key.split(',').map(Number);
        ctx.fillStyle = 'rgba(255,52,32,0.42)';
        roundRect(ctx, MAP_X + tx * TILE + 3, MAP_Y + ty * TILE + 3, TILE - 6, TILE - 6, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,110,80,0.85)';
        ctx.lineWidth = 1.6;
        roundRect(ctx, MAP_X + tx * TILE + 3, MAP_Y + ty * TILE + 3, TILE - 6, TILE - 6, 7);
        ctx.stroke();
      }
      for (const key of hl.move) {
        const [tx, ty] = key.split(',').map(Number);
        ctx.fillStyle = 'rgba(66,150,255,0.40)';
        roundRect(ctx, MAP_X + tx * TILE + 3, MAP_Y + ty * TILE + 3, TILE - 6, TILE - 6, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(170,215,255,0.85)';
        ctx.lineWidth = 1.6;
        roundRect(ctx, MAP_X + tx * TILE + 3, MAP_Y + ty * TILE + 3, TILE - 6, TILE - 6, 7);
        ctx.stroke();
      }
      if (hl.path && hl.path.length > 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        for (const p of hl.path.slice(1)) {
          ctx.beginPath();
          ctx.arc(MAP_X + p.x * TILE + TILE / 2, MAP_Y + p.y * TILE + TILE / 2, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // keyboard / hover cursor
    if (state.screen === 'battle' && state.cursor) {
      const { x, y } = state.cursor;
      const px = MAP_X + x * TILE;
      const py = MAP_Y + y * TILE;
      const a = 0.65 + Math.sin(t * 5) * 0.3;
      ctx.strokeStyle = `rgba(255,240,200,${a})`;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      const L = 15;
      const corners = [[px + 2, py + 2, 1, 1], [px + TILE - 2, py + 2, -1, 1], [px + 2, py + TILE - 2, 1, -1], [px + TILE - 2, py + TILE - 2, -1, -1]];
      for (const [cx, cy, sx, sy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * L, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + sy * L);
        ctx.stroke();
      }
    }

    // selection + target rings under units
    for (const unit of state.units) {
      if (unit.hp <= 0 && unit.alpha <= 0) continue;
      const isSel = state.selectedId === unit.id;
      const isTarget = state.targetIds && state.targetIds.has(unit.id);
      const isHealTarget = state.healTargetIds && state.healTargetIds.has(unit.id);
      if (!isSel && !isTarget && !isHealTarget) continue;
      const pulse = 1 + Math.sin(t * 6) * 0.07;
      ctx.strokeStyle = isSel ? '#f0c46a' : isHealTarget ? '#7ec850' : '#ff5a3a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(unit.px, unit.py + 24, 24 * pulse, 9 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (isTarget) {
        ctx.strokeStyle = 'rgba(255,90,58,0.85)';
        ctx.lineWidth = 2.4;
        for (const [dx, dy] of [[0, -34], [0, 34], [-30, 0], [30, 0]]) {
          ctx.beginPath();
          ctx.moveTo(unit.px + dx * 0.78, unit.py + dy * 0.78);
          ctx.lineTo(unit.px + dx, unit.py + dy);
          ctx.stroke();
        }
      }
    }

    // units, back to front
    const sorted = [...state.units].sort((a, b) => a.py - b.py);
    for (const unit of sorted) {
      if (unit.alpha <= 0) continue;
      drawUnit(ctx, unit, t);
    }

    // particles
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // floating combat text
    ctx.textAlign = 'center';
    for (const f of state.floats) {
      const age = t - f.at;
      const alpha = Math.max(0, 1 - age / 1.15);
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${f.size || 24}px Georgia, serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(10,8,4,0.85)';
      const fy = f.y - age * 44;
      ctx.strokeText(f.text, f.x, fy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, fy);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    drawBanner(ctx, state.banner, t);
    if (state.screen === 'title') drawTitle(ctx, t, state.titleRoster);
    if (state.screen === 'over') drawEnd(ctx, state, t);
  }

  return { draw };
}
