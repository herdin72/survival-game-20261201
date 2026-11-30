// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// view into a larger seeded world; the renderer scales it to the window, so no rule below
// depends on the screen size.
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** World size in tiles, and the pixel size of one tile. */
export const WORLD = { tilesX: 50, tilesY: 38, tile: 48 };

/** Length of one day and one night, in seconds of play. Five full days win the game. */
export const DAY_SECONDS = 90;
export const NIGHT_SECONDS = 60;
export const CYCLE_SECONDS = DAY_SECONDS + NIGHT_SECONDS;
export const DAYS_TO_WIN = 5;

export const PLAYER = {
  radius: 16,
  speed: 178,
  maxHp: 100,
  maxHunger: 100,
  /** Hunger lost per second; a full belly lasts a little over five minutes. */
  hungerDrain: 0.3,
  /** Health regained per second while well fed and warm by a campfire. */
  regenNearFire: 2.2,
  /** Health regained per second while well fed away from a fire. */
  regenFed: 0.8,
  /** Health lost per second while starving. */
  starveDrain: 2.5,
  /** Seconds of flashing invulnerability after a wolf bite. */
  invulnerable: 1.0,
  /** Damage of one attack: bare hands, or with a crafted spear. */
  attackBare: 8,
  attackSpear: 26,
  attackRange: 62,
  attackCooldown: 0.42,
  interactRange: 78,
  interactCooldown: 0.4,
};

export const BERRY_FOOD = 22;
export const COOKED_FOOD = 46;
export const COOKED_HEAL = 8;

export const NODE = {
  tree: { hp: 3, yield: 'wood', label: 'Wood', cap: 26 },
  rock: { hp: 3, yield: 'stone', label: 'Stone', cap: 16 },
  bush: { hp: 2, yield: 'berry', label: 'Berry', cap: 18 },
  fiber: { hp: 1, yield: 'fiber', label: 'Fiber', cap: 18 },
};

/** How many nodes of each kind dawn regrows, when the vale is below its cap. */
export const REGROW_PER_DAWN = 2;

export const WOLF = {
  radius: 15,
  speed: 102,
  hp: 40,
  bite: 10,
  biteRange: 32,
  biteCooldown: 1.4,
  /** Wolves will not step inside this radius of a lit campfire. */
  fireKeepOut: 205,
  /** Extra wolves per day of the run, on top of the first night's pair. */
  perDay: 1,
  maxPack: 6,
};

export const DEER = {
  radius: 13,
  wanderSpeed: 42,
  fleeSpeed: 150,
  fleeRange: 130,
};

export const CAMPFIRE = {
  cost: { wood: 2, stone: 2 },
  lightRadius: 215,
  /** Inside this radius the player may cook and regains health faster. */
  warmRadius: 225,
  cookRadius: 150,
  /** A campfire may only be raised this close to the player. */
  placeRange: 170,
};

export const RECIPES = [
  { key: '1', id: 'campfire', name: 'Campfire', cost: { wood: 2, stone: 2 }, hint: 'click a spot to place' },
  { key: '2', id: 'torch', name: 'Torch', cost: { wood: 1, fiber: 1 }, hint: 'portable light' },
  { key: '3', id: 'spear', name: 'Spear', cost: { wood: 2, stone: 1 }, hint: 'stronger attack' },
  { key: '4', id: 'cooked', name: 'Cooked Berry', cost: { berry: 1 }, hint: 'needs a campfire' },
];

/** Points: a day survived is worth most, then what was gathered and what was slain. */
export const SCORE = { perDay: 100, perGather: 10, perKill: 25, winBonus: 250 };

export const PALETTE = {
  backdrop: '#0d1420',
  grassA: '#5d8a46',
  grassB: '#547e3f',
  grassC: '#67994e',
  dirt: '#8a6f4d',
  pond: '#3f7d9e',
  pondDeep: '#2f6484',
  treeTrunk: '#6b4a2f',
  treeLeaf: '#2f6b2a',
  treeLeafLight: '#3f8540',
  rock: '#8d9299',
  rockDark: '#6e737a',
  bushLeaf: '#3a7d33',
  berry: '#d43d5e',
  fiber: '#c9b458',
  playerCloak: '#3f7d4a',
  playerHood: '#2c5a35',
  playerSkin: '#e8b98a',
  wolf: '#5a6068',
  wolfDark: '#3c4148',
  deer: '#8a6a42',
  deerLight: '#a8875e',
  fireCore: '#ffd23d',
  fireMid: '#ff7b2d',
  fireEdge: '#e84a1f',
  hudPanel: 'rgba(12, 20, 14, 0.72)',
  hudBorder: '#3a4a35',
  text: '#f2f0e4',
  muted: '#b8c4a8',
  hp: '#e84a3d',
  hunger: '#f2a541',
  gold: '#f2c94c',
  night: '#060a1e',
  star: '#e8ecff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'ashwood-vale.best';
