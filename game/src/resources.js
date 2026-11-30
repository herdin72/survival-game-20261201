// The vale's harvestable nodes: trees, rocks, berry bushes and fiber tufts. A node has
// hit points and gives one resource per hit; when its hit points run out it is gone, and
// dawn regrows a few. No drawing and no browser in here.
import { NODE, REGROW_PER_DAWN, WORLD } from './config.js';

const KINDS = ['tree', 'rock', 'bush', 'fiber'];
const NODE_RADIUS = 20;

/** A clear grass spot away from the player, the pond and other nodes. */
function freeSpot(game, minPlayerDist) {
  const world = game.world;
  const player = game.player;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const tx = 1 + Math.floor(game.random() * (world.tilesX - 2));
    const ty = 1 + Math.floor(game.random() * (world.tilesY - 2));
    if (world.tiles[ty * world.tilesX + tx] !== 0) continue;
    const x = tx * WORLD.tile + WORLD.tile / 2 + (game.random() - 0.5) * 16;
    const y = ty * WORLD.tile + WORLD.tile / 2 + (game.random() - 0.5) * 16;
    if (Math.hypot(x - player.x, y - player.y) < minPlayerDist) continue;
    let crowded = false;
    for (const node of game.nodes) {
      if (Math.hypot(node.x - x, node.y - y) < 56) {
        crowded = true;
        break;
      }
    }
    if (crowded) continue;
    return { x, y, tx, ty };
  }
  return null;
}

function makeNode(game, kind) {
  const spot = freeSpot(game, 130);
  if (spot === null) return null;
  return {
    kind,
    tx: spot.tx,
    ty: spot.ty,
    x: spot.x,
    y: spot.y,
    hp: NODE[kind].hp,
    maxHp: NODE[kind].hp,
    sway: game.random() * Math.PI * 2,
  };
}

export function createNodes(game) {
  const nodes = [];
  game.nodes = nodes;
  for (const kind of KINDS) {
    for (let count = 0; count < NODE[kind].cap; count += 1) {
      const node = makeNode(game, kind);
      if (node !== null) nodes.push(node);
    }
  }
  return nodes;
}

export function countNodes(game, kind) {
  let count = 0;
  for (const node of game.nodes) if (node.kind === kind) count += 1;
  return count;
}

/** At dawn the vale regrows a few of each kind, up to its cap. */
export function regrowNodes(game) {
  for (const kind of KINDS) {
    if (countNodes(game, kind) >= NODE[kind].cap) continue;
    for (let count = 0; count < REGROW_PER_DAWN; count += 1) {
      const node = makeNode(game, kind);
      if (node !== null) game.nodes.push(node);
    }
  }
}

export function nearestNode(game, x, y, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const node of game.nodes) {
    const dist = Math.hypot(node.x - x, node.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = node;
    }
  }
  return best;
}

/**
 * One hit on a node: it loses a hit point and gives one of its resource. Returns what was
 * gained and whether the node is now depleted; the caller adds the particles and the text.
 */
export function harvestNode(game, node) {
  const kind = NODE[node.kind];
  node.hp -= 1;
  game.inv[kind.yield] += 1;
  game.stats.gathered += 1;
  const depleted = node.hp <= 0;
  if (depleted) game.nodes.splice(game.nodes.indexOf(node), 1);
  return { resource: kind.yield, label: kind.label, depleted };
}

export { NODE_RADIUS };
