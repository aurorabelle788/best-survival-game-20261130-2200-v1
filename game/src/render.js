// Emberfall Vale — rendering: the whole painted vale on one canvas.
// World, weather, firelight, wolves and the survivor, then a HUD drawn
// in the same wood-and-ember art so the screenshots read at a glance.
import { TILE, WORLD_COLS, WORLD_ROWS, VIEW_W, VIEW_H, PALETTE, NIGHT_START } from './config.js';
import { clamp, lerp } from './rng.js';
import { RECIPES, canAfford, costText, recipeHint } from './crafting.js';

const INVENTORY_SLOTS = [
  { key: 'wood', label: 'Wood', color: '#a9743c', glyph: '🪵' },
  { key: 'stone', label: 'Stone', color: '#b9b9c2', glyph: '🪨' },
  { key: 'berry', label: 'Berries', color: '#e0607f', glyph: '🫐' },
  { key: 'fibre', label: 'Fibre', color: '#e8d878', glyph: '🌾' },
  { key: 'meal', label: 'Meal', color: '#ffcf7d', glyph: '🍲' },
  { key: 'spear', label: 'Spear', color: '#d8d8de', glyph: '🔱' },
  { key: 'torch', label: 'Torch', color: '#ff9a3c', glyph: '🔥' },
];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camX = 0;
    this.camY = 0;
  }

  /** Camera: follow the survivor, clamped to the vale's edges. */
  camera(player) {
    this.camX = clamp(player.x - VIEW_W / 2, 0, 2400 - VIEW_W);
    this.camY = clamp(player.y - VIEW_H / 2, 0, 1632 - VIEW_H);
  }

  draw(game) {
    const { world, player, pack } = game;
    const ctx = this.ctx;
    this.camera(player);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(-this.camX, -this.camY);
    this.drawGround(ctx, world);
    this.drawStructures(ctx, world);
    this.drawResources(ctx, world);
    this.drawWolves(ctx, pack, world);
    this.drawPlayer(ctx, player, world);
    this.drawParticles(ctx, world);
    this.drawFloaters(ctx, world);
    ctx.restore();
    this.drawNight(ctx, world, player);
    this.drawHud(ctx, game);
    if (game.screen === 'title') this.drawTitle(ctx, game);
    if (game.screen === 'over') this.drawGameOver(ctx, game);
    if (game.craftOpen) this.drawCraftMenu(ctx, game);
    if (game.toast) this.drawToast(ctx, game);
  }

  drawGround(ctx, world) {
    const x0 = Math.max(0, Math.floor(this.camX / TILE));
    const y0 = Math.max(0, Math.floor(this.camY / TILE));
    const x1 = Math.min(WORLD_COLS - 1, Math.ceil((this.camX + VIEW_W) / TILE));
    const y1 = Math.min(WORLD_ROWS - 1, Math.ceil((this.camY + VIEW_H) / TILE));
    for (let row = y0; row <= y1; row += 1) {
      for (let col = x0; col <= x1; col += 1) {
        const tile = world.tiles[row][col];
        const x = col * TILE;
        const y = row * TILE;
        const shade = ((col * 7 + row * 13) % 5) / 5;
        if (tile === 'water') {
          ctx.fillStyle = shade > 0.5 ? PALETTE.water : PALETTE.waterDeep;
          ctx.fillRect(x, y, TILE, TILE);
          ctx.strokeStyle = 'rgba(255,255,255,0.18)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + 8, y + 16 + shade * 14);
          ctx.lineTo(x + 40, y + 16 + shade * 14);
          ctx.stroke();
        } else if (tile === 'dirt') {
          ctx.fillStyle = '#9a7a52';
          ctx.fillRect(x, y, TILE, TILE);
          ctx.fillStyle = 'rgba(0,0,0,0.08)';
          ctx.fillRect(x + 6, y + 10, 10, 6);
          ctx.fillRect(x + 28, y + 30, 12, 6);
        } else {
          ctx.fillStyle = tile === 'dry' ? PALETTE.grassDry : (shade > 0.6 ? PALETTE.grassLight : PALETTE.grassDark);
          ctx.fillRect(x, y, TILE, TILE);
          // Tufts of grass so the ground never reads flat.
          ctx.strokeStyle = 'rgba(0,0,0,0.14)';
          ctx.lineWidth = 2;
          const gx = x + 10 + shade * 22;
          const gy = y + 12 + shade * 20;
          ctx.beginPath();
          ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 8);
          ctx.moveTo(gx + 5, gy); ctx.lineTo(gx + 8, gy - 9);
          ctx.stroke();
        }
      }
    }
  }

  drawResources(ctx, world) {
    for (const node of world.resources) {
      const wobble = node.shake > 0 ? Math.sin(node.shake * 40) * 3 : 0;
      const x = node.x + wobble;
      const y = node.y;
      if (node.kind === 'tree') {
        ctx.fillStyle = PALETTE.wood;
        ctx.fillRect(x - 6, y - 2, 12, 26);
        ctx.fillStyle = PALETTE.leaf;
        ctx.beginPath(); ctx.arc(x, y - 22, 30, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = PALETTE.leafLight;
        ctx.beginPath(); ctx.arc(x - 10, y - 30, 18, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 12, y - 28, 14, 0, Math.PI * 2); ctx.fill();
        // Health pips: a tree shows how many chops it has left.
        for (let i = 0; i < node.hp; i += 1) {
          ctx.fillStyle = '#ffd27a';
          ctx.fillRect(x - 12 + i * 9, y - 58, 7, 7);
        }
      } else if (node.kind === 'rock') {
        ctx.fillStyle = PALETTE.stoneDark;
        ctx.beginPath();
        ctx.moveTo(x - 26, y + 14); ctx.lineTo(x - 18, y - 18); ctx.lineTo(x + 8, y - 24);
        ctx.lineTo(x + 26, y + 2); ctx.lineTo(x + 18, y + 16); ctx.closePath(); ctx.fill();
        ctx.fillStyle = PALETTE.stone;
        ctx.beginPath();
        ctx.moveTo(x - 18, y + 10); ctx.lineTo(x - 12, y - 14); ctx.lineTo(x + 6, y - 18);
        ctx.lineTo(x + 18, y + 2); ctx.lineTo(x + 10, y + 12); ctx.closePath(); ctx.fill();
        for (let i = 0; i < node.hp; i += 1) {
          ctx.fillStyle = '#ffd27a';
          ctx.fillRect(x - 12 + i * 9, y - 34, 7, 7);
        }
      } else if (node.kind === 'berry') {
        ctx.fillStyle = '#2f6b2a';
        ctx.beginPath(); ctx.arc(x, y + 4, 22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3f8a34';
        ctx.beginPath(); ctx.arc(x - 8, y - 2, 13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = PALETTE.berry;
        for (const [bx, by] of [[-10, 2], [6, -4], [12, 8], [-2, 12]]) {
          ctx.beginPath(); ctx.arc(x + bx, y + by, 5, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        // Fibre tufts: tall golden grass.
        ctx.strokeStyle = PALETTE.fibre;
        ctx.lineWidth = 3;
        for (let i = -2; i <= 2; i += 1) {
          ctx.beginPath();
          ctx.moveTo(x + i * 7, y + 14);
          ctx.quadraticCurveTo(x + i * 9, y - 8, x + i * 12, y - 18);
          ctx.stroke();
        }
      }
    }
  }

  drawStructures(ctx, world) {
    for (const s of world.structures) {
      if (s.kind === 'campfire') {
        ctx.fillStyle = '#5a5a60';
        ctx.beginPath(); ctx.arc(s.x, s.y + 8, 26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3c3c42';
        ctx.beginPath(); ctx.arc(s.x, s.y + 8, 18, 0, Math.PI * 2); ctx.fill();
        // Crossed logs.
        ctx.strokeStyle = '#6e4f2a';
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(s.x - 16, s.y - 2); ctx.lineTo(s.x + 16, s.y + 16); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(s.x + 16, s.y - 2); ctx.lineTo(s.x - 16, s.y + 16); ctx.stroke();
        // Flame, flickering.
        const fl = 1 + Math.sin(world.time * 9 + s.flicker * 9) * 0.16;
        ctx.fillStyle = '#ff7a1e';
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - 34 * fl);
        ctx.quadraticCurveTo(s.x + 13, s.y - 8, s.x + 6, s.y + 8);
        ctx.quadraticCurveTo(s.x - 6, s.y + 8, s.x - 13, s.y - 8);
        ctx.quadraticCurveTo(s.x - 6, s.y - 18, s.x, s.y - 34 * fl);
        ctx.fill();
        ctx.fillStyle = '#ffd23c';
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - 20 * fl);
        ctx.quadraticCurveTo(s.x + 8, s.y - 2, s.x, s.y + 8);
        ctx.quadraticCurveTo(s.x - 8, s.y - 2, s.x, s.y - 20 * fl);
        ctx.fill();
      } else if (s.kind === 'wall') {
        ctx.fillStyle = '#7a5a34';
        ctx.fillRect(s.x - 34, s.y - 26, 68, 34);
        ctx.fillStyle = '#8d6b40';
        ctx.fillRect(s.x - 34, s.y - 26, 68, 8);
        ctx.strokeStyle = '#5e4526';
        ctx.lineWidth = 3;
        for (let i = -1; i <= 1; i += 1) {
          ctx.beginPath(); ctx.moveTo(s.x + i * 22, s.y - 26); ctx.lineTo(s.x + i * 22, s.y + 8); ctx.stroke();
        }
        // Wall health bar.
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(s.x - 24, s.y - 38, 48, 7);
        ctx.fillStyle = '#7ddc7d';
        ctx.fillRect(s.x - 24, s.y - 38, 48 * (s.hp / 40), 7);
      } else if (s.kind === 'shelter') {
        ctx.fillStyle = '#8a6b48';
        ctx.fillRect(s.x - 52, s.y - 6, 104, 12);
        ctx.fillStyle = '#3f7a34';
        ctx.beginPath();
        ctx.moveTo(s.x - 60, s.y - 4); ctx.lineTo(s.x, s.y - 58); ctx.lineTo(s.x + 60, s.y - 4);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#5da244';
        ctx.beginPath();
        ctx.moveTo(s.x - 44, s.y - 6); ctx.lineTo(s.x, s.y - 46); ctx.lineTo(s.x + 44, s.y - 6);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#6e4f2a';
        ctx.fillRect(s.x - 52, s.y - 6, 8, 34);
        ctx.fillRect(s.x + 44, s.y - 6, 8, 34);
      } else if (s.kind === 'torch') {
        ctx.strokeStyle = '#6e4f2a';
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(s.x, s.y + 12); ctx.lineTo(s.x, s.y - 14); ctx.stroke();
        ctx.fillStyle = '#ff9a3c';
        ctx.beginPath(); ctx.arc(s.x, s.y - 20, 9 + Math.sin(world.time * 11) * 1.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd23c';
        ctx.beginPath(); ctx.arc(s.x, s.y - 20, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  drawWolves(ctx, pack, world) {
    for (const wolf of pack.wolves) {
      const bob = Math.sin(wolf.bob) * 2;
      const facingLeft = wolf.state === 'flee';
      ctx.save();
      ctx.translate(wolf.x, wolf.y + bob);
      // Ember wolf: dark grey body, glowing orange eyes, ember-tipped tail.
      ctx.fillStyle = '#3a3f4a';
      ctx.beginPath(); ctx.ellipse(0, 0, 26, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2c3038';
      ctx.beginPath(); ctx.arc(facingLeft ? -24 : 24, -8, 12, 0, Math.PI * 2); ctx.fill();
      // Ears.
      ctx.beginPath();
      ctx.moveTo(facingLeft ? -30 : 18, -16); ctx.lineTo(facingLeft ? -26 : 22, -28); ctx.lineTo(facingLeft ? -20 : 28, -16);
      ctx.closePath(); ctx.fill();
      // Snout.
      ctx.fillStyle = '#23262d';
      ctx.beginPath(); ctx.arc(facingLeft ? -34 : 34, -4, 7, 0, Math.PI * 2); ctx.fill();
      // Glowing ember eyes — the thing you spot first in the dark.
      ctx.fillStyle = '#ff7a1e';
      ctx.beginPath(); ctx.arc(facingLeft ? -26 : 22, -10, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(facingLeft ? -18 : 30, -10, 3.2, 0, Math.PI * 2); ctx.fill();
      // Tail with an ember tip.
      ctx.strokeStyle = '#3a3f4a';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(facingLeft ? 24 : -24, -2); ctx.lineTo(facingLeft ? 38 : -38, -12); ctx.stroke();
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath(); ctx.arc(facingLeft ? 38 : -38, -12, 4, 0, Math.PI * 2); ctx.fill();
      // Legs.
      ctx.strokeStyle = '#2c3038';
      ctx.lineWidth = 5;
      for (const lx of [-14, -4, 8, 16]) {
        ctx.beginPath(); ctx.moveTo(lx, 10); ctx.lineTo(lx + Math.sin(wolf.bob + lx) * 3, 20); ctx.stroke();
      }
      ctx.restore();
      // Wolf health pips when hurt.
      if (wolf.hp < wolf.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(wolf.x - 18, wolf.y - 40, 36, 6);
        ctx.fillStyle = '#ff6b5e';
        ctx.fillRect(wolf.x - 18, wolf.y - 40, 36 * (wolf.hp / wolf.maxHp), 6);
      }
      // "!" when it is about to bite.
      if (wolf.state === 'attack') {
        ctx.fillStyle = '#ffd23c';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', wolf.x, wolf.y - 44);
      }
    }
  }

  drawPlayer(ctx, player, world) {
    if (!player.alive) {
      // Fallen survivor: lying flat, hat beside them.
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(Math.PI / 2);
      this.drawSurvivorBody(ctx, player, world, true);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.translate(player.x, player.y);
    if (player.hurtFlash > 0 && Math.floor(player.hurtFlash * 12) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }
    this.drawSurvivorBody(ctx, player, world, false);
    ctx.restore();
    // Swing arc while chopping/mining.
    if (player.swing > 0 && player.swingTarget) {
      const t = player.swing;
      const node = player.swingTarget;
      const angle = Math.atan2(node.y - player.y, node.x - player.x) - 1.1 + t * 2.2;
      const sx = player.x + Math.cos(angle) * 34;
      const sy = player.y + Math.sin(angle) * 34;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 38, angle - 0.5, angle + 0.3);
      ctx.stroke();
      ctx.fillStyle = '#ffd27a';
      ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.fill();
    }
  }

  /** The survivor themself: green hood, satchel, boots — drawn once, reused. */
  drawSurvivorBody(ctx, player, world, fallen) {
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 16, 18, 7, 0, 0, Math.PI * 2); ctx.fill();
    // Legs / boots.
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(-11, 6, 9, 12);
    ctx.fillRect(3, 6, 9, 12);
    // Tunic.
    ctx.fillStyle = '#4e7a3a';
    ctx.beginPath();
    ctx.roundRect(-14, -12, 28, 22, 8);
    ctx.fill();
    // Belt + satchel.
    ctx.fillStyle = '#6e4f2a';
    ctx.fillRect(-14, 2, 28, 5);
    ctx.fillStyle = '#8a6b48';
    ctx.fillRect(8, -2, 12, 12);
    // Arms.
    ctx.fillStyle = '#4e7a3a';
    ctx.fillRect(-19, -10, 7, 18);
    ctx.fillRect(12, -10, 7, 18);
    // Head + hood.
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath(); ctx.arc(0, -20, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3f6b2f';
    ctx.beginPath(); ctx.arc(0, -22, 12, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-12, -22); ctx.lineTo(0, -36); ctx.lineTo(12, -22); ctx.closePath(); ctx.fill();
    // Spear in hand when crafted.
    if (player.hasSpear()) {
      ctx.strokeStyle = '#8a6b48';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(18, -26); ctx.lineTo(26, 12); ctx.stroke();
      ctx.fillStyle = '#d8d8de';
      ctx.beginPath(); ctx.moveTo(18, -34); ctx.lineTo(24, -24); ctx.lineTo(12, -24); ctx.closePath(); ctx.fill();
    }
    // Torch glow in hand when carried.
    if ((player.inventory.torch || 0) > 0) {
      const glow = ctx.createRadialGradient(-20, -8, 2, -20, -8, 46);
      glow.addColorStop(0, 'rgba(255,170,60,0.5)');
      glow.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(-20, -8, 46, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawParticles(ctx, world) {
    for (const p of world.particles) {
      if (p.x < this.camX - 20 || p.x > this.camX + VIEW_W + 20 || p.y < this.camY - 20 || p.y > this.camY + VIEW_H + 20) continue;
      if (p.kind === 'ember') {
        ctx.fillStyle = 'rgba(255,154,60,0.85)';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'leaf') {
        ctx.fillStyle = 'rgba(190,200,90,0.8)';
        ctx.fillRect(p.x, p.y, p.size + 2, p.size);
      } else {
        ctx.fillStyle = p.color || '#c9c9c9';
        ctx.fillRect(p.x - 1, p.y - 3, 3, 6);
      }
    }
    // Rain streaks when it rains.
    if (world.rain > 0.05) {
      ctx.strokeStyle = `rgba(180,200,230,${0.35 * world.rain})`;
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 40; i += 1) {
        const rx = this.camX + ((i * 137 + world.time * 300) % (VIEW_W + 40));
        const ry = this.camY + ((i * 89 + world.time * 520) % (VIEW_H + 40));
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 6, ry + 18); ctx.stroke();
      }
    }
  }

  drawFloaters(ctx, world) {
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    for (const f of world.floaters) {
      ctx.globalAlpha = clamp(f.life, 0, 1);
      ctx.fillStyle = f.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  /** Night falls as a dark wash, punched through by firelight and torch glow. */
  drawNight(ctx, world, player) {
    const dark = world.darkness();
    if (dark <= 0.02) return;
    ctx.fillStyle = `rgba(8,14,44,${0.62 * dark})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lights = [];
    for (const s of world.structures) {
      if (s.lit) lights.push([s.x - this.camX, s.y - this.camY, s.kind === 'campfire' ? 250 : 130]);
    }
    if ((player.inventory.torch || 0) > 0) lights.push([player.x - this.camX, player.y - this.camY, 150]);
    lights.push([player.x - this.camX, player.y - this.camY, 70]);
    for (const [lx, ly, radius] of lights) {
      const flicker = radius * (0.94 + Math.sin(world.time * 8 + lx) * 0.05);
      const glow = ctx.createRadialGradient(lx, ly, 8, lx, ly, flicker);
      glow.addColorStop(0, 'rgba(255,170,70,0.55)');
      glow.addColorStop(0.55, 'rgba(255,140,50,0.18)');
      glow.addColorStop(1, 'rgba(255,140,50,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(lx, ly, flicker, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ---- HUD: same wood-and-ember art as the world, big and legible ----
  panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(20,16,10,0.78)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
    ctx.strokeStyle = '#c9a25e';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.stroke();
  }

  bar(ctx, x, y, w, h, fraction, fill, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill();
    ctx.fillStyle = fill;
    if (fraction > 0) {
      ctx.beginPath(); ctx.roundRect(x + 2, y + 2, (w - 4) * clamp(fraction, 0, 1), h - 4, 5); ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + h - 5);
    ctx.textAlign = 'left'; // the HUD's labels are left-aligned; leave it that way
  }

  drawHud(ctx, game) {
    const { world, player } = game;
    ctx.textAlign = 'left';
    // Top-left: health, hunger, warmth.
    this.panel(ctx, 12, 12, 300, 108);
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('HEALTH', 24, 36);
    this.bar(ctx, 110, 22, 186, 20, player.health / player.maxHealth, '#e0483e', `${Math.ceil(player.health)}`);
    ctx.fillStyle = '#ffd27a';
    ctx.fillText('HUNGER', 24, 66);
    this.bar(ctx, 110, 52, 186, 20, player.hunger / player.maxHunger, '#e8912d', `${Math.ceil(player.hunger)}`);
    ctx.fillStyle = '#ffd27a';
    ctx.fillText('WARMTH', 24, 96);
    this.bar(ctx, 110, 82, 186, 20, player.warmth / 100, '#ff9a3c', `${Math.ceil(player.warmth)}`);
    // Top-centre: day + clock.
    this.panel(ctx, VIEW_W / 2 - 170, 12, 340, 56);
    const phase = world.isNight() ? 'NIGHT' : world.dayTime < NIGHT_START - 0.08 ? 'DAY' : 'DUSK';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`DAY ${world.day}  •  ${phase}`, VIEW_W / 2, 34);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#ffd27a';
    const hour = Math.floor(6 + world.dayTime * 24) % 24;
    ctx.fillText(`Score ${world.score}   •   ${String(hour).padStart(2, '0')}:00   •   ${player.kills} wolves slain`, VIEW_W / 2, 56);
    // Top-right: objective chip.
    this.panel(ctx, VIEW_W - 272, 12, 260, 56);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(world.isNight() ? 'WOLVES ARE OUT —' : 'Gather by day,', VIEW_W - 142, 34);
    ctx.fillText(world.isNight() ? 'stay by the fire!' : 'survive the night!', VIEW_W - 142, 56);
    // Bottom: inventory bar.
    const slotW = 92;
    const barW = INVENTORY_SLOTS.length * slotW + 16;
    const barX = (VIEW_W - barW) / 2;
    const barY = VIEW_H - 66;
    this.panel(ctx, barX, barY, barW, 54);
    INVENTORY_SLOTS.forEach((slot, i) => {
      const x = barX + 8 + i * slotW;
      const count = player.inventory[slot.key] || 0;
      const selected = player.selected === slot.key;
      ctx.fillStyle = selected ? 'rgba(255,210,122,0.35)' : 'rgba(255,255,255,0.06)';
      ctx.beginPath(); ctx.roundRect(x, barY + 6, slotW - 6, 42, 8); ctx.fill();
      if (selected) {
        ctx.strokeStyle = '#ffd27a';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(x, barY + 6, slotW - 6, 42, 8); ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(slot.glyph, x + (slotW - 6) / 2, barY + 27);
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(`${slot.label} ×${count}`, x + (slotW - 6) / 2, barY + 44);
    });
    // Context prompt above the inventory.
    const near = player.nearestGatherable(world);
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    let prompt = 'WASD move • E gather • C craft • Q eat • SPACE spear • B campfire';
    if (near) {
      const name = near.kind === 'tree' ? 'tree' : near.kind === 'rock' ? 'rock' : near.kind === 'berry' ? 'berry bush' : 'fibre tuft';
      prompt = `Press E to chop this ${name}  •  C to craft  •  Q to eat`;
    }
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const pw = ctx.measureText(prompt).width + 24;
    ctx.beginPath(); ctx.roundRect((VIEW_W - pw) / 2, VIEW_H - 104, pw, 30, 8); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(prompt, VIEW_W / 2, VIEW_H - 83);
  }

  drawCraftMenu(ctx, game) {
    const { world, player } = game;
    const x = VIEW_W - 380;
    const y = 84;
    const rowH = 62;
    const h = 44 + RECIPES.length * rowH + 14;
    this.panel(ctx, x, y, 356, h);
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('🔨 CRAFTING  (C to close)', x + 16, y + 30);
    RECIPES.forEach((recipe, i) => {
      const ry = y + 44 + i * rowH;
      const ok = canAfford(recipe, player);
      ctx.fillStyle = ok ? 'rgba(125,220,125,0.14)' : 'rgba(255,255,255,0.05)';
      ctx.beginPath(); ctx.roundRect(x + 10, ry, 336, rowH - 8, 8); ctx.fill();
      ctx.fillStyle = ok ? '#ffffff' : '#b9b9b9';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText(`[${recipe.key}] ${recipe.name}`, x + 22, ry + 22);
      ctx.font = '14px sans-serif';
      ctx.fillStyle = '#ffd27a';
      ctx.fillText(`${costText(recipe.cost)}  —  ${recipeHint(recipe, player)}`, x + 22, ry + 44);
    });
    ctx.fillStyle = '#ffffff';
    ctx.font = '14px sans-serif';
    ctx.fillText('Click a recipe or press its number key.', x + 16, y + h - 12);
  }

  drawToast(ctx, game) {
    ctx.font = 'bold 19px sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(game.toast).width + 36;
    ctx.fillStyle = 'rgba(20,16,10,0.85)';
    ctx.beginPath(); ctx.roundRect((VIEW_W - w) / 2, 132, w, 38, 10); ctx.fill();
    ctx.strokeStyle = '#ffd27a';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect((VIEW_W - w) / 2, 132, w, 38, 10); ctx.stroke();
    ctx.fillStyle = '#ffd27a';
    ctx.fillText(game.toast, VIEW_W / 2, 158);
  }

  drawTitle(ctx, game) {
    ctx.fillStyle = 'rgba(8,12,28,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('EMBERFALL VALE', VIEW_W / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = '24px Georgia, serif';
    ctx.fillText('A survival game of wood, fire and hungry nights', VIEW_W / 2, 232);
    ctx.font = '19px sans-serif';
    ctx.fillStyle = '#e8e8e8';
    ctx.fillText('Gather wood, stone, berries and fibre by day.', VIEW_W / 2, 300);
    ctx.fillText('Build campfires, walls and a shelter. Craft a spear.', VIEW_W / 2, 330);
    ctx.fillText('When night falls the ember wolves come — stay in the light.', VIEW_W / 2, 360);
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('Press ENTER or click to begin', VIEW_W / 2, 440);
    ctx.fillStyle = '#c9c9c9';
    ctx.font = '16px sans-serif';
    ctx.fillText('WASD / arrows move  •  E gather  •  C craft  •  B campfire  •  Q eat  •  SPACE spear  •  P pause', VIEW_W / 2, 490);
    ctx.fillText('Survive as many days as you can. Your score grows with every dawn.', VIEW_W / 2, 520);
  }

  drawGameOver(ctx, game) {
    ctx.fillStyle = 'rgba(10,6,6,0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff6b5e';
    ctx.font = 'bold 58px Georgia, serif';
    ctx.fillText('THE VALE CLAIMS YOU', VIEW_W / 2, 260);
    ctx.fillStyle = '#ffffff';
    ctx.font = '22px sans-serif';
    ctx.fillText(`You survived ${game.world.day - 1} day${game.world.day - 1 === 1 ? '' : 's'}  •  Score ${game.world.score}  •  Gathered ${game.world.gathered}  •  Built ${game.world.built}  •  Wolves slain ${game.player.kills}`, VIEW_W / 2, 320);
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('Press R to try again', VIEW_W / 2, 400);
  }
}
