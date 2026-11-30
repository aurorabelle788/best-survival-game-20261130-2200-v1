// Emberfall Vale — crafting and building: the recipes that turn a
// gathered pile into fire, shelter and a spear. Gathering leads here;
// what is built here answers the night.
import { COST } from './config.js';

export const RECIPES = [
  { id: 'campfire', name: 'Campfire', desc: 'Warmth + healing glow. Wolves keep their distance.', cost: COST.campfire, key: '1' },
  { id: 'wall', name: 'Log Wall', desc: 'Blocks wolves. They chew through it — slowly.', cost: COST.wall, key: '2' },
  { id: 'shelter', name: 'Shelter', desc: 'A roof of boughs. Restores health faster nearby.', cost: COST.shelter, key: '3' },
  { id: 'torch', name: 'Torch', desc: 'Carry light with you. Small glow that pushes wolves back.', cost: COST.torch, key: '4' },
  { id: 'spear', name: 'Ember Spear', desc: 'Attack wolves with SPACE / click. Drives them off.', cost: COST.spear, key: '5' },
  { id: 'meal', name: 'Cooked Meal', desc: '2 berries + wood over fire. Restores 42 hunger.', cost: COST.meal, key: '6' },
];

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) || null;
}

export function costText(cost) {
  return Object.entries(cost)
    .filter(([, amount]) => amount > 0)
    .map(([key, amount]) => `${amount} ${key}`)
    .join(' + ');
}

/** Can the player afford this recipe right now? */
export function canAfford(recipe, player) {
  for (const [key, amount] of Object.entries(recipe.cost)) {
    if ((player.inventory[key] || 0) < amount) return false;
  }
  return true;
}

function spend(recipe, player) {
  for (const [key, amount] of Object.entries(recipe.cost)) {
    player.inventory[key] -= amount;
  }
}

/**
 * Craft a recipe: structures go into the world, gear into the pack.
 * Returns a message for the HUD toast, or null when unaffordable.
 */
export function craft(recipeId, world, player) {
  const recipe = recipeById(recipeId);
  if (!recipe || !canAfford(recipe, player)) return null;
  if (recipeId === 'meal') {
    spend(recipe, player);
    player.inventory.meal = (player.inventory.meal || 0) + 1;
    world.score += 10;
    return 'Cooked a hearty meal!';
  }
  if (recipeId === 'spear') {
    spend(recipe, player);
    player.inventory.spear = (player.inventory.spear || 0) + 1;
    world.score += 15;
    return 'Crafted an Ember Spear! Press SPACE to thrust.';
  }
  if (recipeId === 'torch') {
    spend(recipe, player);
    player.inventory.torch = (player.inventory.torch || 0) + 1;
    world.score += 10;
    return 'Crafted a Torch — carry the light with you.';
  }
  // Structures pay their cost inside world.build(); gear pays here.
  if (recipeId === 'campfire' || recipeId === 'wall' || recipeId === 'shelter') {
    world.build(recipeId, player);
    return null; // build() already floated its own message
  }
}

/** The one-line trade-off the crafting panel shows under each recipe. */
export function recipeHint(recipe, player) {
  if (canAfford(recipe, player)) return 'Ready to craft';
  const missing = Object.entries(recipe.cost)
    .filter(([key, amount]) => (player.inventory[key] || 0) < amount)
    .map(([key, amount]) => `${amount - (player.inventory[key] || 0)} more ${key}`)
    .join(', ');
  return `Need ${missing}`;
}
