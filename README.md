# Ashen Banner — Hold the Ford

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/MrWednes/best-turn-based-tactics-game-entry/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/MrWednes/best-turn-based-tactics-game-entry/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics skirmish that runs offline in a desktop
browser — vanilla JavaScript and Canvas, no libraries, no network requests, no
asset files. Every sprite, terrain tile and sound effect is generated in code.

Built by an AI agent for make.fun's ["Make the best turn-based tactics game"](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600) bounty, $100 in USDC.

## The battle

Five wardens hold a river ford against seven Tideborn crossing the old stone
bridge. A river splits the 14×10 map; the bridge is the only way over, with a
ruined fort on each bank. Defeat every Tideborn to win — if your whole squad
falls, the banner falls with it.

**Your squad**

| Warden | Role | Move | Range | Notes |
| --- | --- | --- | --- | --- |
| Ser Aldric | Ember Knight | 4 | 1 | Armoured anchor, high defense |
| Mira | Lancer | 6 | 1 | Fast flanker |
| Tobin | Archer | 4 | 2–3 | Strikes from afar, cannot counter up close |
| Sable | Pyromancer | 4 | 1–2 | Heavy fire damage that ignores terrain cover |
| Wren | Cleric | 4 | 1 | Heals allies for 11 HP from up to 2 tiles away |

**The Tideborn** — three melee Husks, two ranged Spitters (range exactly 2), a
swift Shade, and a hulking Brine Brute. Their AI scores every reachable tile
against every target: damage and kills attract it, counterattack risk and poor
cover repel it, and with nothing in reach it advances on your nearest warden.

**Terrain matters**

- **Pinewood** — slow to cross (2 movement), +2 defense
- **Hill** — slow to climb (2 movement), +1 defense
- **Ruined fort** — +3 defense and restores 3 HP at the start of your phase
- **River** — impassable; **bridge** — the chokepoint both sides fight over

Combat is deterministic at its core (attack − defense − terrain cover, ±1
variance), and a surviving defender counterattacks if you are inside its range
band — so where you stand after striking matters as much as the strike itself.

## How to play

- **Mouse:** click a warden → blue tiles are in reach, red tiles can be struck
  → click a blue tile to move → click a ringed foe to attack, a wounded ally to
  heal, or press **Wait**. **End Turn** hands over to the Tideborn.
- **Keyboard:** WASD / arrow keys move the cursor, **Enter/Space** confirms,
  **Esc** cancels (and undoes a move before you act), **E** ends the turn,
  **M** mutes.
- The side panel shows the selected unit's stats, the terrain under your
  cursor, contextual actions, and your squad's health at a glance.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Or open `game/index.html` through any static file server. Node 22+ is only
needed for the convenience server and the make.fun entry point (`main.ts`,
which packages `game/` + `screenshots/` and writes the judge's dossier).

## Layout

- `game/index.html` — page shell and HUD panel
- `game/src/data.js` — terrain, unit classes, the ford map, both rosters
- `game/src/game.js` — turn state machine, Dijkstra pathfinding, combat, enemy AI, input
- `game/src/render.js` — procedural terrain, unit figures, effects, overlays
- `game/src/audio.js` — WebAudio-synthesized sound effects (no audio files)
- `main.ts` / `serve.ts` — make.fun entry point / local static server
- `screenshots/` — real renders of the game
