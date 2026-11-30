// The vale's creatures: wolves that hunt at night and deer that flee. Wolves spawn at
// the map's edge once night falls, chase the player, and will not step inside a campfire's
// glow; deer wander by day and bolt when the player comes close. No drawing, no browser.
import { CYCLE_SECONDS, DAY_SECONDS, DEER, PLAYER, WOLF, WORLD } from './config.js';
import { canStand } from './player.js';

export const EVENT_HURT = 4;
export const EVENT_GROWL = 256;

function randomGrassSpot(game, minPlayerDist) {
  const world = game.world;
  const player = game.player;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const x = 40 + game.random() * (world.tilesX * WORLD.tile - 80);
    const y = 40 + game.random() * (world.tilesY * WORLD.tile - 80);
    if (Math.hypot(x - player.x, y - player.y) < minPlayerDist) continue;
    if (!canStand(game, x, y, 14)) continue;
    return { x, y };
  }
  return { x: player.x + 300, y: player.y };
}

export function createDeerHerd(game) {
  const herd = [];
  for (let count = 0; count < 3; count += 1) {
    const spot = randomGrassSpot(game, 260);
    herd.push({ x: spot.x, y: spot.y, tx: spot.x, ty: spot.y, wanderT: 1 + game.random() * 2, facing: 1 });
  }
  return herd;
}

function spawnWolf(game) {
  const world = game.world;
  const player = game.player;
  const width = world.tilesX * WORLD.tile;
  const height = world.tilesY * WORLD.tile;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const side = Math.floor(game.random() * 4);
    let x = 0;
    let y = 0;
    if (side === 0) {
      x = game.random() * width;
      y = 50;
    } else if (side === 1) {
      x = game.random() * width;
      y = height - 50;
    } else if (side === 2) {
      x = 50;
      y = game.random() * height;
    } else {
      x = width - 50;
      y = game.random() * height;
    }
    if (Math.hypot(x - player.x, y - player.y) < 460) continue;
    if (!canStand(game, x, y, WOLF.radius)) continue;
    game.wolves.push({ x, y, hp: WOLF.hp, biteCd: 0, growlCd: 0.5 + game.random() });
    return;
  }
}

export function nearestWolf(game, x, y, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const wolf of game.wolves) {
    const dist = Math.hypot(wolf.x - x, wolf.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = wolf;
    }
  }
  return best;
}

/**
 * Hurt a wolf; it is knocked back from the blow and dies at 0 hit points. Returns true
 * when the wolf died.
 */
export function damageWolf(game, wolf, amount, fromX, fromY) {
  wolf.hp -= amount;
  const dx = wolf.x - fromX;
  const dy = wolf.y - fromY;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = wolf.x + (dx / dist) * 26;
  const ny = wolf.y + (dy / dist) * 26;
  if (canStand(game, nx, ny, WOLF.radius)) {
    wolf.x = nx;
    wolf.y = ny;
  }
  if (wolf.hp <= 0) {
    game.wolves.splice(game.wolves.indexOf(wolf), 1);
    game.stats.kills += 1;
    return true;
  }
  return false;
}

function stepWolf(game, wolf, dt) {
  const player = game.player;
  if (wolf.biteCd > 0) wolf.biteCd -= dt;
  if (wolf.growlCd > 0) wolf.growlCd -= dt;
  const dx = player.x - wolf.x;
  const dy = player.y - wolf.y;
  const dist = Math.hypot(dx, dy) || 1;
  let events = 0;

  if (dist < 280 && wolf.growlCd <= 0) {
    wolf.growlCd = 3 + game.random() * 2;
    events |= EVENT_GROWL;
  }

  // A lit campfire holds the pack at bay: circle just outside its glow instead of closing in.
  let fireX = 0;
  let fireY = 0;
  let nearFire = false;
  for (const fire of game.campfires) {
    const fdx = wolf.x - fire.x;
    const fdy = wolf.y - fire.y;
    if (Math.hypot(fdx, fdy) < WOLF.fireKeepOut) {
      nearFire = true;
      fireX = fdx;
      fireY = fdy;
      break;
    }
  }

  let mx = 0;
  let my = 0;
  if (nearFire) {
    const len = Math.hypot(fireX, fireY) || 1;
    mx = fireX / len;
    my = fireY / len;
  } else if (dist > WOLF.biteRange) {
    mx = dx / dist;
    my = dy / dist;
  }
  const step = WOLF.speed * dt;
  const nextX = wolf.x + mx * step;
  if (canStand(game, nextX, wolf.y, WOLF.radius)) wolf.x = nextX;
  const nextY = wolf.y + my * step;
  if (canStand(game, wolf.x, nextY, WOLF.radius)) wolf.y = nextY;

  // Keep the pack from stacking on one spot.
  for (const other of game.wolves) {
    if (other === wolf) continue;
    const ox = wolf.x - other.x;
    const oy = wolf.y - other.y;
    const od = Math.hypot(ox, oy);
    if (od > 0 && od < 30) {
      wolf.x += (ox / od) * 12 * dt * 10;
      wolf.y += (oy / od) * 12 * dt * 10;
    }
  }

  if (dist <= WOLF.biteRange + 4 && wolf.biteCd <= 0 && player.invulnerable <= 0) {
    wolf.biteCd = WOLF.biteCooldown;
    player.hp -= WOLF.bite;
    player.invulnerable = PLAYER.invulnerable;
    game.shake = 1;
    const kx = player.x + (dx / dist) * 18;
    const ky = player.y + (dy / dist) * 18;
    if (canStand(game, kx, ky, PLAYER.radius)) {
      player.x = kx;
      player.y = ky;
    }
    events |= EVENT_HURT;
  }
  return events;
}

function stepDeer(game, deer, dt) {
  const player = game.player;
  const dx = player.x - deer.x;
  const dy = player.y - deer.y;
  const dist = Math.hypot(dx, dy) || 1;
  let speed = DEER.wanderSpeed;
  let tx = deer.tx;
  let ty = deer.ty;
  if (dist < DEER.fleeRange) {
    speed = DEER.fleeSpeed;
    tx = deer.x - dx;
    ty = deer.y - dy;
  } else {
    deer.wanderT -= dt;
    if (deer.wanderT <= 0) {
      deer.wanderT = 2 + game.random() * 3;
      const angle = game.random() * Math.PI * 2;
      deer.tx = deer.x + Math.cos(angle) * 140;
      deer.ty = deer.y + Math.sin(angle) * 140;
      tx = deer.tx;
      ty = deer.ty;
    }
  }
  const mx = tx - deer.x;
  const my = ty - deer.y;
  const len = Math.hypot(mx, my);
  if (len > 6) {
    deer.facing = mx > 0 ? 1 : -1;
    const step = speed * dt;
    const nextX = deer.x + (mx / len) * step;
    if (canStand(game, nextX, deer.y, DEER.radius)) deer.x = nextX;
    const nextY = deer.y + (my / len) * step;
    if (canStand(game, deer.x, nextY, DEER.radius)) deer.y = nextY;
  }
}

/**
 * One fixed step for every creature: spawn the night's pack, move the wolves and the deer.
 * Returns the events that happened, as bit flags.
 */
export function stepCreatures(game, dt) {
  let events = 0;
  const world = game.world;
  const phase = world.time % CYCLE_SECONDS;
  const night = phase >= DAY_SECONDS;
  const day = Math.floor(world.time / CYCLE_SECONDS) + 1;

  if (night) {
    if (game.wolfTimer === undefined) game.wolfTimer = 0;
    game.wolfTimer -= dt;
    const wanted = Math.min(2 + (day - 1) * WOLF.perDay, WOLF.maxPack);
    if (game.wolves.length < wanted && game.wolfTimer <= 0) {
      spawnWolf(game);
      game.wolfTimer = 14;
    }
  } else {
    game.wolves.length = 0;
    game.wolfTimer = 0;
  }

  for (let index = game.wolves.length - 1; index >= 0; index -= 1) {
    events |= stepWolf(game, game.wolves[index], dt);
  }
  for (const deer of game.deer) stepDeer(game, deer, dt);
  return events;
}
