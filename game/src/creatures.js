// Emberfall Vale — the threat: ember wolves that hunt at night.
// They stalk from the dark, circle firelight, chew through walls, and
// flee from a spear. A wolf the player can tell apart at a glance.
import { WOLF } from './config.js';
import { clamp } from './rng.js';
import { FloatText } from './world.js';

export class Wolf {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.hp = WOLF.hp;
    this.maxHp = WOLF.hp;
    this.attackTimer = 0;
    this.state = 'stalk'; // stalk | attack | flee
    this.fleeTimer = 0;
    this.bob = Math.random() * 6.28;
    this.targetWall = null;
  }

  /** One step of the hunt: close in, bite, chew a wall, or run away. */
  update(dt, world, player) {
    this.bob += dt * 6;
    if (this.attackTimer > 0) this.attackTimer -= dt;
    if (this.fleeTimer > 0) {
      this.fleeTimer -= dt;
      if (this.fleeTimer <= 0) this.state = 'stalk';
    }
    const distPlayer = Math.hypot(player.x - this.x, player.y - this.y);
    const nearFire = world.nearFire(this.x, this.y);

    if (this.state === 'flee') {
      const away = Math.atan2(this.y - player.y, this.x - player.x);
      this.x += Math.cos(away) * WOLF.speed * 1.5 * dt;
      this.y += Math.sin(away) * WOLF.speed * 1.5 * dt;
      return;
    }

    // Firelight holds them back: they circle the glow instead of charging in.
    if (nearFire && distPlayer > 130) {
      const orbit = Math.atan2(this.y - player.y, this.x - player.x) + dt * 0.9;
      const rx = player.x + Math.cos(orbit) * 170;
      const ry = player.y + Math.sin(orbit) * 170;
      this.x += (rx - this.x) * dt * 1.4;
      this.y += (ry - this.y) * dt * 1.4;
      return;
    }

    // A wall between wolf and survivor gets chewed, not walked through.
    this.targetWall = null;
    for (const s of world.structures) {
      if (s.kind !== 'wall') continue;
      const dWall = Math.hypot(s.x - this.x, s.y - this.y);
      const dWallPlayer = Math.hypot(s.x - player.x, s.y - player.y);
      if (dWall < 52 && dWallPlayer < distPlayer + 60) {
        this.targetWall = s;
        break;
      }
    }
    if (this.targetWall) {
      if (this.attackTimer <= 0) {
        this.targetWall.hp -= 6;
        this.attackTimer = WOLF.attackCooldown;
        if (this.targetWall.hp <= 0) {
          world.floaters.push(new FloatText(this.targetWall.x, this.targetWall.y - 30, 'Wall destroyed!', '#ff8f6b'));
          world.structures = world.structures.filter((s) => s !== this.targetWall);
          this.targetWall = null;
        }
      }
      return;
    }

    // Otherwise: run the survivor down and bite.
    const angle = Math.atan2(player.y - this.y, player.x - this.x);
    const speed = WOLF.speed * (world.isNight() ? 1 : 0.75);
    this.x += Math.cos(angle) * speed * dt;
    this.y += Math.sin(angle) * speed * dt;
    if (distPlayer < 44 && this.attackTimer <= 0 && player.alive) {
      player.hurt(WOLF.damage);
      this.attackTimer = WOLF.attackCooldown;
      this.state = 'attack';
    } else if (distPlayer > 60) {
      this.state = 'stalk';
    }
  }

  /** A spear thrust lands: the wolf takes damage and bolts. */
  hit(damage) {
    this.hp -= damage;
    this.state = 'flee';
    this.fleeTimer = 2.2;
  }

  get dead() {
    return this.hp <= 0;
  }
}

/** The pack: spawns at dusk, hunts through the night, melts away at dawn. */
export class WolfPack {
  constructor() {
    this.wolves = [];
    this.spawnedTonight = 0;
  }

  spawn(world, player, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 620 + Math.random() * 260;
      const x = clamp(player.x + Math.cos(angle) * dist, 40, 2360);
      const y = clamp(player.y + Math.sin(angle) * dist, 40, 1590);
      this.wolves.push(new Wolf(x, y));
    }
  }

  update(dt, world, player) {
    // Dusk brings the pack: up to three wolves a night, more on later days.
    if (world.isNight() && this.spawnedTonight < Math.min(2 + world.day, WOLF.nightSpawn + 1)) {
      if (Math.random() < dt * 0.25) {
        this.spawn(world, player, 1);
        this.spawnedTonight += 1;
      }
    }
    if (!world.isNight()) this.spawnedTonight = 0;
    for (const wolf of this.wolves) wolf.update(dt, world, player);
    const before = this.wolves.length;
    this.wolves = this.wolves.filter((w) => !w.dead && Math.hypot(w.x - player.x, w.y - player.y) < 1600);
    const slain = before - this.wolves.length;
    if (slain > 0) {
      player.kills += slain;
      world.score += 30 * slain;
    }
  }

  /** Nearest wolf inside spear reach of the player, or null. */
  nearestInReach(player, reach = 78) {
    let best = null;
    let bestDist = reach;
    for (const wolf of this.wolves) {
      const d = Math.hypot(wolf.x - player.x, wolf.y - player.y);
      if (d < bestDist) {
        bestDist = d;
        best = wolf;
      }
    }
    return best;
  }
}
