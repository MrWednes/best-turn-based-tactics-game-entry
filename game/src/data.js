// Ashen Banner — static game data: terrain, unit classes, the ford map and both rosters.
// Everything the battle needs is declared here; logic lives in game.js, drawing in render.js.

export const COLS = 14;
export const ROWS = 10;
export const TILE = 64;
export const MAP_X = 32;          // canvas offset of tile (0,0)
export const MAP_Y = 104;

// Terrain table. cost = movement points to enter (Infinity = impassable),
// def = damage soaked by a unit standing there, heal = HP restored at phase start.
export const TERRAIN = {
  '.': { name: 'Meadow',  cost: 1,        def: 0, heal: 0, blurb: 'Open grass. No cover, easy footing.' },
  'F': { name: 'Pinewood', cost: 2,       def: 2, heal: 0, blurb: 'Dense pines. Slow to cross, +2 defense.' },
  'H': { name: 'Hill',    cost: 2,       def: 1, heal: 0, blurb: 'High ground. Slow to climb, +1 defense.' },
  '~': { name: 'River',   cost: Infinity, def: 0, heal: 0, blurb: 'Fast, cold water. Nobody crosses here.' },
  'B': { name: 'Bridge',  cost: 1,       def: 0, heal: 0, blurb: 'The old stone bridge — the only way over.' },
  'R': { name: 'Ruined fort', cost: 1,   def: 3, heal: 3, blurb: 'Broken walls. +3 defense, restores 3 HP each turn.' },
};

// The ford: a river splits the map, one bridge in the middle, a ruined fort on each bank.
export const MAP_ROWS = [
  '..F..H.~..F...',
  '.F.....~.F..H.',
  '...F...~...F..',
  '.....F.~..H...',
  '..R....B......',
  '......FB..F...',
  '.H....~...F...',
  '...F..~..H....',
  '.F.....~....F.',
  '..H...~..R....',
];

// Unit classes. range is a [min, max] Manhattan band; weapon picks the sound + drawing.
export const CLASSES = {
  knight:  { label: 'Ember Knight', weapon: 'sword', hp: 27, atk: 9,  def: 3, move: 4, range: [1, 1], heal: 0,
             cloak: '#2e7d8c', trim: '#f0c46a', skin: '#e8b98d' },
  lancer:  { label: 'Lancer',       weapon: 'spear', hp: 22, atk: 8,  def: 2, move: 6, range: [1, 1], heal: 0,
             cloak: '#3a6ea8', trim: '#cfe6ff', skin: '#c98d5f' },
  archer:  { label: 'Archer',       weapon: 'bow',   hp: 18, atk: 8,  def: 1, move: 4, range: [2, 3], heal: 0,
             cloak: '#4a7d3a', trim: '#e8d98a', skin: '#e8b98d' },
  pyro:    { label: 'Pyromancer',   weapon: 'fire',  hp: 16, atk: 11, def: 0, move: 4, range: [1, 2], heal: 0,
             cloak: '#8c3a2e', trim: '#ffb35c', skin: '#d9a06b' },
  cleric:  { label: 'Cleric',       weapon: 'mace',  hp: 19, atk: 5,  def: 1, move: 4, range: [1, 1], heal: 11,
             cloak: '#d8cfb8', trim: '#b8862e', skin: '#f0c8a0' },
  husk:    { label: 'Tide Husk',    weapon: 'claw',  hp: 20, atk: 7,  def: 1, move: 4, range: [1, 1], heal: 0,
             cloak: '#5c5a6e', trim: '#9ad8c8', skin: '#a8b8a0' },
  spitter: { label: 'Spitter',      weapon: 'spit',  hp: 15, atk: 7,  def: 0, move: 4, range: [2, 2], heal: 0,
             cloak: '#4e6e4a', trim: '#c8e26b', skin: '#b8c88d' },
  shade:   { label: 'Shade',        weapon: 'claw',  hp: 17, atk: 8,  def: 1, move: 6, range: [1, 1], heal: 0,
             cloak: '#3a3350', trim: '#8a7ad8', skin: '#c8c4d8' },
  brute:   { label: 'Brine Brute',  weapon: 'club',  hp: 32, atk: 11, def: 3, move: 3, range: [1, 1], heal: 0,
             cloak: '#6e4a3a', trim: '#d88a5c', skin: '#b88d6b' },
};

// Starting rosters: [classKey, display name, x, y].
export const PLAYER_ROSTER = [
  ['knight', 'Ser Aldric', 2, 4],
  ['lancer', 'Mira',       1, 6],
  ['archer', 'Tobin',      1, 3],
  ['pyro',   'Sable',      3, 5],
  ['cleric', 'Wren',       1, 5],
];

export const ENEMY_ROSTER = [
  ['shade',   'Shade',        9, 4],
  ['husk',    'Tide Husk',   10, 3],
  ['husk',    'Tide Husk',   11, 5],
  ['husk',    'Tide Husk',    9, 6],
  ['spitter', 'Spitter',     12, 2],
  ['spitter', 'Spitter',     11, 8],
  ['brute',   'Brine Brute', 12, 5],
];
