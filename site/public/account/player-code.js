// Waits until the host has whispered the code in the game, and then shows the field for it.
import { playerContent } from '../account/account-view.js';

const POLL_MS = 2000;

export function createPlayerCodeWatch({ page, get }) {
  let timer = null;
  let round = 0;   // a new round makes an answer still on its way useless

  function isWaiting() {
    return page.shown === 'account' && page.account?.playerCode?.state === 'waiting';
  }

  function stop() {
    round++;
    clearTimeout(timer);
  }

  function watch() {
    stop();
    if (isWaiting() && !page.example) askLater();
  }

  function askLater() {
    timer = setTimeout(ask, POLL_MS);
  }

  async function ask() {
    const askedIn = round;
    const next = await readAccount();
    if (askedIn !== round || !isWaiting()) return;
    if (!next || page.isBusy || next.playerCode?.state === 'waiting') return askLater();

    Object.assign(page.account, { player: next.player, playerCode: next.playerCode, online: next.online });
    showPlayer();
  }

  async function readAccount() {
    if (document.hidden) return null;
    try { return await get('/api/account'); } catch { return null; }
  }

  // Only this section is drawn again, so nothing typed in the others is lost.
  function showPlayer() {
    const { account, element } = page;
    const box = element.querySelector('#account-player');
    if (!box) return;

    box.innerHTML = playerContent(account, { example: page.example, disabled: '' });
    box.querySelector('#player-code')?.focus({ preventScroll: true });
    if (account.playerCode?.state === 'sent') page.tell('ok', 'Code sent. Look at the Minecraft chat.');
    else page.tell('warn', 'Code not delivered.');
  }

  return { watch, stop };
}
