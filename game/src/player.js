// Rin the Forager: movement with obstacle collision, hunger and health, and eating. No
// drawing and no browser in here; the world tick calls stepPlayer() and reads the events.
import { BERRY_FOOD, CAMPFIRE, COOKED_FOOD, COOKED_HEAL, PLAYER, WORLD } from './config.js';

const GRASS_TILE = 0;

export function createPlayer(world) {
  return {
    x: (world.tilesX * WORLD.tile) / 2,
    y: (world.tilesY * WORLD.tile) / 2,
    facing: 1,
    hp: PLAYER.maxHp,
    hunger: PLAYER.maxHunger,
    invulnerable: 0,
    attackCd: 0,
    interactCd: 0,
    moving: false,
    walkPhase: 0,
  };
}

/** True when a circle of `radius` at (x, y) may stand there: grass, no tree, rock or fire. */
export function canStand(game, x, y, radius) {
  const world = game.world;
  const left = Math.floor((x - radius) / WORLD.tile);
  const right = Math.floor((x + radius) / WORLD.tile);
  const top = Math.floor((y - radius) / WORLD.tile);
  const bottom = Math.floor((y + radius) / WORLD.tile);
  for (let ty = top; ty <= bottom; ty += 1) {
    for (let tx = left; tx <= right; tx += 1) {
      if (tx < 0 || ty < 0 || tx >= world.tilesX || ty >= world.tilesY) return false;
      if (world.tiles[ty * world.tilesX + tx] !== GRASS_TILE) return false;
    }
  }
  for (const node of game.nodes) {
    if (node.kind === 'tree' || node.kind === 'rock') {
      const dx = node.x - x;
      const dy = node.y - y;
      if (dx * dx + dy * dy < (radius + 20) * (radius + 20)) return false;
    }
  }
  for (const fire of game.campfires) {
    const dx = fire.x - x;
    const dy = fire.y - y;
    if (dx * dx + dy * dy < (radius + 16) * (radius + 16)) return false;
  }
  return true;
}

export function nearestCampfire(game, x, y, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const fire of game.campfires) {
    const dist = Math.hypot(fire.x - x, fire.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = fire;
    }
  }
  return best;
}

export const EVENT_EAT = 16;

function eatFood(game) {
  const player = game.player;
  const inv = game.inv;
  if (inv.cooked > 0) {
    inv.cooked -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + COOKED_FOOD);
    player.hp = Math.min(PLAYER.maxHp, player.hp + COOKED_HEAL);
    game.stats.eaten += 1;
    return EVENT_EAT;
  }
  if (inv.berry > 0) {
    inv.berry -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + BERRY_FOOD);
    game.stats.eaten += 1;
    return EVENT_EAT;
  }
  game.message = 'Nothing to eat — pick berries from a bush.';
  game.messageT = 2.2;
  return 0;
}

/**
 * One fixed step: move (sliding along obstacles, one axis at a time), drain hunger, regain
 * health when well fed — faster by a campfire — or lose it while starving. Eating is an
 * edge-triggered control. Returns the events that happened, as bit flags.
 */
export function stepPlayer(game, controls, dt) {
  const player = game.player;
  let events = 0;
  if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
  if (player.attackCd > 0) player.attackCd = Math.max(0, player.attackCd - dt);
  if (player.interactCd > 0) player.interactCd = Math.max(0, player.interactCd - dt);

  let mx = controls.mx || 0;
  let my = controls.my || 0;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  player.moving = len > 0.1;
  if (mx !== 0) player.facing = mx > 0 ? 1 : -1;
  if (player.moving) player.walkPhase += dt * 9;
  const step = PLAYER.speed * dt;
  const nextX = player.x + mx * step;
  if (canStand(game, nextX, player.y, PLAYER.radius)) player.x = nextX;
  const nextY = player.y + my * step;
  if (canStand(game, player.x, nextY, PLAYER.radius)) player.y = nextY;
  player.x = Math.min(WORLD.tilesX * WORLD.tile - 20, Math.max(20, player.x));
  player.y = Math.min(WORLD.tilesY * WORLD.tile - 20, Math.max(20, player.y));

  player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrain * dt);
  if (player.hunger <= 0) {
    player.hp -= PLAYER.starveDrain * dt;
  } else if (player.hunger > 60) {
    const nearFire = nearestCampfire(game, player.x, player.y, CAMPFIRE.warmRadius) !== null;
    player.hp = Math.min(
      PLAYER.maxHp,
      player.hp + (nearFire ? PLAYER.regenNearFire : PLAYER.regenFed) * dt,
    );
  }

  if (controls.eat) events |= eatFood(game);
  return events;
}
