// The vale itself: seeded terrain, the day/night clock, tile queries, and the one
// simulation tick that wires the other logic modules together. No drawing and no browser
// in here: stepGame() advances one fixed step and returns what happened as bit flags, so
// the caller can react (sounds, announcements) without the world knowing about screens.
import {
  CAMPFIRE,
  CYCLE_SECONDS,
  DAY_SECONDS,
  DAYS_TO_WIN,
  PALETTE,
  PLAYER,
  WORLD,
} from './config.js';
import { createNodes, harvestNode, nearestNode, regrowNodes } from './resources.js';
import { createPlayer, stepPlayer } from './player.js';
import { createDeerHerd, damageWolf, nearestWolf, stepCreatures } from './creatures.js';
import { craftRecipe, placeCampfire } from './craft.js';

export const TILE_GRASS = 0;
export const TILE_POND = 1;

export const EVENT_HARVEST = 1;
export const EVENT_CRAFT = 2;
export const EVENT_HURT = 4;
export const EVENT_WOLF_DIE = 8;
export const EVENT_EAT = 16;
export const EVENT_CHIME = 32;
export const EVENT_WIN = 64;
export const EVENT_OVER = 128;
export const EVENT_GROWL = 256;
export const EVENT_DENY = 512;
export const EVENT_PLACE = 1024;
export const EVENT_ATTACK = 2048;

export function worldWidth() {
  return WORLD.tilesX * WORLD.tile;
}

export function worldHeight() {
  return WORLD.tilesY * WORLD.tile;
}

function tileIndex(world, tx, ty) {
  return ty * world.tilesX + tx;
}

export function tileAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= world.tilesX || ty >= world.tilesY) return TILE_POND;
  return world.tiles[tileIndex(world, tx, ty)];
}

export function tileAtPx(world, x, y) {
  return tileAt(world, Math.floor(x / WORLD.tile), Math.floor(y / WORLD.tile));
}

/** Seconds into the current day/night cycle, and which day of the run it is. */
export function cyclePhase(world) {
  return world.time % CYCLE_SECONDS;
}

export function dayOf(world) {
  return Math.floor(world.time / CYCLE_SECONDS) + 1;
}

export function isNight(world) {
  return cyclePhase(world) >= DAY_SECONDS;
}

/**
 * Daylight from 1 (noon) to 0 (midnight), with a short dawn and dusk ramp so the light
 * changes smoothly instead of snapping.
 */
export function daylight(world) {
  const phase = cyclePhase(world);
  const ramp = 8;
  if (phase < DAY_SECONDS - ramp) return 1;
  if (phase < DAY_SECONDS) return 1 - (phase - (DAY_SECONDS - ramp)) / ramp;
  if (phase < DAY_SECONDS + ramp) return (phase - DAY_SECONDS) / ramp;
  if (phase < CYCLE_SECONDS - ramp) return 0;
  return 1 - (phase - (CYCLE_SECONDS - ramp)) / ramp;
}

/** A pond, an ellipse of water the player and the creatures cannot enter. */
function carvePond(world, random) {
  const cx = 8 + random() * (world.tilesX - 16);
  const cy = 8 + random() * (world.tilesY - 16);
  const rx = 4.5 + random() * 2;
  const ry = 3 + random() * 1.5;
  for (let ty = 0; ty < world.tilesY; ty += 1) {
    for (let tx = 0; tx < world.tilesX; tx += 1) {
      const dx = (tx - cx) / rx;
      const dy = (ty - cy) / ry;
      if (dx * dx + dy * dy <= 1) world.tiles[tileIndex(world, tx, ty)] = TILE_POND;
    }
  }
}

export function createWorld(random) {
  const tiles = new Uint8Array(WORLD.tilesX * WORLD.tilesY);
  const shade = new Uint8Array(WORLD.tilesX * WORLD.tilesY);
  const world = { tiles, shade, tilesX: WORLD.tilesX, tilesY: WORLD.tilesY, time: 0 };
  for (let index = 0; index < shade.length; index += 1) shade[index] = Math.floor(random() * 3);
  carvePond(world, random);
  return world;
}

/** A tile is walkable when it is grass; trees and rocks block through the node list. */
export function isWalkableTile(world, tx, ty) {
  return tileAt(world, tx, ty) === TILE_GRASS;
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
      if (!isWalkableTile(world, tx, ty)) return false;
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

export function addParticles(game, x, y, count, color, speed) {
  for (let index = 0; index < count; index += 1) {
    if (game.particles.length >= 240) return;
    const angle = game.random() * Math.PI * 2;
    const power = (0.4 + game.random() * 0.6) * speed;
    game.particles.push({
      x,
      y,
      vx: Math.cos(angle) * power,
      vy: Math.sin(angle) * power - speed * 0.4,
      life: 0.45 + game.random() * 0.35,
      maxLife: 0.8,
      color,
      size: 2 + game.random() * 3,
    });
  }
}

export function addFloater(game, x, y, text, color) {
  if (game.floaters.length >= 24) game.floaters.shift();
  game.floaters.push({ x, y, text, life: 1.1, color });
}

export function toast(game, message) {
  game.message = message;
  game.messageT = 2.6;
}

/**
 * The whole game state: terrain and clock, the player and inventory, every node, creature
 * and campfire, particles, floating text, and the run's score. One object, so the loop, the
 * screenshot scenes and the headless simulation all drive the same thing.
 */
export function createGame(random) {
  const world = createWorld(random);
  const game = {
    random,
    world,
    player: createPlayer(world, random),
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, torch: 0, cooked: 0, spear: 0 },
    nodes: [],
    wolves: [],
    deer: [],
    campfires: [],
    particles: [],
    floaters: [],
    stats: { gathered: 0, crafted: 0, kills: 0, eaten: 0 },
    shake: 0,
    over: false,
    won: false,
    cause: '',
    placeMode: false,
    message: '',
    messageT: 0,
    nightSpawned: false,
    wolfTimer: 0,
  };
  game.nodes = createNodes(game);
  game.deer = createDeerHerd(game);
  return game;
}

export function scoreOf(game) {
  const days = Math.min(dayOf(game.world), DAYS_TO_WIN) - 1 + (game.won ? 1 : 0);
  return (
    days * 100 +
    game.stats.gathered * 10 +
    game.stats.kills * 25 +
    (game.won ? 250 : 0)
  );
}

function stepParticles(game, dt) {
  for (let index = game.particles.length - 1; index >= 0; index -= 1) {
    const part = game.particles[index];
    part.life -= dt;
    if (part.life <= 0) {
      game.particles.splice(index, 1);
      continue;
    }
    part.x += part.vx * dt;
    part.y += part.vy * dt;
    part.vy += 160 * dt;
  }
  for (let index = game.floaters.length - 1; index >= 0; index -= 1) {
    const floater = game.floaters[index];
    floater.life -= dt;
    floater.y -= 26 * dt;
    if (floater.life <= 0) game.floaters.splice(index, 1);
  }
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 3);
  if (game.messageT > 0) game.messageT -= dt;
}

/**
 * One fixed step. `controls` carries the frame's intent: mx/my movement (-1..1), and the
 * edge-triggered interact, attack, eat, craft ('1'..'4') and place ({x, y} in world pixels).
 * Returns the events that happened, as bit flags.
 */
export function stepGame(game, controls, dt) {
  let events = 0;
  const world = game.world;
  const wasNight = isNight(world);
  const prevDay = dayOf(world);
  world.time += dt;
  const nowNight = isNight(world);
  const nowDay = dayOf(world);

  if (nowDay > prevDay) {
    regrowNodes(game);
    events |= EVENT_CHIME;
  } else if (nowNight && !wasNight) {
    events |= EVENT_CHIME;
    game.nightSpawned = false;
  }

  if (game.won || game.over) return events;

  events |= stepPlayer(game, controls, dt);

  // Gather: one hit on the nearest node in reach.
  if (controls.interact && game.player.interactCd <= 0) {
    const node = nearestNode(game, game.player.x, game.player.y, PLAYER.interactRange);
    if (node !== null) {
      game.player.interactCd = PLAYER.interactCooldown;
      const gained = harvestNode(game, node);
      const chip = node.kind === 'tree' ? PALETTE.treeTrunk : node.kind === 'rock' ? PALETTE.rock : node.kind === 'bush' ? PALETTE.berry : PALETTE.fiber;
      addParticles(game, node.x, node.y - 10, gained.depleted ? 10 : 6, chip, 120);
      addFloater(game, node.x, node.y - 26, `+1 ${gained.label}`, '#ffffff');
      if (gained.depleted) addFloater(game, node.x, node.y - 48, 'Depleted', PALETTE.muted);
      events |= EVENT_HARVEST;
    }
  }

  // Attack: one swing at the nearest wolf in reach.
  if (controls.attack && game.player.attackCd <= 0) {
    game.player.attackCd = PLAYER.attackCooldown;
    const wolf = nearestWolf(game, game.player.x, game.player.y, PLAYER.attackRange);
    if (wolf !== null) {
      const damage = game.inv.spear > 0 ? PLAYER.attackSpear : PLAYER.attackBare;
      const died = damageWolf(game, wolf, damage, game.player.x, game.player.y);
      addParticles(game, wolf.x, wolf.y, 8, '#d43d5e', 140);
      addFloater(game, wolf.x, wolf.y - 24, `-${damage}`, '#ffd23d');
      events |= EVENT_ATTACK;
      if (died) {
        addParticles(game, wolf.x, wolf.y, 16, PALETTE.wolf, 160);
        events |= EVENT_WOLF_DIE;
      }
    }
  }

  if (controls.craft) {
    const result = craftRecipe(game, controls.craft);
    if (result === 'ok') events |= EVENT_CRAFT;
    else if (result === 'place') events |= EVENT_CRAFT;
    else events |= EVENT_DENY;
  }
  if (controls.place) {
    if (placeCampfire(game, controls.place.x, controls.place.y)) events |= EVENT_PLACE;
    else events |= EVENT_DENY;
  }

  events |= stepCreatures(game, dt);

  if (game.player.hp <= 0) {
    game.over = true;
    game.cause = 'The wolves and the hunger of Ashwood Vale proved too much.';
    events |= EVENT_OVER;
  } else if (world.time >= DAYS_TO_WIN * CYCLE_SECONDS) {
    game.won = true;
    events |= EVENT_WIN;
  }

  stepParticles(game, dt);
  return events;
}

/** A harmless backdrop tick: the clock and the deer move, nothing can hurt the player. */
export function stepBackdrop(game, dt) {
  const world = game.world;
  world.time += dt;
  for (const deer of game.deer) {
    deer.wanderT -= dt;
    if (deer.wanderT <= 0) {
      deer.wanderT = 2 + game.random() * 3;
      const angle = game.random() * Math.PI * 2;
      deer.tx = deer.x + Math.cos(angle) * 120;
      deer.ty = deer.y + Math.sin(angle) * 120;
    }
    const dx = deer.tx - deer.x;
    const dy = deer.ty - deer.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 4) {
      deer.x += (dx / dist) * 42 * dt;
      deer.y += (dy / dist) * 42 * dt;
    }
  }
  stepParticles(game, dt);
}
