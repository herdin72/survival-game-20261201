// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the vale's layout. ?shot=start|play|night|build (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, DAYS_TO_WIN, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_ATTACK,
  EVENT_CHIME,
  EVENT_CRAFT,
  EVENT_EAT,
  EVENT_GROWL,
  EVENT_HARVEST,
  EVENT_HURT,
  EVENT_OVER,
  EVENT_PLACE,
  EVENT_WIN,
  EVENT_WOLF_DIE,
  createGame,
  dayOf,
  scoreOf,
  stepBackdrop,
  stepGame,
} from './world.js';
import {
  ACTION_ATTACK,
  ACTION_CONFIRM,
  ACTION_EAT,
  ACTION_INTERACT,
  ACTION_PAUSE,
  ACTION_RESTART,
  createInput,
} from './input.js';
import {
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  SCREEN_WIN,
  cameraFor,
  craftButtonRect,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';
import { createSounds } from './sounds.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createGame(createRandom(seed));
const renderer = createRenderer(canvas);
const sounds = createSounds();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    const fresh = createGame(createRandom(Math.floor(Math.random() * 4294967296)));
    Object.assign(game, fresh);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survive five days in Ashwood Vale.');
  }

  function recordBest() {
    const days = Math.min(dayOf(game.world), DAYS_TO_WIN);
    if (days > best) {
      best = days;
      saveBest(best);
    }
  }

  function endGame(won) {
    recordBest();
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (won) {
      sounds.win();
      announce(`You survived! Score ${scoreOf(game)}.`);
    } else {
      sounds.lose();
      announce(`Game over. Score ${scoreOf(game)}. Best ${best} days.`);
    }
  }

  function playSounds(events) {
    if (events & EVENT_HARVEST) sounds.chop();
    if (events & EVENT_CRAFT) sounds.craft();
    if (events & EVENT_PLACE) sounds.fire();
    if (events & EVENT_HURT) sounds.hurt();
    if (events & EVENT_GROWL) sounds.growl();
    if (events & EVENT_EAT) sounds.eat();
    if (events & EVENT_CHIME) sounds.chime();
    if (events & EVENT_ATTACK) sounds.chop();
    if (events & EVENT_WOLF_DIE) sounds.pickup();
  }

  function handleActions() {
    const actions = input.takeActions();
    const craftKey = input.takeCraftKey();
    const pointer = input.takePointer();
    if (actions & (ACTION_CONFIRM | ACTION_ATTACK)) sounds.unlock();

    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
      if (actions & (ACTION_CONFIRM | ACTION_ATTACK) || pointer.clicked) startGame();
      return;
    }
    if (actions & ACTION_RESTART) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (game.placeMode) {
        game.placeMode = false;
        game.message = '';
        game.messageT = 0;
      } else if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;

    const dir = input.direction();
    const controls = {
      mx: dir.x,
      my: dir.y,
      interact: Boolean(actions & ACTION_INTERACT),
      attack: Boolean(actions & ACTION_ATTACK),
      eat: Boolean(actions & ACTION_EAT),
      craft: craftKey,
      place: null,
    };
    if (pointer.clicked) {
      const cam = cameraFor(game);
      const worldX = pointer.x + cam.x;
      const worldY = pointer.y + cam.y;
      if (game.placeMode) {
        controls.place = { x: worldX, y: worldY };
      } else {
        let onButton = false;
        for (let index = 0; index < 4; index += 1) {
          const rect = craftButtonRect(index);
          if (pointer.x >= rect.x && pointer.x <= rect.x + rect.w && pointer.y >= rect.y && pointer.y <= rect.y + rect.h) {
            controls.craft = String(index + 1);
            onButton = true;
            break;
          }
        }
        if (!onButton) controls.interact = true;
      }
    }
    if (controls.attack) sounds.swing();
    return controls;
  }

  function step(controls) {
    if (screen === SCREEN_TITLE) {
      stepBackdrop(game, STEP);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = stepGame(game, controls, STEP);
    playSounds(events);
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_HURT) {
      announce(game.player.hp <= 25 ? 'A wolf bit you. Low health — eat or find a fire.' : 'A wolf bit you.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const controls = handleActions() || { mx: 0, my: 0, interact: false, attack: false, eat: false, craft: '', place: null };
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? controls : { mx: controls.mx, my: controls.my, interact: false, attack: false, eat: false, craft: '', place: null });
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(game, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ashwood Vale. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
