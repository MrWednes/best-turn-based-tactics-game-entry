// Ashen Banner — battle logic: turn state machine, pathfinding, combat, enemy AI, input.
// Rendering is delegated to render.js; this file owns the rules and the DOM panel.

import { COLS, ROWS, TILE, MAP_X, MAP_Y, MAP_ROWS, TERRAIN, CLASSES, PLAYER_ROSTER, ENEMY_ROSTER } from './data.js';
import { createRenderer } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const $ = (id) => document.getElementById(id);
const els = {
  phase: $('phaseLabel'), turn: $('turnLabel'), message: $('message'),
  badge: $('unitBadge'), unitName: $('unitName'), unitClass: $('unitClass'),
  hpBar: $('hpBar'), hpText: $('hpText'), terrain: $('terrainInfo'),
  atk: $('stAtk'), def: $('stDef'), move: $('stMove'), range: $('stRange'),
  heal: $('stHeal'), state: $('stState'), roster: $('roster'),
  attackBtn: $('attackBtn'), healBtn: $('healBtn'), waitBtn: $('waitBtn'),
  endTurnBtn: $('endTurnBtn'), muteBtn: $('muteBtn'),
};

// ------------------------------------------------------------------ state ---
const G = {
  screen: 'title', won: false, over: false,
  phase: 'player', turn: 1,
  units: [], selectedId: null, inspectId: null,
  targetIds: new Set(), healTargetIds: new Set(),
  highlights: null, cursor: { x: 2, y: 4 },
  banner: null, floats: [], particles: [], shake: 0,
  hint: '', stats: { kills: 0, lost: 0 },
  titleRoster: PLAYER_ROSTER.map(([classKey, name]) => ({ classKey, name })),
};
let mode = 'idle';           // idle | selected | moved | targeting | healing
let busy = false;            // an animation or the enemy phase is running
let reachable = null;        // Map key -> {x, y, cost, path} for the selected unit
let origin = null;           // tile the selected unit stood on before moving

const key = (x, y) => `${x},${y}`;
const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const terrainAt = (x, y) => TERRAIN[MAP_ROWS[y][x]];
const tileCenter = (x, y) => ({ px: MAP_X + x * TILE + TILE / 2, py: MAP_Y + y * TILE + TILE / 2 });
const unitAt = (x, y) => G.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
const byId = (id) => G.units.find((u) => u.id === id) || null;
const alive = (side) => G.units.filter((u) => u.side === side && u.hp > 0);
const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
const now = () => performance.now() / 1000;

function buildUnits() {
  let id = 1;
  const make = ([classKey, name, x, y], side) => {
    const def = CLASSES[classKey];
    const { px, py } = tileCenter(x, y);
    return {
      id: id++, classKey, name, side, x, y, px, py,
      hp: def.hp, maxHp: def.hp, atk: def.atk, def: def.def,
      move: def.move, range: def.range, heal: def.heal,
      acted: false, face: side === 'player' ? 1 : -1,
      alpha: 1, flash: 0, ox: 0, oy: 0, bobPhase: Math.random() * Math.PI * 2,
    };
  };
  G.units = [
    ...PLAYER_ROSTER.map((r) => make(r, 'player')),
    ...ENEMY_ROSTER.map((r) => make(r, 'enemy')),
  ];
}

// -------------------------------------------------------------- animation ---
const tweens = [];
function tween(durMs, update) {
  return new Promise((resolve) => {
    tweens.push({ start: performance.now(), dur: durMs, update, resolve });
  });
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

function burst(x, y, color, count = 14, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    G.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      life: 0.55 + Math.random() * 0.4, maxLife: 0.9,
      r: 2 + Math.random() * 3, color, grav: 340,
    });
  }
}

function floatText(x, y, text, color, size = 25) {
  G.floats.push({ x, y, text, color, size, at: now() });
}

async function animateMove(unit, path) {
  for (const step of path.slice(1)) {
    const from = { px: unit.px, py: unit.py };
    const to = tileCenter(step.x, step.y);
    if (to.px !== from.px) unit.face = to.px > from.px ? 1 : -1;
    sfx.step();
    await tween(105, (k) => {
      const e = easeInOut(k);
      unit.px = from.px + (to.px - from.px) * e;
      unit.py = from.py + (to.py - from.py) * e - Math.sin(k * Math.PI) * 5;
    });
    unit.x = step.x;
    unit.y = step.y;
    unit.px = to.px;
    unit.py = to.py;
  }
}

// ------------------------------------------------------------ pathfinding ---
// Dijkstra over movement costs. Foes block passage entirely; allies may be
// passed through but nobody may stop on an occupied tile.
function reachableTiles(unit) {
  const dist = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > dist.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const stepCost = terrainAt(nx, ny).cost;
      if (!Number.isFinite(stepCost)) continue;
      const occupant = unitAt(nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const next = cur.cost + stepCost;
      if (next > unit.move) continue;
      if (next < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), next);
        prev.set(key(nx, ny), key(cur.x, cur.y));
        queue.push({ x: nx, y: ny, cost: next });
      }
    }
  }
  const result = new Map();
  for (const [k, cost] of dist) {
    const [x, y] = k.split(',').map(Number);
    const occupant = unitAt(x, y);
    if (occupant && occupant.id !== unit.id) continue; // pass-through only
    const path = [];
    let cursorKey = k;
    while (cursorKey) {
      const [px, py] = cursorKey.split(',').map(Number);
      path.unshift({ x: px, y: py });
      cursorKey = prev.get(cursorKey);
    }
    result.set(k, { x, y, cost, path });
  }
  return result;
}

function attackTilesFrom(reach, range) {
  const tiles = new Set();
  for (const tile of reach.values()) {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const d = manhattan(tile.x, tile.y, x, y);
        if (d >= range[0] && d <= range[1]) tiles.add(key(x, y));
      }
    }
  }
  return tiles;
}

function unitsInBand(unit, x, y, side, band = unit.range) {
  return G.units.filter((u) => {
    if (u.side !== side || u.hp <= 0) return false;
    const d = manhattan(x, y, u.x, u.y);
    return d >= band[0] && d <= band[1];
  });
}

// ----------------------------------------------------------------- combat ---
function expectedDamage(attacker, defender, defenderTile = defender) {
  const cover = attacker.classKey === 'pyro' ? 0 : terrainAt(defenderTile.x, defenderTile.y).def;
  return Math.max(1, attacker.atk - defender.def - cover);
}

async function strike(attacker, defender) {
  attacker.face = defender.px >= attacker.px ? 1 : -1;
  const weapon = CLASSES[attacker.classKey].weapon;
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const dmg = Math.max(1, expectedDamage(attacker, defender) + [-1, 0, 0, 1][Math.floor(Math.random() * 4)]);

  if (dist > 1) {
    // ranged: loose a projectile, impact on arrival
    sfx[weapon]();
    const from = { x: attacker.px + attacker.face * 14, y: attacker.py - 30 };
    const to = { x: defender.px, y: defender.py - 26 };
    const proj = {
      x: from.x, y: from.y, vx: 0, vy: 0, life: 10, maxLife: 10,
      r: weapon === 'fire' ? 6 : 3.5,
      color: weapon === 'fire' ? '#ffb35c' : weapon === 'spit' ? '#c8e26b' : '#f2ead8',
      grav: 0,
    };
    G.particles.push(proj);
    await tween(240, (k) => {
      proj.x = from.x + (to.x - from.x) * k;
      proj.y = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 26;
    });
    proj.life = 0;
  } else {
    // melee: lunge in, strike, step back
    const dx = Math.sign(defender.px - attacker.px) * 20;
    const dy = Math.sign(defender.py - attacker.py) * 12;
    await tween(110, (k) => { attacker.ox = dx * easeInOut(k); attacker.oy = dy * easeInOut(k); });
    sfx[weapon]();
  }

  defender.flash = 1;
  G.shake = Math.max(G.shake, 6);
  defender.hp = Math.max(0, defender.hp - dmg);
  floatText(defender.px, defender.py - 62, `-${dmg}`, defender.side === 'player' ? '#ff9a7a' : '#ffe28a', 27);
  burst(defender.px, defender.py - 26, weapon === 'fire' ? '#ff9a4a' : '#e8dcc4', 16, 150);
  updatePanel();

  if (dist <= 1) {
    await tween(150, (k) => {
      attacker.ox = Math.sign(defender.px - attacker.px) * 20 * (1 - easeInOut(k));
      attacker.oy = Math.sign(defender.py - attacker.py) * 12 * (1 - easeInOut(k));
    });
    attacker.ox = 0;
    attacker.oy = 0;
  }

  if (defender.hp <= 0) {
    if (defender.side === 'enemy') G.stats.kills++;
    else G.stats.lost++;
    sfx.death();
    burst(defender.px, defender.py - 24, defender.side === 'player' ? '#8fd8e8' : '#b8a8ff', 26, 170);
    floatText(defender.px, defender.py - 84, defender.side === 'player' ? 'FALLEN' : 'FELLED', '#f5e9cf', 19);
    await tween(520, (k) => { defender.alpha = 1 - k; });
    defender.alpha = 0;
    return true;
  }
  await wait(160);
  return false;
}

// Attacker strikes; a surviving defender in range strikes back.
async function exchange(attacker, defender) {
  const died = await strike(attacker, defender);
  if (died || attacker.hp <= 0) return;
  const d = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (d >= defender.range[0] && d <= defender.range[1]) {
    await wait(140);
    await strike(defender, attacker);
  }
}

async function animateHeal(healer, target) {
  healer.face = target.px >= healer.px ? 1 : -1;
  sfx.heal();
  const amount = Math.min(healer.heal, target.maxHp - target.hp);
  for (let i = 0; i < 18; i++) {
    G.particles.push({
      x: target.px + (Math.random() - 0.5) * 36, y: target.py + 8 - Math.random() * 14,
      vx: (Math.random() - 0.5) * 22, vy: -46 - Math.random() * 40,
      life: 0.8 + Math.random() * 0.4, maxLife: 1.1, r: 2.4 + Math.random() * 2.2,
      color: '#a8e88a', grav: -30,
    });
  }
  target.hp += amount;
  floatText(target.px, target.py - 62, `+${amount}`, '#a8e88a', 26);
  updatePanel();
  await wait(480);
}

function checkEnd() {
  if (G.over) return true;
  if (alive('enemy').length === 0) {
    G.over = true;
    G.won = true;
    return true;
  }
  if (alive('player').length === 0) {
    G.over = true;
    G.won = false;
    return true;
  }
  return false;
}

async function finishBattle() {
  clearSelection();
  G.banner = {
    text: G.won ? 'VICTORY' : 'DEFEAT',
    sub: G.won ? 'The ford is held' : 'The banner falls',
    color: G.won ? '#b7e26b' : '#f0927a',
    at: now(),
  };
  if (G.won) sfx.victory(); else sfx.defeat();
  G.hint = G.won ? 'The wardens hold the bridge.' : 'The tide takes the ford.';
  updatePanel();
  await wait(1500);
  G.screen = 'over';
  busy = false;
  updatePanel();
}

// ------------------------------------------------------------- player flow ---
function setMessage(text) {
  els.message.textContent = text;
}

function clearSelection() {
  G.selectedId = null;
  G.targetIds = new Set();
  G.healTargetIds = new Set();
  G.highlights = null;
  reachable = null;
  origin = null;
  mode = 'idle';
}

function selectUnit(unit) {
  G.selectedId = unit.id;
  G.inspectId = unit.id;
  reachable = reachableTiles(unit);
  G.highlights = {
    move: new Set(reachable.keys()),
    attack: attackTilesFrom(reachable, unit.range),
    path: [],
  };
  G.targetIds = new Set();
  G.healTargetIds = new Set();
  mode = 'selected';
  sfx.select();
  setMessage(`${unit.name} ready — blue is reach, red is strike range. Click a blue tile.`);
  G.hint = 'Blue: move range · Red: strike range · Esc: cancel';
  updatePanel();
}

async function moveSelectedTo(x, y) {
  const unit = byId(G.selectedId);
  const dest = reachable.get(key(x, y));
  if (!unit || !dest) return;
  busy = true;
  origin = { x: unit.x, y: unit.y };
  G.highlights = null;
  updatePanel();
  await animateMove(unit, dest.path);
  mode = 'moved';
  refreshTargets(unit);
  busy = false;
  const foes = G.targetIds.size;
  const heals = G.healTargetIds.size;
  if (foes > 0) setMessage(`${unit.name} in position — click a ringed foe to strike, or press Attack.`);
  else if (heals > 0) setMessage(`${unit.name} can mend a wounded ally — click them, or press Heal.`);
  else setMessage(`No foe in reach. ${unit.name} can Wait here${unit.heal ? ', or heal an ally' : ''} — Esc undoes the move.`);
  G.hint = 'Click a ringed target · Wait ends the unit · Esc undoes the move';
  updatePanel();
}

function refreshTargets(unit) {
  G.targetIds = new Set(unitsInBand(unit, unit.x, unit.y, 'enemy').map((u) => u.id));
  G.healTargetIds = unit.heal > 0
    ? new Set(unitsInBand(unit, unit.x, unit.y, 'player', [1, 2]).filter((u) => u.hp < u.maxHp).map((u) => u.id))
    : new Set();
}

async function finishUnitAction(unit) {
  unit.acted = true;
  clearSelection();
  G.inspectId = unit.id;
  updatePanel();
  if (checkEnd()) {
    await finishBattle();
    return;
  }
  if (alive('player').every((u) => u.acted)) {
    setMessage('Every warden has acted — the Tideborn answer.');
    busy = true;
    updatePanel();
    await wait(650);
    busy = false;
    await endPlayerPhase();
  } else {
    setMessage('Choose the next warden.');
    G.hint = 'Select a warden to move';
    updatePanel();
  }
}

async function doAttack(target) {
  const unit = byId(G.selectedId);
  if (!unit || busy) return;
  busy = true;
  G.targetIds = new Set();
  G.healTargetIds = new Set();
  updatePanel();
  await exchange(unit, target);
  busy = false;
  await finishUnitAction(unit);
}

async function doHeal(target) {
  const unit = byId(G.selectedId);
  if (!unit || busy) return;
  busy = true;
  G.targetIds = new Set();
  G.healTargetIds = new Set();
  updatePanel();
  await animateHeal(unit, target);
  busy = false;
  await finishUnitAction(unit);
}

async function doWait() {
  const unit = byId(G.selectedId);
  if (!unit || busy) return;
  sfx.cancel();
  await finishUnitAction(unit);
}

function cancel() {
  if (busy || G.phase !== 'player' || G.screen !== 'battle') return;
  if (mode === 'targeting' || mode === 'healing') {
    mode = 'moved';
    sfx.cancel();
    setMessage('Choose an action, or click a ringed target directly.');
    updatePanel();
  } else if (mode === 'moved') {
    const unit = byId(G.selectedId);
    if (unit && origin) {
      unit.x = origin.x;
      unit.y = origin.y;
      const { px, py } = tileCenter(unit.x, unit.y);
      unit.px = px;
      unit.py = py;
      sfx.cancel();
      selectUnit(unit);
      setMessage(`${unit.name} steps back. Choose another destination.`);
    }
  } else if (mode === 'selected') {
    clearSelection();
    sfx.cancel();
    setMessage('Choose a warden.');
    G.hint = 'Select a warden to move';
    updatePanel();
  }
}

// -------------------------------------------------------------- enemy AI ---
// Each Tideborn scores every tile it can reach against every warden it could
// strike from there: damage and kills count for it, counterattack damage and
// poor cover count against it. With nothing in reach it advances on the
// nearest warden, preferring covered ground.
async function enemyPhase() {
  for (const enemy of alive('enemy')) {
    if (G.over) break;
    const reach = reachableTiles(enemy);
    let best = null;
    for (const tile of reach.values()) {
      for (const target of unitsInBand(enemy, tile.x, tile.y, 'player')) {
        const dmg = expectedDamage(enemy, target);
        let counter = 0;
        const d = manhattan(tile.x, tile.y, target.x, target.y);
        if (dmg < target.hp && d >= target.range[0] && d <= target.range[1]) {
          counter = expectedDamage(target, enemy, tile);
        }
        const score = dmg * 2.2
          + (dmg >= target.hp ? 60 : 0)
          + (target.maxHp - target.hp) * 0.35
          - counter * 1.3
          + terrainAt(tile.x, tile.y).def * 1.6
          - tile.cost * 0.05;
        if (!best || score > best.score) best = { tile, target, score };
      }
    }

    if (best && best.score > -8) {
      if (best.tile.x !== enemy.x || best.tile.y !== enemy.y) {
        await animateMove(enemy, best.tile.path);
      }
      await wait(120);
      await exchange(enemy, best.target);
    } else {
      // advance toward the nearest warden
      let advance = null;
      for (const tile of reach.values()) {
        const nearest = Math.min(...alive('player').map((p) => manhattan(tile.x, tile.y, p.x, p.y)));
        const score = -nearest * 10 + terrainAt(tile.x, tile.y).def * 1.6 - tile.cost * 0.05;
        if (!advance || score > advance.score) advance = { tile, score, nearest };
      }
      const currentNearest = Math.min(...alive('player').map((p) => manhattan(enemy.x, enemy.y, p.x, p.y)));
      if (advance && advance.nearest < currentNearest
          && (advance.tile.x !== enemy.x || advance.tile.y !== enemy.y)) {
        await animateMove(enemy, advance.tile.path);
      }
    }
    updatePanel();
    if (checkEnd()) break;
    await wait(170);
  }
}

function fortHeals(side) {
  for (const unit of alive(side)) {
    const t = terrainAt(unit.x, unit.y);
    if (t.heal > 0 && unit.hp < unit.maxHp) {
      const amount = Math.min(t.heal, unit.maxHp - unit.hp);
      unit.hp += amount;
      floatText(unit.px, unit.py - 62, `+${amount}`, '#a8e88a', 21);
    }
  }
}

async function endPlayerPhase() {
  if (busy || G.screen !== 'battle' || G.phase !== 'player' || G.over) return;
  busy = true;
  clearSelection();
  G.phase = 'enemy';
  G.banner = { text: 'ENEMY PHASE', sub: `Turn ${G.turn} — the Tideborn advance`, color: '#f0927a', at: now() };
  G.hint = 'The Tideborn advance…';
  setMessage('Enemy phase — hold your ground.');
  sfx.phaseEnemy();
  updatePanel();
  await wait(950);
  fortHeals('enemy');
  await enemyPhase();
  if (checkEnd()) {
    await finishBattle();
    return;
  }
  G.turn++;
  G.phase = 'player';
  for (const unit of alive('player')) unit.acted = false;
  fortHeals('player');
  G.banner = { text: 'PLAYER PHASE', sub: `Turn ${G.turn} — hold the ford`, color: '#8fd8e8', at: now() };
  G.hint = 'Select a warden to move';
  setMessage(`Turn ${G.turn}. The wardens are ready.`);
  sfx.phasePlayer();
  busy = false;
  updatePanel();
}

// ------------------------------------------------------------------ panel ---
function updatePanel() {
  els.phase.textContent = G.screen === 'title' ? 'THE FORD AT DUSK'
    : G.screen === 'over' ? (G.won ? 'VICTORY' : 'DEFEAT')
    : G.phase === 'player' ? 'PLAYER PHASE' : 'ENEMY PHASE';
  els.phase.className = `pill ${G.phase}`;
  els.turn.textContent = `Turn ${G.turn}`;

  const focus = byId(G.selectedId) || byId(G.inspectId) || unitAt(G.cursor.x, G.cursor.y);
  if (focus) {
    const def = CLASSES[focus.classKey];
    els.badge.textContent = focus.name.replace(/^Ser /, '')[0];
    els.badge.style.background = def.cloak;
    els.unitName.textContent = focus.name;
    els.unitClass.textContent = `${def.label} · ${focus.side === 'player' ? 'Warden' : 'Tideborn'}`;
    const frac = Math.max(0, focus.hp / focus.maxHp);
    els.hpBar.firstElementChild.style.width = `${frac * 100}%`;
    els.hpBar.classList.toggle('low', frac <= 0.3);
    els.hpText.textContent = focus.hp > 0 ? `HP ${focus.hp} / ${focus.maxHp}` : 'Fallen';
    els.atk.textContent = focus.atk;
    els.def.textContent = focus.def;
    els.move.textContent = focus.move;
    els.range.textContent = focus.range[0] === focus.range[1] ? focus.range[0] : `${focus.range[0]}–${focus.range[1]}`;
    els.heal.textContent = focus.heal || '–';
    els.state.textContent = focus.hp <= 0 ? 'Fallen'
      : focus.side === 'enemy' ? 'Hostile'
      : focus.acted ? 'Acted' : 'Ready';
  } else {
    els.badge.textContent = '?';
    els.badge.style.background = '#4a3a20';
    els.unitName.textContent = 'No unit selected';
    els.unitClass.textContent = 'Click a unit to inspect it';
    els.hpBar.firstElementChild.style.width = '100%';
    els.hpText.textContent = 'HP —';
    for (const el of [els.atk, els.def, els.move, els.range, els.heal, els.state]) el.textContent = '–';
  }

  const t = terrainAt(G.cursor.x, G.cursor.y);
  els.terrain.innerHTML = `<b>${t.name}</b> — ${t.blurb}`;

  const unit = byId(G.selectedId);
  const canAct = G.screen === 'battle' && G.phase === 'player' && !busy && unit
    && (mode === 'moved' || mode === 'targeting' || mode === 'healing');
  els.attackBtn.disabled = !(canAct && G.targetIds.size > 0);
  els.healBtn.disabled = !(canAct && G.healTargetIds.size > 0);
  els.waitBtn.disabled = !canAct;
  els.endTurnBtn.disabled = !(G.screen === 'battle' && G.phase === 'player' && !busy);

  els.roster.innerHTML = G.units
    .filter((u) => u.side === 'player')
    .map((u) => {
      const def = CLASSES[u.classKey];
      const frac = Math.max(0, u.hp / u.maxHp) * 100;
      const cls = u.hp <= 0 ? 'dead' : u.acted ? 'acted' : '';
      return `<div class="rosterRow ${cls}"><span class="dot" style="background:${def.cloak}"></span>`
        + `<span class="rname">${u.name.replace(/^Ser /, '')}</span>`
        + `<span class="rbar"><div style="width:${frac}%"></div></span>`
        + `<span>${u.hp}/${u.maxHp}</span></div>`;
    })
    .join('');
}

// ------------------------------------------------------------------ input ---
function confirmTile(x, y) {
  if (G.screen !== 'battle' || G.phase !== 'player' || busy || G.over) return;
  G.cursor = { x, y };
  const clicked = unitAt(x, y);

  if (mode === 'idle') {
    if (clicked && clicked.side === 'player' && !clicked.acted) selectUnit(clicked);
    else {
      G.inspectId = clicked ? clicked.id : null;
      if (clicked && clicked.side === 'player' && clicked.acted) {
        setMessage(`${clicked.name} has already acted this turn.`);
      }
      updatePanel();
    }
    return;
  }

  if (mode === 'selected') {
    if (reachable && reachable.has(key(x, y))) {
      moveSelectedTo(x, y);
    } else if (clicked && clicked.side === 'player' && !clicked.acted) {
      selectUnit(clicked);
    } else {
      clearSelection();
      G.inspectId = clicked ? clicked.id : null;
      setMessage('Choose a warden.');
      G.hint = 'Select a warden to move';
      updatePanel();
    }
    return;
  }

  // moved / targeting / healing: a ringed target confirms the action
  if (clicked && G.targetIds.has(clicked.id)) {
    doAttack(clicked);
  } else if (clicked && G.healTargetIds.has(clicked.id)) {
    doHeal(clicked);
  } else if (mode === 'targeting' || mode === 'healing') {
    cancel();
  } else {
    setMessage('Click a ringed target, press Wait, or Esc to undo the move.');
    updatePanel();
  }
}

function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  const x = Math.floor((px - MAP_X) / TILE);
  const y = Math.floor((py - MAP_Y) / TILE);
  return inBounds(x, y) ? { x, y } : null;
}

function startBattle() {
  buildUnits();
  G.screen = 'battle';
  G.won = false;
  G.over = false;
  G.phase = 'player';
  G.turn = 1;
  G.stats = { kills: 0, lost: 0 };
  G.floats = [];
  G.particles = [];
  clearSelection();
  G.inspectId = null;
  G.cursor = { x: 2, y: 4 };
  busy = false;
  G.banner = { text: 'PLAYER PHASE', sub: 'Turn 1 — hold the ford', color: '#8fd8e8', at: now() };
  G.hint = 'Select a warden to move';
  setMessage('The Tideborn are crossing. Select a warden — blue tiles are in reach.');
  sfx.phasePlayer();
  updatePanel();
}

canvas.addEventListener('pointerdown', (event) => {
  sfx.unlock();
  if (G.screen === 'title' || G.screen === 'over') {
    startBattle();
    return;
  }
  const tile = tileFromEvent(event);
  if (tile) confirmTile(tile.x, tile.y);
});

canvas.addEventListener('pointermove', (event) => {
  const tile = tileFromEvent(event);
  if (!tile) return;
  if (tile.x === G.cursor.x && tile.y === G.cursor.y) return;
  G.cursor = tile;
  if (mode === 'selected' && reachable) {
    const dest = reachable.get(key(tile.x, tile.y));
    G.highlights.path = dest ? dest.path : [];
  }
  updatePanel();
});

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) event.preventDefault();
  sfx.unlock();
  if (G.screen === 'title' || G.screen === 'over') {
    if (k === 'enter' || k === ' ') startBattle();
    return;
  }
  if (k === 'm') { toggleMute(); return; }
  if (busy || G.phase !== 'player') return;
  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (moves[k]) {
    const [dx, dy] = moves[k];
    G.cursor = {
      x: Math.max(0, Math.min(COLS - 1, G.cursor.x + dx)),
      y: Math.max(0, Math.min(ROWS - 1, G.cursor.y + dy)),
    };
    if (mode === 'selected' && reachable) {
      const dest = reachable.get(key(G.cursor.x, G.cursor.y));
      G.highlights.path = dest ? dest.path : [];
    }
    updatePanel();
  } else if (k === 'enter' || k === ' ') {
    confirmTile(G.cursor.x, G.cursor.y);
  } else if (k === 'escape') {
    cancel();
  } else if (k === 'e') {
    endPlayerPhase();
  }
});

els.attackBtn.addEventListener('click', () => {
  if (mode !== 'moved') return;
  mode = 'targeting';
  sfx.select();
  setMessage('Choose a ringed foe to strike.');
  updatePanel();
});
els.healBtn.addEventListener('click', () => {
  if (mode !== 'moved') return;
  mode = 'healing';
  sfx.select();
  setMessage('Choose a wounded ally to mend.');
  updatePanel();
});
els.waitBtn.addEventListener('click', () => doWait());
els.endTurnBtn.addEventListener('click', () => { sfx.unlock(); endPlayerPhase(); });

function toggleMute() {
  setMuted(!isMuted());
  els.muteBtn.textContent = isMuted() ? '🔇 Sound off' : '🔊 Sound on';
}
els.muteBtn.addEventListener('click', () => { sfx.unlock(); toggleMute(); });

// --------------------------------------------------------------- main loop ---
let lastFrame = performance.now();
function frame() {
  const t = now();
  const dt = Math.min(0.05, (performance.now() - lastFrame) / 1000);
  lastFrame = performance.now();

  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    const k = Math.min(1, (performance.now() - tw.start) / tw.dur);
    tw.update(k);
    if (k >= 1) {
      tweens.splice(i, 1);
      tw.resolve();
    }
  }
  for (const p of G.particles) {
    p.life -= dt;
    p.vy += (p.grav || 0) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  G.particles = G.particles.filter((p) => p.life > 0);
  G.floats = G.floats.filter((f) => t - f.at < 1.2);
  for (const unit of G.units) unit.flash = Math.max(0, unit.flash - dt * 4.5);
  G.shake = Math.max(0, G.shake - dt * 26);

  renderer.draw(G, t);
  requestAnimationFrame(frame);
}

buildUnits();
G.hint = 'The wardens take their positions…';
setMessage('Welcome, Warden. Click the battlefield to begin.');
updatePanel();
requestAnimationFrame(frame);

// A small, harmless hook so automated screenshot runs can drive the real game
// deterministically (start it, read state, weaken foes for the victory shot).
window.__game = {
  G,
  start: startBattle,
  summary: () => ({
    screen: G.screen, phase: G.phase, turn: G.turn, mode, busy,
    players: alive('player').length, enemies: alive('enemy').length,
    selected: G.selectedId, targets: [...G.targetIds],
  }),
  tileCenter: (x, y) => tileCenter(x, y),
  weakenEnemies: (hp) => { for (const u of alive('enemy')) u.hp = Math.min(u.hp, hp); updatePanel(); },
};
