// The screenshot scenes behind ?shot=start|play|night|build. Each one plays the real rules
// forward from a fresh game for a fixed number of steps, steered by a simple autopilot
// (walk to the nearest needed node and gather it, eat when hungry, stay by the fire at
// night), so the frame is what a short game really looks like and the same seed always
// gives the same frame.
import { NODE, PLAYER, STEP, WOLF } from './config.js';
import {
  addFloater,
  addParticles,
  isNight,
  stepBackdrop,
  stepGame,
} from './world.js';
import { nearestNode } from './resources.js';
import { nearestWolf } from './creatures.js';
import { nearestCampfire } from './player.js';
import { craftRecipe, placeCampfire } from './craft.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 20;
const PLAY_SECONDS = 60;
const NIGHT_SECONDS = 100;
const BUILD_SECONDS = 88;

/** Walk toward (tx, ty) and gather the nearest node when it is in reach. `caps` stops the
 *  gathering once the pack holds enough of a kind, so the staged pack reads like a real
 *  morning's work instead of a warehouse. */
function gatherControls(game, kinds, caps) {
  const player = game.player;
  const controls = { mx: 0, my: 0, interact: false, attack: false, eat: false, craft: '', place: null };
  if (player.hunger < 55 && (game.inv.berry > 0 || game.inv.cooked > 0)) controls.eat = true;
  // The nearest node of a wanted kind that is still below its cap, else the nearest node.
  let node = null;
  let bestDist = Infinity;
  for (const candidate of game.nodes) {
    if (!kinds.includes(candidate.kind)) continue;
    if (caps && game.inv[NODE[candidate.kind].yield] >= (caps[candidate.kind] ?? Infinity)) continue;
    const dist = Math.hypot(candidate.x - player.x, candidate.y - player.y);
    if (dist < bestDist) {
      bestDist = dist;
      node = candidate;
    }
  }
  if (node === null && caps === undefined) {
    for (const candidate of game.nodes) {
      const dist = Math.hypot(candidate.x - player.x, candidate.y - player.y);
      if (dist < bestDist) {
        bestDist = dist;
        node = candidate;
      }
    }
  }
  // With caps set and everything wanted already gathered, the forager rests.
  if (node === null) return controls;
  const dx = node.x - player.x;
  const dy = node.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < PLAYER.interactRange - 12) {
    controls.interact = true;
    return controls;
  }
  controls.mx = dx > 10 ? 1 : dx < -10 ? -1 : 0;
  controls.my = dy > 10 ? 1 : dy < -10 ? -1 : 0;
  return controls;
}

function nearFireControls(game) {
  const player = game.player;
  const controls = { mx: 0, my: 0, interact: false, attack: false, eat: false, craft: '', place: null };
  if (player.hunger < 55 && (game.inv.berry > 0 || game.inv.cooked > 0)) controls.eat = true;
  const wolf = nearestWolf(game, player.x, player.y, PLAYER.attackRange);
  if (wolf !== null) {
    controls.attack = true;
    return controls;
  }
  const fire = nearestCampfire(game, player.x, player.y, 100000);
  if (fire === null) return controls;
  const dx = fire.x - player.x;
  const dy = fire.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 110) {
    controls.mx = dx > 10 ? 1 : dx < -10 ? -1 : 0;
    controls.my = dy > 10 ? 1 : dy < -10 ? -1 : 0;
  }
  return controls;
}

function runSteps(game, seconds, controlsFn) {
  for (let index = 0; index < seconds / STEP; index += 1) {
    stepGame(game, controlsFn(game), STEP);
    if (game.over || game.won) break;
  }
}

/** Raise a campfire beside the player, trying a few clear spots until one takes. */
function raiseCampfire(game) {
  craftRecipe(game, '1');
  const spots = [
    [70, 30], [-70, 30], [70, -30], [-70, -30], [100, 0], [0, 100], [-100, 0], [0, -100],
  ];
  for (const [dx, dy] of spots) {
    game.placeMode = true;
    if (placeCampfire(game, game.player.x + dx, game.player.y + dy)) return true;
  }
  return false;
}

/** Put a wolf at a fixed offset from a point, for a staged night scene. */
function stageWolf(game, x, y) {
  game.wolves.push({ x, y, hp: WOLF.hp, biteCd: 2, growlCd: 5 });
}

export function stageShot(name, game) {
  const CAPS = { tree: 8, rock: 6, fiber: 3, bush: 10 };
  if (name === 'play') {
    // Chop one tree until the pack holds a little wood, then freeze mid-chop: the tree
    // still stands (one hit point left), chips fly, one floater reads the gain.
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
      stepGame(game, gatherControls(game, ['tree'], { tree: 2 }), STEP);
      if (game.inv.wood >= 2) break;
    }
    game.floaters.length = 0;
    const tree = nearestNode(game, game.player.x, game.player.y, PLAYER.interactRange + 30);
    if (tree !== null) {
      addParticles(game, tree.x, tree.y - 10, 16, '#6b4a2f', 150);
      addParticles(game, tree.x, tree.y - 20, 8, '#3f8540', 120);
      addFloater(game, tree.x, tree.y - 30, '+1 Wood', '#ffffff');
    }
    game.player.hp = 100;
    game.player.hunger = 100;
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'night') {
    runSteps(game, 78, (g) => gatherControls(g, ['tree', 'rock', 'fiber', 'bush'], CAPS));
    raiseCampfire(game);
    craftRecipe(game, '2');
    runSteps(game, NIGHT_SECONDS - 78, (g) => (isNight(g.world) ? nearFireControls(g) : gatherControls(g, ['tree', 'rock', 'fiber', 'bush'], CAPS)));
    // Two wolves closing in at the firelight's edge, where the glow still shows them.
    const fire = game.campfires[0];
    if (fire) {
      stageWolf(game, fire.x + 195, fire.y - 50);
      stageWolf(game, fire.x - 195, fire.y + 70);
    } else {
      stageWolf(game, game.player.x + 260, game.player.y - 40);
      stageWolf(game, game.player.x - 240, game.player.y + 60);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'build') {
    runSteps(game, 78, (g) => gatherControls(g, ['tree', 'rock', 'fiber', 'bush'], CAPS));
    raiseCampfire(game);
    craftRecipe(game, '2');
    craftRecipe(game, '3');
    craftRecipe(game, '4');
    craftRecipe(game, '4');
    runSteps(game, BUILD_SECONDS - 78, (g) => nearFireControls(g));
    // One wolf held at the fire's edge, and the fire still burning.
    const fire = game.campfires[0];
    if (fire) {
      stageWolf(game, fire.x + 200, fire.y + 30);
      addParticles(game, fire.x, fire.y - 14, 8, '#ff7b2d', 60);
    }
    game.player.hp = 100;
    game.player.hunger = 92;
    return { screen: SCREEN_PLAY, best: 0 };
  }

  // start: the title screen over a living morning in the vale.
  for (let index = 0; index < START_SECONDS / STEP; index += 1) stepBackdrop(game, STEP);
  return { screen: SCREEN_TITLE, best: 0 };
}
