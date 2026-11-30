// Emberfall Vale — the world: terrain, resources, structures, and the
// day/night clock. Owns generation (seeded), gathering, building, and the
// clock that decides when the vale is safe and when the wolves come out.
import {
  TILE, WORLD_COLS, WORLD_ROWS, WORLD_W, WORLD_H, DAY_LENGTH,
  NIGHT_START, NIGHT_END, GATHER_RANGE, SWING_TIME, COST, YIELD,
} from './config.js';
import { mulberry32, randInt, clamp } from './rng.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BERRY = 'berry';
export const KIND_FIBRE = 'fibre';

export const EVENT_NONE = 0;
export const EVENT_OVER = 1;
export const EVENT_DAY = 2;

const STEP = 1 / 60;

/** A resource node standing in the vale: a tree, rock, berry bush or fibre tuft. */
export class ResourceNode {
  constructor(kind, x, y, hp) {
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.hp = hp;
    this.maxHp = hp;
    this.shake = 0; // wobble while being chopped/mined
    this.size = kind === KIND_TREE ? 30 : kind === KIND_ROCK ? 26 : 22;
  }
}

/** A player-built structure: campfire, wall, shelter or torch post. */
export class Structure {
  constructor(kind, x, y) {
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.hp = kind === 'wall' ? 40 : kind === 'shelter' ? 80 : 9999;
    this.lit = kind === 'campfire' || kind === 'torch';
    this.flicker = Math.random();
  }
}

/** Floating "+1 Wood" feedback that rises and fades above a gather. */
export class FloatText {
  constructor(x, y, text, color) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.life = 1.1;
  }
}

/** A drifting ember, leaf or raindrop — the vale's weather. */
export class Particle {
  constructor(x, y, vx, vy, kind, size) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.kind = kind;
    this.size = size;
    this.life = 4 + Math.random() * 4;
  }
}

export class World {
  constructor(seed = 1337) {
    this.seed = seed;
    this.reset();
  }

  reset() {
    const rng = mulberry32(this.seed);
    this.rng = rng;
    this.time = 0; // seconds since the run began
    this.day = 1;
    this.dayTime = 0.08; // fraction of the current day (0 = dawn)
    this.dayLength = DAY_LENGTH;
    this.resources = [];
    this.structures = [];
    this.floaters = [];
    this.particles = [];
    this.events = EVENT_NONE;
    this.gathered = 0;
    this.built = 0;
    this.score = 0;
    this.rain = 0; // 0..1, how hard it is raining right now

    // Terrain: mostly grass, a pond in the north-west, a dirt clearing
    // in the middle where the first campfire belongs.
    this.tiles = [];
    for (let row = 0; row < WORLD_ROWS; row += 1) {
      const line = [];
      for (let col = 0; col < WORLD_COLS; col += 1) {
        let tile = rng() < 0.12 ? 'dry' : 'grass';
        const dx = col - 9;
        const dy = row - 6;
        if (dx * dx + dy * dy < 26) tile = 'water';
        const cx = col - 25;
        const cy = row - 17;
        if (cx * cx + cy * cy < 20) tile = 'dirt';
        line.push(tile);
      }
      this.tiles.push(line);
    }

    // Scatter resources, keeping the middle clearing open for building.
    const place = (kind, count, hp) => {
      let placed = 0;
      let guard = 0;
      while (placed < count && guard < 900) {
        guard += 1;
        const col = randInt(rng, 1, WORLD_COLS - 2);
        const row = randInt(rng, 1, WORLD_ROWS - 2);
        const x = col * TILE + TILE / 2;
        const y = row * TILE + TILE / 2;
        if (this.tiles[row][col] === 'water') continue;
        const cx = col - 25;
        const cy = row - 17;
        if (cx * cx + cy * cy < 12) continue;
        if (this.resources.some((r) => Math.hypot(r.x - x, r.y - y) < 70)) continue;
        this.resources.push(new ResourceNode(kind, x, y, hp));
        placed += 1;
      }
    };
    place(KIND_TREE, 64, 3);
    place(KIND_ROCK, 30, 3);
    place(KIND_BERRY, 26, 2);
    place(KIND_FIBRE, 22, 2);

    // Weather particles across the whole vale.
    for (let i = 0; i < 70; i += 1) {
      this.particles.push(new Particle(
        rng() * WORLD_W, rng() * WORLD_H,
        (rng() - 0.5) * 22, 12 + rng() * 26,
        rng() < 0.6 ? 'ember' : 'leaf', 2 + rng() * 3,
      ));
    }
  }

  /** 0 = full day, 1 = deep night; smooth through dusk and dawn. */
  darkness() {
    const t = this.dayTime;
    if (t < NIGHT_START) return 0;
    if (t < NIGHT_START + 0.08) return (t - NIGHT_START) / 0.08;
    if (t < NIGHT_END - 0.08) return 1;
    if (t < NIGHT_END) return 1 - (t - (NIGHT_END - 0.08)) / 0.08;
    return 0;
  }

  isNight() {
    return this.darkness() > 0.55;
  }

  /** Sun/moon position across the sky for the clock dial. */
  skyAngle() {
    return this.dayTime * Math.PI * 2 - Math.PI / 2;
  }

  tileAt(px, py) {
    const col = Math.floor(px / TILE);
    const row = Math.floor(py / TILE);
    if (col < 0 || row < 0 || col >= WORLD_COLS || row >= WORLD_ROWS) return 'grass';
    return this.tiles[row][col];
  }

  /** Solid ground check: water and standing trees/rocks block walking. */
  blockedAt(px, py, radius) {
    if (px < radius || py < radius || px > WORLD_W - radius || py > WORLD_H - radius) return true;
    if (this.tileAt(px, py) === 'water') return true;
    for (const node of this.resources) {
      if (node.kind === KIND_TREE || node.kind === KIND_ROCK) {
        if (Math.hypot(node.x - px, node.y - py) < node.size + radius - 6) return true;
      }
    }
    for (const s of this.structures) {
      if (s.kind === 'wall' || s.kind === 'shelter') {
        if (Math.hypot(s.x - px, s.y - py) < 34 + radius - 10) return true;
      }
    }
    return false;
  }

  /** Nearest gatherable node within reach of (x, y), or null. */
  nearestResource(x, y) {
    let best = null;
    let bestDist = GATHER_RANGE;
    for (const node of this.resources) {
      const d = Math.hypot(node.x - x, node.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  /** One swing lands: damage the node, pay out its yield when it falls. */
  gatherHit(player, node) {
    node.hp -= 1;
    node.shake = 0.25;
    this.spawnChips(node);
    if (node.hp > 0) return null;
    const yields = YIELD[node.kind];
    this.resources = this.resources.filter((r) => r !== node);
    this.gathered += 1;
    this.score += 5;
    const label = node.kind === KIND_TREE ? 'Wood' : node.kind === KIND_ROCK ? 'Stone'
      : node.kind === KIND_BERRY ? 'Berries' : 'Fibre';
    const color = node.kind === KIND_TREE ? '#ffd27a' : node.kind === KIND_ROCK ? '#d8d8de'
      : node.kind === KIND_BERRY ? '#ff8fab' : '#ffe98a';
    const gained = {};
    for (const [key, amount] of Object.entries(yields)) {
      player.inventory[key] = (player.inventory[key] || 0) + amount;
      gained[key] = amount;
    }
    this.floaters.push(new FloatText(node.x, node.y - 34, `+${yields[Object.keys(yields)[0]]} ${label}`, color));
    return gained;
  }

  /** Can the player afford this build, and does the spot hold it? */
  canBuild(kind, player) {
    const cost = COST[kind];
    if (!cost) return false;
    for (const [key, amount] of Object.entries(cost)) {
      if ((player.inventory[key] || 0) < amount) return false;
    }
    return true;
  }

  /** Spend the cost and raise the structure beside the player. */
  build(kind, player) {
    if (!this.canBuild(kind, player)) return false;
    const cost = COST[kind];
    for (const [key, amount] of Object.entries(cost)) {
      player.inventory[key] -= amount;
    }
    const angle = player.facing;
    const dist = kind === 'shelter' ? 86 : 64;
    const x = clamp(player.x + Math.cos(angle) * dist, 60, WORLD_W - 60);
    const y = clamp(player.y + Math.sin(angle) * dist, 60, WORLD_H - 60);
    this.structures.push(new Structure(kind, x, y));
    this.built += 1;
    this.score += 25;
    this.floaters.push(new FloatText(x, y - 40, kind === 'campfire' ? 'Campfire built!' : kind === 'shelter' ? 'Shelter raised!' : kind === 'wall' ? 'Wall raised!' : 'Torch planted!', '#ffd27a'));
    return true;
  }

  /** Warmth: is (x, y) inside any lit campfire or torch glow? */
  nearFire(x, y) {
    for (const s of this.structures) {
      if (!s.lit) continue;
      const radius = s.kind === 'campfire' ? 250 : 150;
      if (Math.hypot(s.x - x, s.y - y) < radius) return true;
    }
    return false;
  }

  spawnChips(node) {
    const colors = node.kind === KIND_TREE ? ['#6e4f2a', '#5da244'] : node.kind === KIND_ROCK ? ['#8d8d94', '#6f6f78'] : ['#c94f6d', '#5da244'];
    for (let i = 0; i < 6; i += 1) {
      this.particles.push(new Particle(
        node.x + (Math.random() - 0.5) * 30, node.y + (Math.random() - 0.5) * 30,
        (Math.random() - 0.5) * 90, -20 - Math.random() * 50, 'chip', 3,
      ));
      const p = this.particles[this.particles.length - 1];
      p.color = colors[i % colors.length];
    }
  }

  /** Advance the clock, weather, floaters and particles by dt seconds. */
  step(dt) {
    this.time += dt;
    const before = this.dayTime;
    this.dayTime += dt / this.dayLength;
    if (this.dayTime >= 1) {
      this.dayTime -= 1;
      this.day += 1;
      this.events |= EVENT_DAY;
      this.score += 100;
    }
    // Rain rolls in on some nights and clears by morning.
    const targetRain = this.isNight() && ((this.day * 7 + Math.floor(this.time / 40)) % 3 === 0) ? 0.55 : 0;
    this.rain += (targetRain - this.rain) * dt * 0.4;
    for (const f of this.floaters) {
      f.y -= dt * 34;
      f.life -= dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.y > WORLD_H + 10 || p.life <= 0) {
        p.x = Math.random() * WORLD_W;
        p.y = -10;
        p.life = 4 + Math.random() * 4;
      }
      if (p.x < -10) p.x = WORLD_W + 10;
      if (p.x > WORLD_W + 10) p.x = -10;
    }
    for (const node of this.resources) {
      if (node.shake > 0) node.shake -= dt;
    }
    return before;
  }
}

export { STEP };
