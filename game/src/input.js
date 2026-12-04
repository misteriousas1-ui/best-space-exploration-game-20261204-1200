// Starfall Survey — keyboard and mouse. The loop asks this module
// what is held down and which one-shot action was pressed since the
// last frame; clicks become view-space targets the main loop turns
// into world coordinates.

export function createInput(canvas) {
  const keys = new Set();
  const actions = [];
  let anyKey = false;
  const mouse = { x: 0, y: 0, clicked: false, inside: false };

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.code);
    anyKey = true;
    if (event.code === 'Enter') actions.push('start');
    if (event.code === 'KeyP') actions.push('pause');
    if (event.code === 'KeyR') actions.push('restart');
    if (event.code === 'KeyM') actions.push('mute');
    // Any key press cancels a click-to-navigate target.
    mouse.clicked = false;
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onBlur() {
    keys.clear();
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
    mouse.inside = true;
  }

  function onClick(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
    mouse.clicked = true;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click', onClick);

  const held = (code) => keys.has(code);

  return {
    // Held-down controls, read every frame.
    controls() {
      return {
        thrust: held('KeyW') || held('ArrowUp'),
        turn: (held('KeyD') || held('ArrowRight') ? 1 : 0)
          - (held('KeyA') || held('ArrowLeft') ? 1 : 0),
        brake: held('KeyS') || held('ArrowDown'),
        scan: held('KeyE') || held('Space'),
      };
    },
    // One-shot actions since the last call, in press order.
    takeActions() {
      return actions.splice(0, actions.length);
    },
    // True if any key was pressed since the last call.
    takeAnyKey() {
      const hit = anyKey;
      anyKey = false;
      return hit;
    },
    // A click since the last call, as view coordinates, or null.
    takeClick() {
      if (!mouse.clicked) return null;
      mouse.clicked = false;
      return { x: mouse.x, y: mouse.y };
    },
    // Forget the nav target the moment the player touches a key.
    cancelClick() {
      mouse.clicked = false;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('click', onClick);
    },
  };
}
