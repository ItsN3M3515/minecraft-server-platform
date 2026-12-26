// Cards of the page lean towards the mouse.
import { view } from '../view.js';

const TILTING_CARDS = '.metric-card, .server-row.selected, .book, .sign-board, .world-panel';
const LARGE_CARDS = '.world-panel, .book';

export function tiltCard(event) {
  const card = event.target.closest?.(TILTING_CARDS);
  for (const other of document.querySelectorAll('.tilting')) {
    if (other !== card) straighten(other);
  }
  if (!card || view.still) return;

  const box = card.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width - .5;
  const y = (event.clientY - box.top) / box.height - .5;
  const degrees = card.matches(LARGE_CARDS) ? 2.4 : 6;
  card.classList.add('tilting');
  card.style.transform = `perspective(900px) rotateX(${(-y * degrees).toFixed(2)}deg)`
    + ` rotateY(${(x * degrees).toFixed(2)}deg) translateZ(6px)`;
}

function straighten(card) {
  card.classList.remove('tilting');
  card.style.transform = '';
}
