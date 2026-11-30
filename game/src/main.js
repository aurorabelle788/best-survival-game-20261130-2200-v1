// Emberfall Vale — the game loop: screens, input, rules, and the
// screenshot hook. One frame at a time: read input, step the world,
// step the pack, draw everything. ?shot=day|night|gather|build freezes
// a staged scene instead of playing, for the screenshots.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, COST } from './config.js';
import { World, EVENT_DAY } from './world.js';
import { Player } from './player.js';
import { WolfPack } from './creatures.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { craft, recipeById } from './crafting.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const world = new World(1337);
const player = new Player(25 * 48, 17 * 48);
const pack = new WolfPack();
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sounds = new SoundBank();

const game = {
  world,
  player,
  pack,
  screen: 'title', // title | play | over | paused
  craftOpen: false,
  toast: null,
  toastTimer: 0,
  best: 0,
};

// Debug handle for play-testing (read-only from the console).
window.__emberfall = game;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
let frozen = false;

function showToast(text, seconds = 2.6) {
  game.toast = text;
  game.toastTimer = seconds;
}

/** Spear thrust: hit the nearest wolf in reach, or swing at the air. */
function spearAttack() {
  if (!player.alive || !player.hasSpear()) {
    if (player.alive) showToast('Craft a Spear first (C, then 5).');
    return;
  }
  const wolf = pack.nearestInReach(player, 86);
  if (wolf) {
    wolf.hit(player.spearDamage());
    sounds.spearHit();
    world.floaters.push({ x: wolf.x, y: wolf.y - 36, text: 'Thrust! The wolf flees!', color: '#ffd27a', life: 1.1 });
    if (wolf.dead) showToast('Wolf driven off! +30 score.');
  } else {
    sounds.chop();
    player.startSwing(world);
  }
}

/** Click handling: craft menu clicks, gather clicks, title/restart clicks. */
function handleClick(click) {
  sounds.unlock();
  if (game.screen === 'title') {
    startGame();
    return;
  }
  if (game.screen === 'over') {
    restart();
    return;
  }
  if (game.craftOpen) {
    // Craft menu occupies the right-hand panel; a click on a row crafts it.
    const x = 1280 - 380;
    const y = 84;
    if (click.x >= x && click.x <= x + 356 && click.y >= y + 44) {
      const index = Math.floor((click.y - (y + 44)) / 62);
      const recipes = ['campfire', 'wall', 'shelter', 'torch', 'spear', 'meal'];
      const id = recipes[index];
      if (id) {
        const msg = craft(id, world, player);
        if (msg) showToast(msg);
        sounds.craft();
      }
    }
    return;
  }
  // Click in the world: gather what is near, or thrust at a wolf.
  const worldX = click.x + renderer.camX;
  const worldY = click.y + renderer.camY;
  const wolf = pack.nearestInReach(player, 110);
  if (wolf && Math.hypot(wolf.x - worldX, wolf.y - worldY) < 60) {
    spearAttack();
    return;
  }
  const node = world.nearestResource(player.x, player.y);
  if (node && Math.hypot(node.x - worldX, node.y - worldY) < 90) {
    player.startSwing(world);
  }
}

function startGame() {
  game.screen = 'play';
  sounds.unlock();
  showToast('Survive! Gather by day — the wolves come at night.', 4);
}

function restart() {
  world.reset();
  player.x = 25 * 48;
  player.y = 17 * 48;
  player.health = 100;
  player.hunger = 100;
  player.warmth = 100;
  player.alive = true;
  player.inventory = { wood: 0, stone: 0, berry: 0, fibre: 0, meal: 0, spear: 0, torch: 0 };
  player.kills = 0;
  pack.wolves = [];
  pack.spawnedTonight = 0;
  game.screen = 'play';
  game.craftOpen = false;
  showToast('A new dawn in the vale. Gather, build, survive.', 4);
}

function update(dt) {
  if (game.screen !== 'play') return;
  const { dx, dy } = input.moveVector();
  player.move(dx, dy, dt, world);
  // A tap of E must chop too: a key pressed and released between two
  // frames still counts as a swing, not only a held key.
  if (input.wasPressed('e') || input.down('e')) player.startSwing(world);
  player.updateSwing(dt, world, (gained) => {
    sounds.chop();
    sounds.pickup();
  });
  world.step(dt);
  if (world.events & EVENT_DAY) {
    world.events = 0;
    player.daysSurvived = world.day - 1;
    sounds.dawn();
    showToast(`☀️ Day ${world.day} dawns! +100 score. The wolves retreat… for now.`, 3.5);
  }
  player.updateNeeds(dt, world);
  pack.update(dt, world, player);
  if (world.isNight() && pack.wolves.length > 0 && Math.random() < dt * 0.12) sounds.wolfGrowl();

  // Keyboard shortcuts.
  if (input.wasPressed('c')) {
    game.craftOpen = !game.craftOpen;
    sounds.unlock();
  }
  if (input.wasPressed('q')) {
    if (player.eat()) {
      sounds.eat();
      showToast('Ate something. Hunger restored.');
    } else {
      showToast('Nothing to eat — gather berries (pink bushes).');
    }
  }
  if (input.wasPressed('b')) {
    if (world.build('campfire', player)) {
      sounds.craft();
      showToast('Campfire built! Warmth and light.');
    } else {
      showToast(`Campfire needs ${COST.campfire.wood} wood + ${COST.campfire.stone} stone.`);
    }
  }
  if (input.wasPressed(' ')) spearAttack();
  if (input.wasPressed('p')) game.screen = 'paused';
  for (const key of ['1', '2', '3', '4', '5', '6']) {
    if (input.wasPressed(key) && game.craftOpen) {
      const recipe = recipeById(['campfire', 'wall', 'shelter', 'torch', 'spear', 'meal'][Number(key) - 1]);
      if (recipe) {
        const msg = craft(recipe.id, world, player);
        if (msg) showToast(msg);
        sounds.craft();
      }
    }
  }
  const click = input.takeClick();
  if (click) handleClick(click);

  if (game.toastTimer > 0) {
    game.toastTimer -= dt;
    if (game.toastTimer <= 0) game.toast = null;
  }
  if (!player.alive) {
    game.screen = 'over';
    game.best = Math.max(game.best, world.score);
    sounds.gameOver();
  }
  input.endFrame();
}

function frame(now) {
  if (frozen) return;
  const dt = Math.min(0.05, (now - (frame.last || now)) / 1000 || 0.016);
  frame.last = now;
  if (game.screen === 'paused') {
    if (input.wasPressed('p') || input.wasPressed('Enter')) game.screen = 'play';
    input.endFrame();
    renderer.draw(game);
    requestAnimationFrame(frame);
    return;
  }
  if (game.screen === 'title' && (input.wasPressed('Enter') || input.takeClick())) {
    startGame();
  }
  if (game.screen === 'over' && input.wasPressed('r')) restart();
  update(dt);
  renderer.draw(game);
  requestAnimationFrame(frame);
}

if (shotName) {
  // Screenshot mode: stage the scene, draw one frozen frame, stop.
  stageShot(shotName, game);
  game.screen = 'play';
  renderer.draw(game);
  frozen = true;
  document.title = `Emberfall Vale — ${shotName}`;
} else {
  requestAnimationFrame(frame);
}
