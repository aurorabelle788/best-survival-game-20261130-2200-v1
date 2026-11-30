// Emberfall Vale — shared tuning constants for the whole game.
// One place for every number that shapes how the vale plays: world size,
// day length, hunger drain, gather yields, build costs and wolf behaviour.
export const TILE = 48;
export const WORLD_COLS = 50;
export const WORLD_ROWS = 34;
export const WORLD_W = WORLD_COLS * TILE;
export const WORLD_H = WORLD_ROWS * TILE;

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const DAY_LENGTH = 150; // seconds per full day/night cycle
export const NIGHT_START = 0.52; // fraction of the day when dusk falls
export const NIGHT_END = 0.96; // fraction when dawn breaks again

export const PLAYER_SPEED = 215;
export const PLAYER_RADIUS = 17;
export const GATHER_RANGE = 96;
export const SWING_TIME = 0.38;

export const CAMPFIRE_LIGHT = 240; // wolves keep their distance inside this glow
export const TORCH_LIGHT = 150;

export const COST = {
  campfire: { wood: 5, stone: 3 },
  wall: { wood: 3, stone: 0 },
  shelter: { wood: 8, stone: 4 },
  torch: { wood: 1, fibre: 2 },
  spear: { wood: 2, stone: 1 },
  meal: { berry: 2, wood: 1 },
};

export const YIELD = {
  tree: { wood: 3 },
  rock: { stone: 2 },
  berry: { berry: 3 },
  fibre: { fibre: 2 },
};

export const WOLF = {
  speed: 118,
  hp: 3,
  damage: 9,
  attackCooldown: 1.1,
  nightSpawn: 3,
};

// Colours of the vale, shared by world and HUD so both feel painted alike.
export const PALETTE = {
  grassLight: '#7fae56',
  grassDark: '#6b9a48',
  grassDry: '#a8b25e',
  dirt: '#8a6b48',
  water: '#3f7fa8',
  waterDeep: '#2f6a92',
  wood: '#6e4f2a',
  leaf: '#3f7a34',
  leafLight: '#5da244',
  stone: '#8d8d94',
  stoneDark: '#6f6f78',
  berry: '#c94f6d',
  fibre: '#c9b458',
  ember: '#ff9a3c',
  nightOverlay: '#0a1230',
};
