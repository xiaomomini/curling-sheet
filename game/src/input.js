// input.js — mouse + keyboard handling mapped to the 1280x720 logical canvas
export function createInput(canvas) {
  const state = {
    mouse: { x: 640, y: 360, down: false, pressed: false, released: false, dragStartY: 0, dragStartX: 0 },
    keys: { left: false, right: false, space: false },
    press: { left: false, right: false, enter: false, pause: false, mute: false, space: false },
    _leftHeld: false,
    _rightHeld: false,
  };

  function toLogical(ev) {
    const r = canvas.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * 1280;
    const y = ((ev.clientY - r.top) / r.height) * 720;
    return { x: Math.max(0, Math.min(1280, x)), y: Math.max(0, Math.min(720, y)) };
  }

  window.addEventListener("pointermove", (ev) => {
    const p = toLogical(ev);
    state.mouse.x = p.x;
    state.mouse.y = p.y;
  });

  window.addEventListener("pointerdown", (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    const p = toLogical(ev);
    state.mouse.x = p.x;
    state.mouse.y = p.y;
    state.mouse.down = true;
    state.mouse.pressed = true;
    state.mouse.dragStartY = p.y;
    state.mouse.dragStartX = p.x;
  });

  window.addEventListener("pointerup", (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    const p = toLogical(ev);
    state.mouse.x = p.x;
    state.mouse.y = p.y;
    state.mouse.down = false;
    state.mouse.released = true;
  });

  window.addEventListener("blur", () => {
    state.mouse.down = false;
    state.keys.left = state.keys.right = state.keys.space = false;
  });

  window.addEventListener("keydown", (ev) => {
    const k = ev.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") {
      state.keys.left = true;
      if (!state._leftHeld) state.press.left = true;
      state._leftHeld = true;
      ev.preventDefault();
    } else if (k === "ArrowRight" || k === "d" || k === "D") {
      state.keys.right = true;
      if (!state._rightHeld) state.press.right = true;
      state._rightHeld = true;
      ev.preventDefault();
    } else if (k === " " || k === "Spacebar") {
      state.keys.space = true;
      if (!ev.repeat) state.press.space = true;
      ev.preventDefault();
    } else if (k === "Enter") {
      if (!ev.repeat) state.press.enter = true;
    } else if (k === "p" || k === "P" || k === "Escape") {
      if (!ev.repeat) state.press.pause = true;
    } else if (k === "m" || k === "M") {
      if (!ev.repeat) state.press.mute = true;
    }
  });

  window.addEventListener("keyup", (ev) => {
    const k = ev.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") {
      state.keys.left = false;
      state._leftHeld = false;
    } else if (k === "ArrowRight" || k === "d" || k === "D") {
      state.keys.right = false;
      state._rightHeld = false;
    } else if (k === " " || k === "Spacebar") {
      state.keys.space = false;
    }
  });

  // context menu on canvas off
  canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

  return state;
}

// Clear one-frame edge flags; call at the end of each simulated frame.
export function endFrame(input) {
  input.mouse.pressed = false;
  input.mouse.released = false;
  input.press.left = false;
  input.press.right = false;
  input.press.enter = false;
  input.press.pause = false;
  input.press.mute = false;
  input.press.space = false;
}
