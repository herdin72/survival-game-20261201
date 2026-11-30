// Drawing only: the vale, its creatures and campfires, the day/night light, the HUD and
// every screen, in pixels. The 1280x720 logical view is scaled to fit the window and
// centred, the margin filled with the backdrop colour. All art is drawn in canvas; nothing
// is loaded from anywhere.
import {
  CAMPFIRE,
  CYCLE_SECONDS,
  DAY_SECONDS,
  DAYS_TO_WIN,
  FONT,
  PALETTE,
  RECIPES,
  VIEW,
  WORLD,
} from './config.js';
import { daylight as daylightOf, dayOf as dayOfWorld, isNight as isNightOf, scoreOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const HUD = {
  status: { x: 14, y: 12, w: 300, h: 68 },
  score: { x: 966, y: 12, w: 300, h: 68 },
  inventory: { x: 14, y: 640, w: 430, h: 66 },
  craft: { x: 642, y: 640, w: 150, h: 66, gap: 8 },
};
const PANEL = { width: 660, top: 150, line: 32, bottom: 64 };

/** The camera follows the player and never leaves the vale. */
export function cameraFor(game) {
  const width = WORLD.tilesX * WORLD.tile;
  const height = WORLD.tilesY * WORLD.tile;
  const shake = game.shake;
  const t = game.world.time;
  const sx = shake > 0 ? Math.sin(t * 91) * shake * 7 : 0;
  const sy = shake > 0 ? Math.cos(t * 83) * shake * 7 : 0;
  return {
    x: Math.min(width - VIEW.width, Math.max(0, game.player.x - VIEW.width / 2)) + sx,
    y: Math.min(height - VIEW.height, Math.max(0, game.player.y - VIEW.height / 2)) + sy,
  };
}

/** The clickable rectangle of craft button `index` (0..3), in logical screen pixels. */
export function craftButtonRect(index) {
  return {
    x: HUD.craft.x + index * (HUD.craft.w + HUD.craft.gap),
    y: HUD.craft.y,
    w: HUD.craft.w,
    h: HUD.craft.h,
  };
}

/** A stable pseudo-random value in [0, 1) from an integer, for stars and tile speckle. */
function hash(index) {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW.width;
  lightCanvas.height = VIEW.height;
  const light = lightCanvas.getContext('2d');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function bar(x, y, w, h, fraction, fill, label) {
    context.fillStyle = 'rgba(0, 0, 0, 0.55)';
    context.fillRect(x, y, w, h);
    context.fillStyle = fill;
    context.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * Math.min(1, Math.max(0, fraction))), h - 4);
    context.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    text(label, x + 8, y + h / 2 + 5, 13, '#ffffff', 'left');
  }

  function drawTiles(game, cam) {
    const world = game.world;
    const t = world.time;
    const x0 = Math.max(0, Math.floor(cam.x / WORLD.tile));
    const x1 = Math.min(world.tilesX - 1, Math.floor((cam.x + VIEW.width) / WORLD.tile));
    const y0 = Math.max(0, Math.floor(cam.y / WORLD.tile));
    const y1 = Math.min(world.tilesY - 1, Math.floor((cam.y + VIEW.height) / WORLD.tile));
    for (let ty = y0; ty <= y1; ty += 1) {
      for (let tx = x0; tx <= x1; tx += 1) {
        const index = ty * world.tilesX + tx;
        const px = tx * WORLD.tile;
        const py = ty * WORLD.tile;
        if (world.tiles[index] === 1) {
          context.fillStyle = PALETTE.pond;
          context.fillRect(px, py, WORLD.tile, WORLD.tile);
          context.fillStyle = PALETTE.pondDeep;
          const wave = Math.sin(t * 1.4 + tx * 1.7 + ty * 2.3) * 3;
          context.fillRect(px + 8, py + 14 + wave, 30, 3);
          context.fillRect(px + 12, py + 30 - wave, 22, 3);
          continue;
        }
        const shade = world.shade[index];
        context.fillStyle = shade === 0 ? PALETTE.grassA : shade === 1 ? PALETTE.grassB : PALETTE.grassC;
        context.fillRect(px, py, WORLD.tile, WORLD.tile);
        // A little speckle so the grass is not a flat sheet.
        context.fillStyle = 'rgba(0, 0, 0, 0.08)';
        const sx = px + 8 + hash(index) * 28;
        const sy = py + 8 + hash(index + 500) * 28;
        context.fillRect(sx, sy, 3, 3);
        context.fillRect(sx + 12, sy + 10, 2, 2);
      }
    }
  }

  function drawTree(node, t) {
    const sway = Math.sin(t * 1.1 + node.sway) * 2;
    context.fillStyle = PALETTE.treeTrunk;
    context.fillRect(node.x - 4, node.y - 6, 8, 22);
    context.fillStyle = PALETTE.treeLeaf;
    context.beginPath();
    context.arc(node.x + sway, node.y - 18, 20, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.treeLeafLight;
    context.beginPath();
    context.arc(node.x - 7 + sway, node.y - 26, 13, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(node.x + 8 + sway, node.y - 24, 11, 0, Math.PI * 2);
    context.fill();
    if (node.hp < node.maxHp) {
      text(`${node.hp}/${node.maxHp}`, node.x, node.y + 30, 12, '#ffffff', 'center');
    }
  }

  function drawRock(node) {
    context.fillStyle = PALETTE.rockDark;
    context.beginPath();
    context.moveTo(node.x - 18, node.y + 10);
    context.lineTo(node.x - 12, node.y - 12);
    context.lineTo(node.x + 6, node.y - 16);
    context.lineTo(node.x + 18, node.y + 2);
    context.lineTo(node.x + 12, node.y + 12);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.rock;
    context.beginPath();
    context.moveTo(node.x - 12, node.y - 10);
    context.lineTo(node.x + 4, node.y - 14);
    context.lineTo(node.x + 14, node.y + 0);
    context.lineTo(node.x + 2, node.y + 8);
    context.lineTo(node.x - 10, node.y + 6);
    context.closePath();
    context.fill();
    if (node.hp < node.maxHp) {
      text(`${node.hp}/${node.maxHp}`, node.x, node.y + 26, 12, '#ffffff', 'center');
    }
  }

  function drawBush(node) {
    context.fillStyle = PALETTE.bushLeaf;
    context.beginPath();
    context.arc(node.x - 9, node.y, 11, 0, Math.PI * 2);
    context.arc(node.x + 9, node.y - 2, 11, 0, Math.PI * 2);
    context.arc(node.x, node.y - 9, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.berry;
    const berries = node.hp;
    for (let index = 0; index < berries; index += 1) {
      const bx = node.x - 10 + index * 10;
      const by = node.y - 4 + (index % 2) * 7;
      context.beginPath();
      context.arc(bx, by, 3.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawFiber(node, t) {
    context.strokeStyle = PALETTE.fiber;
    context.lineWidth = 2;
    for (let index = 0; index < 7; index += 1) {
      const angle = -Math.PI / 2 + (index - 3) * 0.28 + Math.sin(t * 1.6 + node.sway) * 0.06;
      context.beginPath();
      context.moveTo(node.x, node.y + 8);
      context.lineTo(node.x + Math.cos(angle) * 18, node.y + 8 + Math.sin(angle) * 18);
      context.stroke();
    }
  }

  function drawCampfire(fire, t) {
    const flicker = 1 + Math.sin(t * 11 + fire.x) * 0.12 + Math.sin(t * 23 + fire.y) * 0.08;
    const glow = context.createRadialGradient(fire.x, fire.y, 6, fire.x, fire.y, 95 * flicker);
    glow.addColorStop(0, 'rgba(255, 160, 50, 0.35)');
    glow.addColorStop(1, 'rgba(255, 160, 50, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(fire.x, fire.y, 95 * flicker, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.rockDark;
    for (let index = 0; index < 7; index += 1) {
      const angle = (index / 7) * Math.PI * 2;
      context.beginPath();
      context.arc(fire.x + Math.cos(angle) * 16, fire.y + Math.sin(angle) * 12, 4, 0, Math.PI * 2);
      context.fill();
    }
    context.strokeStyle = PALETTE.treeTrunk;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(fire.x - 10, fire.y + 4);
    context.lineTo(fire.x + 10, fire.y - 4);
    context.moveTo(fire.x + 10, fire.y + 4);
    context.lineTo(fire.x - 10, fire.y - 4);
    context.stroke();
    context.fillStyle = PALETTE.fireEdge;
    context.beginPath();
    context.moveTo(fire.x, fire.y - 26 * flicker);
    context.quadraticCurveTo(fire.x + 11, fire.y - 6, fire.x, fire.y + 4);
    context.quadraticCurveTo(fire.x - 11, fire.y - 6, fire.x, fire.y - 26 * flicker);
    context.fill();
    context.fillStyle = PALETTE.fireMid;
    context.beginPath();
    context.moveTo(fire.x, fire.y - 18 * flicker);
    context.quadraticCurveTo(fire.x + 7, fire.y - 4, fire.x, fire.y + 4);
    context.quadraticCurveTo(fire.x - 7, fire.y - 4, fire.x, fire.y - 18 * flicker);
    context.fill();
    context.fillStyle = PALETTE.fireCore;
    context.beginPath();
    context.arc(fire.x, fire.y - 2, 5 * flicker, 0, Math.PI * 2);
    context.fill();
  }

  function drawPlayer(game) {
    const player = game.player;
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) return;
    const bob = player.moving ? Math.sin(player.walkPhase) * 2 : Math.sin(game.world.time * 2) * 1;
    const x = player.x;
    const y = player.y + bob;
    // Shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.3)';
    context.beginPath();
    context.ellipse(x, player.y + 14, 14, 5, 0, 0, Math.PI * 2);
    context.fill();
    // Cloak.
    context.fillStyle = PALETTE.playerCloak;
    context.beginPath();
    context.moveTo(x, y - 22);
    context.quadraticCurveTo(x + 15, y - 8, x + 13, y + 12);
    context.lineTo(x - 13, y + 12);
    context.quadraticCurveTo(x - 15, y - 8, x, y - 22);
    context.fill();
    // Hood and face.
    context.fillStyle = PALETTE.playerHood;
    context.beginPath();
    context.arc(x, y - 20, 10, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.playerSkin;
    context.beginPath();
    context.arc(x + player.facing * 3, y - 19, 6, 0, Math.PI * 2);
    context.fill();
    // A spear in hand, when one is carried.
    if (game.inv.spear > 0) {
      context.strokeStyle = '#8a6f4d';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x + player.facing * 10, y + 10);
      context.lineTo(x + player.facing * 16, y - 30);
      context.stroke();
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(x + player.facing * 16, y - 34);
      context.lineTo(x + player.facing * 12, y - 26);
      context.lineTo(x + player.facing * 20, y - 26);
      context.closePath();
      context.fill();
    }
    // A torch flame, when one is carried.
    if (game.inv.torch > 0) {
      const flicker = 1 + Math.sin(game.world.time * 13) * 0.15;
      context.strokeStyle = '#6b4a2f';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x - player.facing * 10, y + 10);
      context.lineTo(x - player.facing * 14, y - 12);
      context.stroke();
      context.fillStyle = PALETTE.fireMid;
      context.beginPath();
      context.arc(x - player.facing * 14, y - 16, 5 * flicker, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawWolf(wolf, night) {
    const x = wolf.x;
    const y = wolf.y;
    context.fillStyle = 'rgba(0, 0, 0, 0.3)';
    context.beginPath();
    context.ellipse(x, y + 10, 15, 5, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wolf;
    context.beginPath();
    context.ellipse(x, y, 20, 11, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.arc(x + 18, y - 6, 9, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(x + 12, y - 13);
    context.lineTo(x + 15, y - 20);
    context.lineTo(x + 18, y - 13);
    context.moveTo(x + 19, y - 14);
    context.lineTo(x + 22, y - 21);
    context.lineTo(x + 25, y - 13);
    context.fill();
    // Tail.
    context.strokeStyle = PALETTE.wolfDark;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(x - 18, y - 2);
    context.quadraticCurveTo(x - 28, y - 8, x - 26, y - 16);
    context.stroke();
    if (!night) {
      context.fillStyle = '#1a1a1a';
      context.beginPath();
      context.arc(x + 21, y - 8, 1.8, 0, Math.PI * 2);
      context.fill();
    }
    if (wolf.hp < 40) {
      context.fillStyle = '#e84a3d';
      context.fillRect(x - 14, y - 26, 28 * (wolf.hp / 40), 3);
    }
  }

  function drawDeer(deer) {
    const x = deer.x;
    const y = deer.y;
    context.fillStyle = 'rgba(0, 0, 0, 0.25)';
    context.beginPath();
    context.ellipse(x, y + 11, 13, 4, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.deer;
    context.beginPath();
    context.ellipse(x, y, 17, 10, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(x + deer.facing * 15, y - 7, 7, 0, Math.PI * 2);
    context.fill();
    // Antlers.
    context.strokeStyle = PALETTE.deerLight;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x + deer.facing * 15, y - 13);
    context.lineTo(x + deer.facing * 13, y - 22);
    context.moveTo(x + deer.facing * 13, y - 18);
    context.lineTo(x + deer.facing * 9, y - 21);
    context.moveTo(x + deer.facing * 13, y - 18);
    context.lineTo(x + deer.facing * 17, y - 21);
    context.stroke();
    // Legs.
    context.strokeStyle = PALETTE.deer;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x - 10, y + 6);
    context.lineTo(x - 10, y + 12);
    context.moveTo(x + 10, y + 6);
    context.lineTo(x + 10, y + 12);
    context.stroke();
  }

  function drawEntities(game, cam) {
    const t = game.world.time;
    const drawables = [];
    for (const node of game.nodes) drawables.push({ y: node.y, draw: () => {
      if (node.kind === 'tree') drawTree(node, t);
      else if (node.kind === 'rock') drawRock(node);
      else if (node.kind === 'bush') drawBush(node);
      else drawFiber(node, t);
    } });
    for (const fire of game.campfires) drawables.push({ y: fire.y, draw: () => drawCampfire(fire, t) });
    for (const deer of game.deer) drawables.push({ y: deer.y, draw: () => drawDeer(deer) });
    for (const wolf of game.wolves) drawables.push({ y: wolf.y, draw: () => drawWolf(wolf, isNightOf(game.world)) });
    drawables.push({ y: game.player.y, draw: () => drawPlayer(game) });
    drawables.sort((a, b) => a.y - b.y);
    for (const item of drawables) item.draw();

    // Particles and floating text, in world space.
    for (const part of game.particles) {
      const age = 1 - part.life / part.maxLife;
      context.globalAlpha = Math.max(0, 1 - age);
      context.fillStyle = part.color;
      context.fillRect(part.x - part.size / 2, part.y - part.size / 2, part.size, part.size);
    }
    context.globalAlpha = 1;
    context.textBaseline = 'alphabetic';
    for (const floater of game.floaters) {
      context.globalAlpha = Math.min(1, floater.life);
      text(floater.text, floater.x, floater.y, 16, floater.color, 'center');
    }
    context.globalAlpha = 1;
  }

  function drawClouds(game) {
    if (isNightOf(game.world)) return;
    const t = game.world.time;
    context.fillStyle = 'rgba(255, 255, 255, 0.16)';
    for (let index = 0; index < 6; index += 1) {
      const baseX = hash(index + 40) * (WORLD.tilesX * WORLD.tile);
      const baseY = 60 + hash(index + 90) * 500;
      const x = ((baseX + t * 9 + index * 260) % (WORLD.tilesX * WORLD.tile + 400)) - 200;
      context.beginPath();
      context.ellipse(x, baseY, 90, 22, 0, 0, Math.PI * 2);
      context.ellipse(x + 50, baseY + 8, 60, 16, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawLighting(game, cam) {
    const world = game.world;
    const lightLevel = daylightOf(world);
    const darkness = (1 - lightLevel) * 0.86;
    light.setTransform(1, 0, 0, 1, 0, 0);
    light.globalCompositeOperation = 'source-over';
    light.clearRect(0, 0, VIEW.width, VIEW.height);
    if (darkness <= 0.01) return;
    light.fillStyle = PALETTE.night;
    light.globalAlpha = darkness;
    light.fillRect(0, 0, VIEW.width, VIEW.height);
    light.globalAlpha = 1;
    light.globalCompositeOperation = 'destination-out';
    const player = game.player;
    const torchRadius = game.inv.torch > 0 ? 150 : 72;
    const px = player.x - cam.x;
    const py = player.y - cam.y;
    let gradient = light.createRadialGradient(px, py, 8, px, py, torchRadius);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 1)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    light.fillStyle = gradient;
    light.beginPath();
    light.arc(px, py, torchRadius, 0, Math.PI * 2);
    light.fill();
    for (const fire of game.campfires) {
      const fx = fire.x - cam.x;
      const fy = fire.y - cam.y;
      const radius = CAMPFIRE.lightRadius;
      gradient = light.createRadialGradient(fx, fy, 10, fx, fy, radius);
      gradient.addColorStop(0, 'rgba(0, 0, 0, 1)');
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      light.fillStyle = gradient;
      light.beginPath();
      light.arc(fx, fy, radius, 0, Math.PI * 2);
      light.fill();
    }
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.drawImage(lightCanvas, 0, 0);
  }

  function drawNightSky(game, cam) {
    const world = game.world;
    if (!isNightOf(world)) return;
    const t = world.time;
    context.textBaseline = 'alphabetic';
    for (let index = 0; index < 90; index += 1) {
      const sx = hash(index) * VIEW.width;
      const sy = hash(index + 200) * 320;
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.6 + index));
      context.globalAlpha = twinkle;
      context.fillStyle = PALETTE.star;
      context.fillRect(sx, sy, 2, 2);
    }
    context.globalAlpha = 1;
    // Fireflies drift over the grass.
    for (let index = 0; index < 24; index += 1) {
      const bx = hash(index + 300) * (WORLD.tilesX * WORLD.tile);
      const by = hash(index + 400) * (WORLD.tilesY * WORLD.tile);
      const fx = bx + Math.sin(t * 0.7 + index * 2.1) * 40 - cam.x;
      const fy = by + Math.cos(t * 0.5 + index * 1.3) * 30 - cam.y;
      if (fx < -10 || fx > VIEW.width + 10 || fy < -10 || fy > VIEW.height + 10) continue;
      const glow = 0.4 + 0.6 * Math.abs(Math.sin(t * 3 + index));
      context.globalAlpha = glow * 0.5;
      context.fillStyle = '#d8f26a';
      context.beginPath();
      context.arc(fx, fy, 6, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = glow;
      context.beginPath();
      context.arc(fx, fy, 2, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    // Wolf eyes glow in the dark.
    for (const wolf of game.wolves) {
      const ex = wolf.x - cam.x + 20;
      const ey = wolf.y - cam.y - 8;
      context.fillStyle = 'rgba(255, 210, 61, 0.3)';
      context.beginPath();
      context.arc(ex, ey, 7, 0, Math.PI * 2);
      context.arc(ex, ey + 4, 7, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffd23d';
      context.beginPath();
      context.arc(ex, ey, 3, 0, Math.PI * 2);
      context.arc(ex, ey + 4, 3, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawItemIcon(kind, x, y) {
    if (kind === 'wood') {
      context.fillStyle = '#6b4a2f';
      context.fillRect(x - 7, y - 5, 14, 10);
      context.fillStyle = '#8a6f4d';
      context.fillRect(x - 7, y - 5, 14, 3);
    } else if (kind === 'stone') {
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.arc(x, y, 7, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'berry') {
      context.fillStyle = PALETTE.berry;
      context.beginPath();
      context.arc(x - 3, y + 1, 4.5, 0, Math.PI * 2);
      context.arc(x + 4, y - 2, 4.5, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'fiber') {
      context.strokeStyle = PALETTE.fiber;
      context.lineWidth = 2;
      for (let index = -1; index <= 1; index += 1) {
        context.beginPath();
        context.moveTo(x + index * 4, y + 6);
        context.lineTo(x + index * 6, y - 7);
        context.stroke();
      }
    } else if (kind === 'torch') {
      context.strokeStyle = '#6b4a2f';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x, y + 7);
      context.lineTo(x, y - 4);
      context.stroke();
      context.fillStyle = PALETTE.fireMid;
      context.beginPath();
      context.arc(x, y - 7, 4.5, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'cooked') {
      context.fillStyle = '#a8324a';
      context.beginPath();
      context.arc(x, y, 6.5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffd23d';
      context.beginPath();
      context.arc(x - 2, y - 2, 2, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'spear') {
      context.strokeStyle = '#8a6f4d';
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(x - 6, y + 7);
      context.lineTo(x + 6, y - 7);
      context.stroke();
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(x + 8, y - 9);
      context.lineTo(x + 3, y - 5);
      context.lineTo(x + 5, y - 10);
      context.closePath();
      context.fill();
    }
  }

  function drawHud(game) {
    const player = game.player;
    const inv = game.inv;
    context.textBaseline = 'top';
    // Status panel: health and hunger.
    const status = HUD.status;
    context.fillStyle = PALETTE.hudPanel;
    context.fillRect(status.x, status.y, status.w, status.h);
    context.strokeStyle = PALETTE.hudBorder;
    context.strokeRect(status.x + 0.5, status.y + 0.5, status.w - 1, status.h - 1);
    text('RIN THE FORAGER', status.x + 12, status.y + 8, 14, PALETTE.text, 'left');
    bar(status.x + 12, status.y + 28, 180, 14, player.hp / 100, PALETTE.hp, 'HP');
    bar(status.x + 12, status.y + 47, 180, 14, player.hunger / 100, PALETTE.hunger, 'FOOD');
    text(`${Math.ceil(player.hp)}`, status.x + 198, status.y + 28, 14, PALETTE.text, 'left');
    text(`${Math.ceil(player.hunger)}`, status.x + 198, status.y + 47, 14, PALETTE.text, 'left');

    // Day clock, top centre.
    const day = dayOfWorld(game.world);
    const phase = (game.world.time % CYCLE_SECONDS) / CYCLE_SECONDS;
    const night = isNightOf(game.world);
    const cx = VIEW.width / 2;
    text(`DAY ${Math.min(day, DAYS_TO_WIN)} / ${DAYS_TO_WIN}`, cx, 14, 20, PALETTE.text, 'center');
    const arcY = 52;
    context.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(cx, arcY, 22, Math.PI, 0);
    context.stroke();
    const angle = Math.PI + phase * Math.PI;
    const sx = cx + Math.cos(angle) * 22;
    const sy = arcY + Math.sin(angle) * 22;
    context.fillStyle = night ? '#e8ecff' : PALETTE.gold;
    context.beginPath();
    context.arc(sx, sy, 8, 0, Math.PI * 2);
    context.fill();
    text(night ? 'Night — wolves hunt' : 'Day — gather and build', cx, 82, 14, night ? '#c9d4ff' : PALETTE.muted, 'center');

    // Score panel, top right.
    const score = HUD.score;
    context.fillStyle = PALETTE.hudPanel;
    context.fillRect(score.x, score.y, score.w, score.h);
    context.strokeStyle = PALETTE.hudBorder;
    context.strokeRect(score.x + 0.5, score.y + 0.5, score.w - 1, score.h - 1);
    text(`SCORE ${scoreOf(game)}`, score.x + 12, score.y + 8, 14, PALETTE.text, 'left');
    text(`Gathered ${game.stats.gathered}  ·  Wolves ${game.stats.kills}`, score.x + 12, score.y + 30, 14, PALETTE.muted, 'left');
    text(`Campfires ${game.campfires.length}`, score.x + 12, score.y + 50, 14, PALETTE.muted, 'left');

    // Inventory, bottom left.
    const bag = HUD.inventory;
    context.fillStyle = PALETTE.hudPanel;
    context.fillRect(bag.x, bag.y, bag.w, bag.h);
    context.strokeStyle = PALETTE.hudBorder;
    context.strokeRect(bag.x + 0.5, bag.y + 0.5, bag.w - 1, bag.h - 1);
    text('PACK', bag.x + 10, bag.y + 8, 13, PALETTE.muted, 'left');
    const items = ['wood', 'stone', 'berry', 'fiber', 'torch', 'cooked', 'spear'];
    const labels = { wood: 'Wood', stone: 'Stone', berry: 'Berry', fiber: 'Fiber', torch: 'Torch', cooked: 'Cooked', spear: 'Spear' };
    let ix = bag.x + 58;
    for (const kind of items) {
      drawItemIcon(kind, ix, bag.y + 26);
      text(String(inv[kind]), ix + 12, bag.y + 18, 16, inv[kind] > 0 ? PALETTE.text : PALETTE.muted, 'left');
      text(labels[kind], ix - 8, bag.y + 42, 11, PALETTE.muted, 'left');
      ix += 56;
    }
    text('Q eat', bag.x + bag.w - 46, bag.y + 8, 12, PALETTE.muted, 'left');

    // Craft menu, bottom right.
    for (let index = 0; index < RECIPES.length; index += 1) {
      const recipe = RECIPES[index];
      const rect = craftButtonRect(index);
      const affordable = Object.entries(recipe.cost).every(([item, amount]) => inv[item] >= amount);
      const usable = recipe.id === 'cooked'
        ? affordable && game.campfires.length > 0
        : recipe.id === 'spear'
          ? affordable && inv.spear === 0
          : affordable;
      context.fillStyle = usable ? 'rgba(63, 125, 74, 0.85)' : PALETTE.hudPanel;
      context.fillRect(rect.x, rect.y, rect.w, rect.h);
      context.strokeStyle = game.placeMode && recipe.id === 'campfire' ? PALETTE.gold : PALETTE.hudBorder;
      context.lineWidth = game.placeMode && recipe.id === 'campfire' ? 2 : 1;
      context.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
      text(`[${recipe.key}] ${recipe.name}`, rect.x + 10, rect.y + 8, 14, usable ? '#ffffff' : PALETTE.muted, 'left');
      const cost = Object.entries(recipe.cost).map(([item, amount]) => `${amount} ${item}`).join(' + ');
      text(cost, rect.x + 10, rect.y + 28, 12, usable ? '#e8f0d8' : PALETTE.muted, 'left');
      text(recipe.hint, rect.x + 10, rect.y + 46, 11, PALETTE.muted, 'left');
    }

    // Toast message and the controls hint.
    if (game.messageT > 0) {
      context.globalAlpha = Math.min(1, game.messageT);
      text(game.message, VIEW.width / 2, 108, 16, '#ffffff', 'center');
      context.globalAlpha = 1;
    }
    if (game.placeMode) {
      text('Click a clear spot near you to raise the campfire — right-click to cancel', VIEW.width / 2, 132, 15, PALETTE.gold, 'center');
    }
    text('WASD move · Click / E gather · Space attack · Q eat · 1–4 craft · P pause', VIEW.width / 2, 622, 13, 'rgba(242, 240, 228, 0.75)', 'center');
  }

  function drawPanel(title, lines, prompt, titleColor) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (VIEW.width - PANEL.width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(10, 16, 10, 0.82)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.hudBorder;
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, PANEL.width - 2, height - 2);
    context.textBaseline = 'alphabetic';
    text(title, VIEW.width / 2, y + 72, 46, titleColor || PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], VIEW.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 34, 22, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'Gather wood, stone, berries and fiber by day.',
    'Craft a torch, a spear — and a campfire before dark.',
    'Wolves hunt at night. Firelight keeps them back.',
    'Eat to stay strong. Survive 5 days to win.',
    'WASD / arrows move · Click or E gather · Space attack · Q eat',
    '1–4 craft · P pause · R restart',
    '',
  ];
  const PAUSED_LINES = ['The wolves will wait for you.'];
  const OVER_LINES = ['', '', ''];
  const WIN_LINES = ['', '', '', ''];

  /** Paint one frame: the vale, then the HUD or a panel for the screen the game is on. */
  function draw(game, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const cam = cameraFor(game);
    // On the title screen the panel covers the centre, so shift the view and let Rin
    // stand in the open grass to the right of it.
    if (screen === SCREEN_TITLE) cam.x = Math.max(0, cam.x - 420);
    context.save();
    context.translate(-cam.x, -cam.y);
    drawTiles(game, cam);
    drawClouds(game);
    drawEntities(game, cam);
    context.restore();
    drawLighting(game, cam);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawNightSky(game, cam);
    if (screen === SCREEN_TITLE) {
      drawHud(game);
      TITLE_LINES[6] = best > 0 ? `Best run: ${best} days survived.` : 'Your first run in Ashwood Vale.';
      drawPanel('ASHWOOD VALE', TITLE_LINES, 'Press Space or click to start', PALETTE.gold);
      return;
    }
    drawHud(game);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = game.cause;
      OVER_LINES[1] = `You survived ${Math.min(dayOfWorld(game.world), DAYS_TO_WIN)} day(s) · gathered ${game.stats.gathered} · slew ${game.stats.kills} wolves.`;
      OVER_LINES[2] = `Score ${scoreOf(game)}`;
      drawPanel('The Vale Claims You', OVER_LINES, 'Press R to try again');
    } else if (screen === SCREEN_WIN) {
      WIN_LINES[0] = `Five days in Ashwood Vale — gathered ${game.stats.gathered}, slew ${game.stats.kills} wolves.`;
      WIN_LINES[1] = `Campfires raised: ${game.campfires.length} · meals eaten: ${game.stats.eaten}.`;
      WIN_LINES[2] = `Score ${scoreOf(game)}`;
      WIN_LINES[3] = 'Rin walks home at dawn, pack full and fire still burning.';
      drawPanel('YOU SURVIVED!', WIN_LINES, 'Press R to play again', PALETTE.gold);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
