// The short opening screen while fonts and pictures load.
// Interaction must never depend on an animation or asset settling. The initial
// HTML is usable even if an older renderer is loaded during a preview update.

const SHORTEST_MS = 680;
const LONGEST_FOR_ASSETS_MS = 1200;
const WATCHDOG_MS = 1700;
const FADE_MS = 240;

export async function finishOpening() {
  const opening = document.querySelector('#opening');
  if (!opening) return;

  const isReload = wasReloadedByPreview();
  const wantsLessMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (wantsLessMotion || isReload) {
    opening.remove();
    return;
  }

  opening.hidden = false;
  const hide = () => {
    opening.classList.add('is-ready');
    setTimeout(() => opening.remove(), FADE_MS);
  };
  // Independent watchdog: a rejected/unsupported image API cannot strand a layer.
  const watchdog = setTimeout(hide, WATCHDOG_MS);
  try {
    await Promise.all([
      Promise.race([assetsReady(), wait(LONGEST_FOR_ASSETS_MS)]),
      wait(SHORTEST_MS),
    ]);
  } finally {
    clearTimeout(watchdog);
    hide();
  }
}

// A tool that reloads a draft by itself leaves this mark first.
function wasReloadedByPreview() {
  let isReload = false;
  try {
    isReload = sessionStorage.getItem('panel:auto-refresh') === '1';
    sessionStorage.removeItem('panel:auto-refresh');
  } catch {
    // Without storage the opening plays again.
  }
  return isReload;
}

function assetsReady() {
  const images = Array.from(document.images, async image => {
    if (typeof image.decode === 'function') await image.decode();
  });
  return Promise.allSettled([document.fonts?.ready ?? Promise.resolve(), ...images]);
}

function wait(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}
