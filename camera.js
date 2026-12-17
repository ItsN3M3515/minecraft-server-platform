// Standalone excerpt of the Overview camera. The example uses two pixels per world unit.
const mod = (a, b) => ((a % b) + b) % b;
function makeCamera({width, pause, speed, threshold}, paint, clock = () => performance.now()) {
  const R = 2, WORLD = width;
  let pan = 0, panV = speed, resumeAt = 0, drag;
  function moveCamera(delta) {
    pan = mod(pan + delta / R, WORLD);
    panV = 0;
    resumeAt = clock() + pause;
    paint(pan);
  }
  function frame(dt) {
    if (drag?.moving || clock() < resumeAt) return;
    panV += (speed - panV) * Math.min(1, dt * 4);
    pan = mod(pan + panV * dt, WORLD);
    paint(pan);
  }
  function bind(hero) {
    hero.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moving: false };
      hero.setPointerCapture(e.pointerId);
    });
    hero.addEventListener('pointermove', e => {
      if (drag?.id !== e.pointerId) return;
      const dx = drag.x - e.clientX;
      if (!drag.moving) {
        if (Math.abs(dx) < threshold) return;
        if (Math.abs(dx) < Math.abs(drag.y - e.clientY)) { drag = null; return; }
        drag.moving = true;
      }
      moveCamera(dx);
      drag.x = e.clientX;
    });
    const release = e => {
      if (drag?.id !== e.pointerId) return;
      if (drag.moving) resumeAt = clock() + pause;
      drag = null;
    };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) hero.addEventListener(event, release);
    hero.addEventListener('wheel', e => {
      if (e.ctrlKey) return;
      const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      if (!dx || (!e.shiftKey && Math.abs(dx) <= Math.abs(e.deltaY))) return;
      e.preventDefault();
      moveCamera(dx * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? hero.clientWidth : 1));
    }, { passive: false });
  }
  return {moveCamera, frame, bind};
}
globalThis.makeCamera = makeCamera;
