// Crafting: the four recipes, what they cost, and where a campfire may be raised. A
// campfire is placed by hand (press 1, then click a spot near the player); the torch and
// the spear are made at once, and berries cook only beside a lit campfire.
import { CAMPFIRE, RECIPES } from './config.js';
import { nearestCampfire } from './player.js';

export function recipeByKey(key) {
  for (const recipe of RECIPES) if (recipe.key === key) return recipe;
  return null;
}

function hasCost(game, recipe) {
  for (const [item, amount] of Object.entries(recipe.cost)) {
    if (game.inv[item] < amount) return false;
  }
  return true;
}

function payCost(game, recipe) {
  for (const [item, amount] of Object.entries(recipe.cost)) game.inv[item] -= amount;
}

function costText(recipe) {
  return Object.entries(recipe.cost)
    .map(([item, amount]) => `${amount} ${item}`)
    .join(' + ');
}

/**
 * Try a recipe, by its key ('1'..'4'). Returns 'ok' when it was made, 'place' when the
 * campfire is now waiting for a click, 'need' when the player lacks the materials, 'fire'
 * when cooking needs a campfire nearby, and 'have' when the player already owns a spear.
 */
export function craftRecipe(game, key) {
  const recipe = recipeByKey(key);
  if (recipe === null) return 'need';
  if (recipe.id === 'campfire') {
    if (game.placeMode) {
      game.placeMode = false;
      return 'ok';
    }
    if (!hasCost(game, recipe)) {
      game.message = `Campfire needs ${costText(recipe)}.`;
      game.messageT = 2.2;
      return 'need';
    }
    game.placeMode = true;
    game.message = 'Click a clear spot near you to raise the campfire.';
    game.messageT = 3;
    return 'place';
  }
  if (recipe.id === 'cooked') {
    if (nearestCampfire(game, game.player.x, game.player.y, CAMPFIRE.cookRadius) === null) {
      game.message = 'Cook berries only beside a lit campfire.';
      game.messageT = 2.2;
      return 'fire';
    }
    if (!hasCost(game, recipe)) {
      game.message = 'No berries to cook — pick some from a bush.';
      game.messageT = 2.2;
      return 'need';
    }
    payCost(game, recipe);
    game.inv.cooked += 1;
    game.stats.crafted += 1;
    return 'ok';
  }
  if (recipe.id === 'spear' && game.inv.spear > 0) {
    game.message = 'You already carry a spear.';
    game.messageT = 2.2;
    return 'have';
  }
  if (!hasCost(game, recipe)) {
    game.message = `${recipe.name} needs ${costText(recipe)}.`;
    game.messageT = 2.2;
    return 'need';
  }
  payCost(game, recipe);
  if (recipe.id === 'torch') game.inv.torch += 1;
  if (recipe.id === 'spear') game.inv.spear = 1;
  game.stats.crafted += 1;
  return 'ok';
}

/**
 * Raise the campfire at a clicked world point. It must be near the player, on clear grass,
 * and away from other fires and nodes. Returns true when the fire was raised.
 */
export function placeCampfire(game, x, y) {
  const player = game.player;
  const recipe = recipeByKey('1');
  if (!game.placeMode) return false;
  game.placeMode = false;
  if (Math.hypot(x - player.x, y - player.y) > CAMPFIRE.placeRange) {
    game.message = 'Too far away — raise the fire closer to you.';
    game.messageT = 2.2;
    return false;
  }
  if (!hasCost(game, recipe)) {
    game.message = `Campfire needs ${costText(recipe)}.`;
    game.messageT = 2.2;
    return false;
  }
  for (const fire of game.campfires) {
    if (Math.hypot(fire.x - x, fire.y - y) < 90) {
      game.message = 'Too close to another campfire.';
      game.messageT = 2.2;
      return false;
    }
  }
  for (const node of game.nodes) {
    if (Math.hypot(node.x - x, node.y - y) < 44) {
      game.message = 'Clear that spot first — something grows there.';
      game.messageT = 2.2;
      return false;
    }
  }
  const tileX = Math.floor(x / 48);
  const tileY = Math.floor(y / 48);
  if (tileX < 1 || tileY < 1 || tileX >= game.world.tilesX - 1 || tileY >= game.world.tilesY - 1) {
    game.message = 'No room for a fire at the edge of the vale.';
    game.messageT = 2.2;
    return false;
  }
  if (game.world.tiles[tileY * game.world.tilesX + tileX] !== 0) {
    game.message = 'A campfire needs dry grass, not water.';
    game.messageT = 2.2;
    return false;
  }
  payCost(game, recipe);
  game.campfires.push({ x, y });
  game.stats.crafted += 1;
  game.message = 'The campfire catches — its light holds the night back.';
  game.messageT = 3;
  return true;
}
