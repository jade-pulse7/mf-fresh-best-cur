// Northlight Curling — keyboard + mouse input. Converts pointer coordinates into the 1280x800 canvas space
// and forwards events to the game; Space and the arrow keys are swallowed so the page never scrolls.

export function createInput(canvas, handlers) {
  const state = {
    pointer: { x: 640, y: 400 },
    down: false,
    space: false,
  };

  function toWorld(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (1280 / Math.max(1, r.width)),
      y: (e.clientY - r.top) * (800 / Math.max(1, r.height)),
    };
  }

  canvas.addEventListener('pointermove', (e) => {
    const p = toWorld(e);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    if (handlers.onMove) handlers.onMove(p);
  });

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const p = toWorld(e);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.down = true;
    if (handlers.onDown) handlers.onDown(p);
  });

  window.addEventListener('pointerup', (e) => {
    const p = toWorld(e);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.down = false;
    if (handlers.onUp) handlers.onUp(p);
  });

  window.addEventListener('blur', () => {
    state.down = false;
    state.space = false;
    if (handlers.onBlur) handlers.onBlur();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Space') state.space = true;
    if (handlers.onKeyDown) handlers.onKeyDown(e.code, e);
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') state.space = false;
    if (handlers.onKeyUp) handlers.onKeyUp(e.code, e);
  });

  return state;
}
