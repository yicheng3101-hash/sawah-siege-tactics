// Sawah Siege — data: terrain, unit classes and the three terrace maps.
// Everything here is original: names, creatures and places were invented for this game.

export const COLS = 12;
export const ROWS = 8;

// Terrain keyed by the character used in the map strings below.
//   cost   movement points to enter (Infinity = cannot enter on foot)
//   def    flat damage reduction for a unit standing here
//   evade  hit-chance penalty (percent) for attacks against a unit here
//   low    true when the monsoon flood can claim this tile
export const TERRAIN = {
  '.': { name: 'Rice paddy', cost: 1, def: 0, evade: 0, low: true, blurb: 'Floods when the water rises.' },
  ',': { name: 'High paddy', cost: 1, def: 0, evade: 0, low: false, blurb: 'Above the flood line.' },
  F: { name: 'Bamboo grove', cost: 2, def: 2, evade: 15, low: false, blurb: '+2 DEF, attackers -15% to hit.' },
  H: { name: 'Terrace crest', cost: 2, def: 1, evade: 5, low: false, blurb: '+1 DEF, +1 range for ranged units.' },
  W: { name: 'Floodwater', cost: Infinity, def: 0, evade: 0, low: false, blurb: 'Only flyers and swimmers cross.' },
  T: { name: 'Stilt hut', cost: 1, def: 3, evade: 10, low: false, blurb: '+3 DEF, heals 4 HP each round.' },
  R: { name: 'Reed bed', cost: 2, def: 1, evade: 20, low: true, blurb: '+1 DEF, attackers -20% to hit. Floods.' },
  B: { name: 'Bamboo bridge', cost: 1, def: 0, evade: 0, low: false, blurb: 'Dry footing over the water.' },
  S: { name: 'Mudflat', cost: 2, def: 0, evade: 0, low: true, blurb: 'Slow going, and it floods first.' },
};

// Unit classes. range is [min, max] in Manhattan tiles. spd decides the turn order.
export const CLASSES = {
  heron: {
    kind: 'heron', name: 'Heron Lancer', hero: true, hp: 23, atk: 9, def: 2, move: 5, spd: 9,
    range: [1, 1], fly: true, skill: 'dive',
    skillName: 'Sky Dive', skillText: 'Strike a foe 2 tiles away for +3 damage, no counter.',
    blurb: 'Flies over flood and bamboo. Fastest wings on the terraces.',
  },
  buffalo: {
    kind: 'buffalo', name: 'Buffalo Guard', hero: true, hp: 36, atk: 9, def: 5, move: 3, spd: 4,
    range: [1, 1], skill: 'shove',
    skillName: 'Headlong Shove', skillText: 'Push an adjacent foe 2 tiles. Walls and water hurt (+4).',
    blurb: 'A walking granary door. Adjacent allies gain +2 DEF.',
  },
  archer: {
    kind: 'archer', name: 'Kite Archer', hero: true, hp: 19, atk: 8, def: 1, move: 4, spd: 7,
    range: [2, 3], skill: 'volley',
    skillName: 'Monsoon Volley', skillText: 'Rain arrows on a foe and every enemy beside it (60% damage).',
    blurb: 'Fights by kite-string and crosswind. Crest tiles extend her range.',
  },
  frog: {
    kind: 'frog', name: 'Frog Sapper', hero: true, hp: 21, atk: 7, def: 2, move: 4, spd: 8,
    range: [1, 1], swim: true, skill: 'tongue',
    skillName: 'Tongue Yank', skillText: 'Drag a foe within 3 tiles to the tile in front of you.',
    blurb: 'Swims the flood like a road. Rearranges the enemy for you.',
  },
  mender: {
    kind: 'mender', name: 'Firefly Mender', hero: true, hp: 18, atk: 4, def: 1, move: 4, spd: 6,
    range: [1, 2], skill: 'glow',
    skillName: 'Dawn Glow', skillText: 'Heal every ally within 2 tiles for 7 HP.',
    blurb: 'Her jar of fireflies knits wounds and dries wet feathers.',
  },
  crab: {
    kind: 'crab', name: 'Mud Crab', hero: false, hp: 20, atk: 6, def: 3, move: 3, spd: 5,
    range: [1, 1], blurb: 'Armoured, patient, and fond of other people\'s rice.',
  },
  eel: {
    kind: 'eel', name: 'Reed Eel', hero: false, hp: 16, atk: 7, def: 1, move: 5, spd: 8,
    range: [1, 1], swim: true, blurb: 'Slides through floodwater to bite ankles.',
  },
  turtle: {
    kind: 'turtle', name: 'Snapping Turtle', hero: false, hp: 27, atk: 7, def: 5, move: 2, spd: 3,
    range: [1, 1], blurb: 'Slow as a season, hard as a roof tile.',
  },
  kingcrab: {
    kind: 'kingcrab', name: 'Old Mud King', hero: false, hp: 40, atk: 10, def: 4, move: 3, spd: 6,
    range: [1, 2], boss: true, blurb: 'He claims every paddy the water touches. Prove him wrong.',
  },
};

// The five heroes, in roster order. Names are ours.
export const HEROES = [
  { cls: 'heron', name: 'Aina' },
  { cls: 'buffalo', name: 'Bimo' },
  { cls: 'archer', name: 'Sari' },
  { cls: 'frog', name: 'Koko' },
  { cls: 'mender', name: 'Lila' },
];

// Three maps. floodRound: the round at whose end low tiles go under (0 = never fully,
// the water still rises one band per round after it). spawns are [x, y] per hero/enemy.
export const MAPS = [
  {
    name: 'Map 1 · The First Rain',
    place: 'Kampung Padi, lower terraces',
    objective: 'Defeat every raider before the flood takes the low paddies.',
    floodRound: 6,
    sky: ['#ffd9a0', '#ff9e7a', '#7ec8c0'],
    grid: [
      ',,FF....RR,,',
      ',,F..WW..R,,',
      'HH...WW...FF',
      'HH.T.BB..F..',
      ',,...BB...T.',
      ',,RR....SS..',
      'FF.R..SS..FF',
      ',,FF....RR,,',
    ],
    heroes: [[1, 3], [1, 4], [0, 2], [2, 5], [0, 5]],
    enemies: [
      { cls: 'crab', name: 'Pincer', at: [9, 3] },
      { cls: 'crab', name: 'Clacker', at: [10, 5] },
      { cls: 'eel', name: 'Slick', at: [8, 1] },
      { cls: 'eel', name: 'Nib', at: [9, 6] },
      { cls: 'turtle', name: 'Old Roof', at: [10, 3] },
    ],
  },
  {
    name: 'Map 2 · Bridges of Bamboo',
    place: 'The middle terraces, water rising',
    objective: 'Cross the bridges, hold the crests, and break the raider line.',
    floodRound: 5,
    sky: ['#c9e7ff', '#7fb6d9', '#4e8fa8'],
    grid: [
      'HHFF..WW..FF',
      'H...R.WW.R..',
      ',,T...BB...T',
      ',,....BB....',
      'RR....BB..RR',
      '..SS..BB..SS',
      'FF.S..WW..FF',
      'HHFF..WW..HH',
    ],
    heroes: [[1, 3], [2, 4], [0, 1], [3, 6], [0, 4]],
    enemies: [
      { cls: 'crab', name: 'Vice', at: [9, 3] },
      { cls: 'crab', name: 'Snapper', at: [10, 5] },
      { cls: 'eel', name: 'Current', at: [7, 2] },
      { cls: 'eel', name: 'Undertow', at: [7, 5] },
      { cls: 'turtle', name: 'Bastion', at: [9, 4] },
      { cls: 'crab', name: 'Pincer II', at: [10, 2] },
    ],
  },
  {
    name: 'Map 3 · The Mud King\'s Court',
    place: 'The sunken granary court',
    objective: 'Defeat Old Mud King and his court. The flood will not wait.',
    floodRound: 4,
    sky: ['#3b4a7a', '#7a5a8a', '#e88a6a'],
    grid: [
      'FFHH....HHFF',
      'F..R.WW.R..F',
      ',,.T.WW.T.,,',
      'HH...BB...HH',
      'HH.S.BB.S.HH',
      ',,R..WW..R,,',
      'F..SSWWSS..F',
      'FFHH....HHFF',
    ],
    heroes: [[1, 3], [1, 4], [0, 2], [2, 5], [0, 5]],
    enemies: [
      { cls: 'kingcrab', name: 'Old Mud King', at: [10, 3] },
      { cls: 'turtle', name: 'Gatehouse', at: [9, 4] },
      { cls: 'crab', name: 'Left Claw', at: [9, 2] },
      { cls: 'crab', name: 'Right Claw', at: [9, 5] },
      { cls: 'eel', name: 'Dusk', at: [8, 1] },
      { cls: 'eel', name: 'Gloam', at: [8, 6] },
    ],
  },
];

export const TIPS = [
  'Blue tiles are where the active hero can walk. Red tiles are where they can strike.',
  'Bamboo and reeds blunt arrows and claws. Crests stretch a Kite Archer\'s range.',
  'When the flood gauge fills, every low tile goes under. Flyers and swimmers do not care.',
  'Shove and Tongue Yank turn the flood into a weapon: wet raiders take 4 damage.',
  'The strip along the top is the turn order. Speed decides who acts first each round.',
  'A stilt hut mends 4 HP a round. Park Bimo in one and let the crabs come.',
  'The granary boats leave after round 14. A map always ends — make sure it ends your way.',
];
