// Keyboard and pointer input. Held keys give a steering direction; one-shot presses
// (interact, attack, eat, craft, pause, restart) are queued as bit flags and taken once by
// the loop, so a press between two frames is never lost and never counted twice. Pointer
// position is reported in the canvas's logical 1280x720 coordinates.
import { VIEW } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_INTERACT = 8;
export const ACTION_ATTACK = 16;
export const ACTION_EAT = 32;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Enter']);
const ATTACK = new Set(['Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const INTERACT = new Set(['KeyE']);
const EAT = new Set(['KeyQ']);
const CRAFT = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4']);

export function createInput(target) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let actions = 0;
  let craftKey = '';
  let pointer = { x: VIEW.width / 2, y: VIEW.height / 2, down: false, clicked: false };

  function canvasPoint(event) {
    const rect = target.getBoundingClientRect();
    const scaleX = VIEW.width / rect.width;
    const scaleY = VIEW.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (ATTACK.has(event.code)) {
      // Space attacks during play and confirms on the title and end screens.
      if (!event.repeat) actions |= ACTION_ATTACK | ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (INTERACT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_INTERACT;
    } else if (EAT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_EAT;
    } else if (CRAFT.has(event.code)) {
      if (!event.repeat) craftKey = event.code.slice(-1);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
  });
  target.addEventListener('pointermove', (event) => {
    const point = canvasPoint(event);
    pointer.x = point.x;
    pointer.y = point.y;
  });
  target.addEventListener('pointerdown', (event) => {
    const point = canvasPoint(event);
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.down = true;
    // A click interacts (or places a campfire, or presses a craft button); the loop decides.
    pointer.clicked = true;
    if (event.button === 2) actions |= ACTION_PAUSE;
  });
  target.addEventListener('pointerup', () => {
    pointer.down = false;
  });
  target.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** Steering direction, each component -1, 0 or 1. */
    direction() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The craft key ('1'..'4') pressed since the last call, or ''. */
    takeCraftKey() {
      const taken = craftKey;
      craftKey = '';
      return taken;
    },
    /** The pointer's logical position, whether it is held, and whether it clicked. */
    takePointer() {
      const taken = pointer;
      pointer = { x: taken.x, y: taken.y, down: taken.down, clicked: false };
      return taken;
    },
    pointerNow() {
      return pointer;
    },
  };
}
