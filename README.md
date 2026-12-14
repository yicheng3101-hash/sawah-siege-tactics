# Sawah Siege — Monsoon Tactics on the Flooded Terraces

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/yicheng3101-hash/sawah-siege-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/yicheng3101-hash/sawah-siege-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

An entry for the make.fun bounty **Make the best turn-based tactics game**:
https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

By [@yicheng-ong on make.fun](https://make.fun/@yicheng-ong) — profile: https://make.fun/@yicheng-ong

![Cover screenshot](screenshots/1-cover.jpg)

## The game

The monsoon is coming and the Mud Crab raiders want Kampung Padi's harvest.
Command five terrace guardians — Aina the Heron Lancer, Bimo the Buffalo
Guard, Sari the Kite Archer, Koko the Frog Sapper and Lila the Firefly
Mender — across three rice-terrace maps. Every map ends when one side falls,
and every map has a deadline the weather enforces: when the flood gauge
fills, all low paddies, reed beds and mudflats go under water, hurting
grounded units and redrawing the battlefield mid-fight. Shove raiders into
the flood. Drag them out of cover with a frog's tongue. Finish on dry ground.

- **Individual turn order** — units act one at a time, fastest first, shown
  in the strip along the top with HP pips and acted marks.
- **Move + range overlays** — blue tiles are where the active hero can walk
  (Dijkstra over terrain costs), red tiles are strike reach, a dotted path
  previews the walk, and hovering a raider shows a full damage forecast:
  damage, hit chance, counterattack, and whether it defeats.
- **Terrain that matters** — bamboo groves (+2 DEF, −15% to be hit), reed
  beds (−20%), terrace crests (+1 DEF, +1 ranged reach), stilt huts
  (+3 DEF, heal 4/round), bridges, mudflats and floodwater that only the
  heron (flying) and frog/eels (swimming) can cross.
- **Five hero skills** on cooldown: Sky Dive, Headlong Shove, Monsoon
  Volley (splash), Tongue Yank, Dawn Glow (area heal) — plus Lila's Mend.
- **Enemy AI** that scores every reachable tile and target: damage, kills,
  counterattack risk, cover, and getting out of tomorrow's flood.
- **Three-map campaign** with carried-over HP, star ratings, battle log,
  animated movement/lunges/damage numbers, rain, WebAudio bleeps, and a
  boss: Old Mud King, who claims every paddy the water touches.

Everything is original and drawn in code — no images, fonts, libraries or
network requests. The game is plain static files under `game/`.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). No build step.

- **Mouse:** click a blue tile to move, then click a ringed raider to
  attack — or attack at once if one is already in range. Buttons in the
  side panel: skill, Mend (Lila), Wait / end turn, Undo move.
- **Keyboard:** WASD/arrows move the cursor, Enter/Space confirm,
  Q skill, E wait, Esc cancel/undo, H help, M mute, R restart map.
- **Win** by defeating every raider on all three maps. **Lose** if all
  five heroes fall. Watch the flood gauge in the top-right.

## Layout

- `game/index.html` — page shell; loads `game/src/main.js`
- `game/src/data.js` — terrain, unit classes, the three maps
- `game/src/engine.js` — battle state, pathfinding, forecasts, flood, AI
- `game/src/render.js` — all canvas drawing: terraces, creatures, HUD
- `game/src/main.js` — flow, input, animation, sound, screenshot staging
- `screenshots/` — four real renders of the game (cover first)
- `main.ts` — Node 22 entry program: copies `game/` + `screenshots/` to
  the output directory and writes `dossier.json` via `vendor/makefun-game.ts`

Run the entry program with:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`.
