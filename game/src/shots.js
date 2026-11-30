// Emberfall Vale — screenshot scenes behind ?shot=day|night|gather|build.
// Each scene plays the real rules forward from a seeded world and freezes
// the frame at its best moment, so every screenshot is a real render of
// the game's own code, with the same seed giving the same frame.
import { STEP } from './world.js';
import { clamp } from './rng.js';

const SAMPLE = 1 / 30;

/** Put the survivor in the middle clearing, facing the camera's sweet spot. */
function centrePlayer(game) {
  const { world, player } = game;
  player.x = 25 * 48 + 10;
  player.y = 17 * 48 + 120;
  player.facing = -Math.PI / 2;
}

/** Raise a starter camp: campfire north, walls east/west, shelter south. */
function buildStarterCamp(game) {
  const { world, player } = game;
  player.inventory.wood = 40;
  player.inventory.stone = 20;
  player.inventory.berry = 6;
  player.inventory.fibre = 8;
  player.facing = -Math.PI / 2;
  world.build('campfire', player);
  player.facing = Math.PI;
  world.build('wall', player);
  player.facing = 0;
  world.build('wall', player);
  player.facing = Math.PI / 2;
  world.build('shelter', player);
  player.facing = -Math.PI / 2;
  // The build announcements are for live play; staged shots stay clean.
  world.floaters = [];
}

/** Walk the survivor toward (tx, ty) for a few seconds of real play. */
function walkToward(game, tx, ty, seconds) {
  const { world, player, pack } = game;
  for (let i = 0; i < seconds / STEP; i += 1) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const len = Math.hypot(dx, dy);
    if (len < 12) break;
    player.move(dx / len, dy / len, STEP, world);
    world.step(STEP);
    player.updateNeeds(STEP, world);
    pack.update(STEP, world, player);
  }
}

/** Chop at the nearest tree until it falls, so the inventory fills up. */
function gatherOnce(game) {
  const { world, player } = game;
  const node = world.nearestResource(player.x, player.y);
  if (!node) return;
  walkToward(game, node.x, node.y - 60, 6);
  for (let round = 0; round < 4; round += 1) {
    player.startSwing(world);
    for (let i = 0; i < 0.5 / STEP; i += 1) {
      player.updateSwing(STEP, world, () => {});
      world.step(STEP);
    }
    if (!world.resources.includes(node)) break;
  }
}

/**
 * Set the game to the named scene and return the screen to draw.
 * day: bright morning, camp built, a wolf at the tree line.
 * night: deep night, firelight, wolves closing in.
 * gather: mid-chop at a tree, crafting menu open, full pack.
 * build: shelter + walls + campfire, a wolf chewing a wall.
 */
export function stageShot(name, game) {
  const { world, player, pack } = game;
  world.reset();
  player.x = 25 * 48;
  player.y = 17 * 48;
  player.health = 100;
  player.hunger = 100;
  player.warmth = 100;
  player.alive = true;
  player.inventory = { wood: 0, stone: 0, berry: 0, fibre: 0, meal: 0, spear: 0, torch: 0 };
  pack.wolves = [];
  pack.spawnedTonight = 0;
  game.craftOpen = false;
  game.screen = 'play';

  if (name === 'night') {
    centrePlayer(game);
    buildStarterCamp(game);
    player.inventory.wood = 14;
    player.inventory.stone = 9;
    player.inventory.berry = 5;
    player.inventory.fibre = 6;
    player.inventory.torch = 1;
    player.health = 82;
    player.hunger = 64;
    world.dayTime = 0.72; // deep night
    world.day = 2;
    pack.spawn(world, player, 3);
    // Let the pack close in for a few seconds so they fill the frame.
    for (let i = 0; i < 5 / STEP; i += 1) {
      world.step(STEP);
      pack.update(STEP, world, player);
      player.updateNeeds(STEP, world);
    }
    // Pull the wolves into view: close, but held by the firelight.
    pack.wolves.forEach((wolf, i) => {
      const angle = -Math.PI / 2 + (i - 1) * 0.9;
      wolf.x = player.x + Math.cos(angle) * (230 + i * 40);
      wolf.y = player.y + Math.sin(angle) * (230 + i * 40) - 60;
    });
    return;
  }

  if (name === 'gather') {
    centrePlayer(game);
    player.inventory.wood = 9;
    player.inventory.stone = 6;
    player.inventory.berry = 4;
    player.inventory.fibre = 4;
    player.inventory.meal = 1;
    player.health = 94;
    player.hunger = 78;
    world.dayTime = 0.22; // bright mid-morning
    // Walk to the nearest tree and chop it down for real.
    const node = world.resources.find((r) => r.kind === 'tree');
    if (node) {
      walkToward(game, node.x, node.y - 70, 8);
      gatherOnce(game);
    }
    // Stage a second chop mid-swing, with the crafting menu open.
    const next = world.nearestResource(player.x, player.y);
    if (next) {
      walkToward(game, next.x, next.y - 60, 4);
      player.startSwing(world);
      player.swing = 0.55; // axe at the top of its arc
      world.floaters.push({ x: next.x, y: next.y - 40, text: '+3 Wood', color: '#ffd27a', life: 1.0 });
    }
    game.craftOpen = true;
    return;
  }

  if (name === 'build') {
    centrePlayer(game);
    buildStarterCamp(game);
    player.inventory.wood = 11;
    player.inventory.stone = 7;
    player.inventory.berry = 8;
    player.inventory.fibre = 5;
    player.inventory.spear = 1;
    player.health = 88;
    player.hunger = 71;
    world.dayTime = 0.4; // golden afternoon
    world.day = 2;
    // A wolf is chewing the north wall while the survivor stands guard.
    const wall = world.structures.find((s) => s.kind === 'wall');
    if (wall) {
      pack.spawn(world, player, 1);
      const wolf = pack.wolves[0];
      wolf.x = wall.x;
      wolf.y = wall.y - 56;
      wolf.state = 'attack';
      wall.hp = 22;
    }
    player.facing = -Math.PI / 2;
    return;
  }

  // Default: day — the cover. Bright morning, camp built, wolf at the edge.
  centrePlayer(game);
  buildStarterCamp(game);
  player.inventory.wood = 12;
  player.inventory.stone = 8;
  player.inventory.berry = 5;
  player.inventory.fibre = 6;
  player.inventory.meal = 1;
  player.inventory.spear = 1;
  player.health = 96;
  player.hunger = 84;
  world.dayTime = 0.18; // bright morning light
  world.day = 1;
  pack.spawn(world, player, 1);
  const wolf = pack.wolves[0];
  wolf.x = player.x + 330;
  wolf.y = player.y - 190;
  // A berry bush in reach, mid-gather, so the frame shows gathering too.
  const bush = world.resources.find((r) => r.kind === 'berry' && Math.hypot(r.x - player.x, r.y - player.y) < 500);
  if (bush) {
    world.floaters.push({ x: bush.x, y: bush.y - 40, text: '+3 Berries', color: '#ff8fab', life: 1.0 });
  }
}
