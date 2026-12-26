// The "are you human" check (Cloudflare Turnstile), only on the login and sign-up pages and only when it is set up.
// The simulation has its own labelled stand-in.

const REAL_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const SIMULATED_SCRIPT = '/sim/turnstile.js';

/** `siteKey` and `simulation` are functions: the site tells both only after its first answer. */
export function createHumanCheck({ page, siteKey, simulation }) {
  const isSetUp = () => Boolean(siteKey());
  let script = null;
  let widget = null;
  let answer = null;

  async function show(action) {
    const visit = page.visit;
    const box = page.element.querySelector('#human-check');
    if (page.example) {
      box.textContent = 'The "are you human" check appears here.';
      return;
    }
    if (!isSetUp()) {
      box.hidden = true;
      return;
    }

    try {
      await loadScript();
      if (visit !== page.visit || !box.isConnected) return;
      widget = window.turnstile.render(box, {
        sitekey: siteKey(),
        action,
        theme: 'dark',
        callback: given => { answer = given; },
        'expired-callback': forgetAnswer,
        'error-callback': forgetAnswer,
      });
    } catch {
      if (visit !== page.visit) return;
      page.tell('warn', 'The "are you human" check did not load. Turn off blockers and reload.');
    }
  }

  function loadScript() {
    script ??= new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = simulation() ? SIMULATED_SCRIPT : REAL_SCRIPT;
      tag.onload = resolve;
      tag.onerror = () => {
        script = null;
        tag.remove();
        reject(new Error('CHECK_DOWN'));
      };
      document.head.append(tag);
    });
    return script;
  }

  function forgetAnswer() {
    answer = null;
  }

  function remove() {
    if (widget !== null) {
      try { window.turnstile.remove(widget); } catch { /* It is gone already. */ }
    }
    widget = null;
    forgetAnswer();
  }

  // Each check works once.
  function askAgain() {
    forgetAnswer();
    try { window.turnstile.reset(widget); } catch { /* The visitor can reload the page. */ }
  }

  return { show, remove, askAgain, isMissing: () => isSetUp() && !answer, answer: () => answer || '' };
}
