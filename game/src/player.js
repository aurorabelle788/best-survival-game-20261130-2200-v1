// Emberfall Vale — the survivor: movement, health, hunger, warmth,
// inventory and the spear. One job: what the player is and how they feel.
import { PLAYER_SPEED, PLAYER_RADIUS, SWING_TIME, WORLD_W, WORLD_H } from './config.js';
import { clamp } from './rng.js';
import { KIND_TREE } from './world.js';

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.facing = -Math.PI / 2; // looking up the vale at dawn
    this.health = 100;
    this.maxHealth = 100;
    this.hunger = 100;
    this.maxHunger = 100;
    this.warmth = 100;
    this.inventory = { wood: 0, stone: 0, berry: 0, fibre: 0, meal: 0, spear: 0, torch: 0 };
    this.selected = 'wood';
    this.swing = 0; // 0..1 progress of the current chop/mine swing
    this.swingTarget = null;
    this.hurtFlash = 0;
    this.eatFlash = 0;
    this.alive = true;
    this.daysSurvived = 0;
    this.kills = 0;
  }

  /** Move with WASD/arrows; blocked by water, trees, rocks and walls. */
  move(dx, dy, dt, world) {
    if (!this.alive) return;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) return;
    const nx = dx / len;
    const ny = dy / len;
    this.facing = Math.atan2(ny, nx);
    const stepX = nx * PLAYER_SPEED * dt;
    const stepY = ny * PLAYER_SPEED * dt;
    if (!world.blockedAt(this.x + stepX, this.y, PLAYER_RADIUS)) this.x += stepX;
    if (!world.blockedAt(this.x, this.y + stepY, PLAYER_RADIUS)) this.y += stepY;
    this.x = clamp(this.x, 24, WORLD_W - 24);
    this.y = clamp(this.y, 24, WORLD_H - 24);
  }

  /** Begin (or continue) a swing at the nearest resource in reach. */
  startSwing(world) {
    if (!this.alive || this.swing > 0) return;
    const node = world.nearestResource(this.x, this.y);
    if (!node) return;
    this.swingTarget = node;
    this.swing = 0.001;
    this.facing = Math.atan2(node.y - this.y, node.x - this.x);
  }

  /** Advance a swing; on landing, the world pays out the gather. */
  updateSwing(dt, world, onGather) {
    if (this.swing <= 0) return;
    this.swing += dt / SWING_TIME;
    if (this.swing >= 1) {
      this.swing = 0;
      const node = this.swingTarget;
      this.swingTarget = null;
      if (node && world.resources.includes(node)) {
        const gained = world.gatherHit(this, node);
        if (gained && onGather) onGather(gained, node);
      }
    }
  }

  /** Eat a berry (+18 hunger) or a cooked meal (+42 hunger, +8 health). */
  eat() {
    if (!this.alive) return false;
    if (this.inventory.meal > 0) {
      this.inventory.meal -= 1;
      this.hunger = clamp(this.hunger + 42, 0, this.maxHunger);
      this.health = clamp(this.health + 8, 0, this.maxHealth);
      this.eatFlash = 0.6;
      return true;
    }
    if (this.inventory.berry > 0) {
      this.inventory.berry -= 1;
      this.hunger = clamp(this.hunger + 18, 0, this.maxHunger);
      this.eatFlash = 0.6;
      return true;
    }
    return false;
  }

  /** A wolf bite, a cold night, or starvation hurts the survivor. */
  hurt(amount) {
    if (!this.alive) return;
    this.health -= amount;
    this.hurtFlash = 0.5;
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
    }
  }

  /** Hunger ticks down; starving drains health, a campfire mends it. */
  updateNeeds(dt, world) {
    if (!this.alive) return;
    this.hunger = clamp(this.hunger - dt * 0.55, 0, this.maxHunger);
    if (this.hunger <= 0) this.health -= dt * 2.2;
    // Cold bites at night away from fire; fire warms and slowly heals.
    const night = world.isNight();
    if (night && !world.nearFire(this.x, this.y)) {
      this.warmth = clamp(this.warmth - dt * 3.2, 0, 100);
      if (this.warmth < 25) this.health -= dt * 1.6;
    } else {
      this.warmth = clamp(this.warmth + dt * (world.nearFire(this.x, this.y) ? 14 : 5), 0, 100);
      if (world.nearFire(this.x, this.y) && this.hunger > 20) {
        this.health = clamp(this.health + dt * 1.8, 0, this.maxHealth);
      }
    }
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
    }
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
    if (this.eatFlash > 0) this.eatFlash -= dt;
  }

  /** Spear thrust: the one attack that drives a wolf off. */
  hasSpear() {
    return (this.inventory.spear || 0) > 0;
  }

  spearDamage() {
    return this.hasSpear() ? 2 : 1;
  }

  /** Distance to the nearest resource, for the gather prompt. */
  nearestGatherable(world) {
    return world.nearestResource(this.x, this.y);
  }
}
