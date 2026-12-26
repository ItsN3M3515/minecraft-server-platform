// The yellow line beside the title, one per visit as in the game's own menu.
const SPLASHES = [
  'Now with 100% more chunks!',
  'Backed up before you broke it!',
  '20 ticks, no excuses!',
  'Elytra approved!',
  'Friends welcome!',
  'Generated, not rendered!',
];

const splash = SPLASHES[Math.floor(Math.random() * SPLASHES.length)];

export function splashText(text = splash) {
  return `<span class="splash" aria-hidden="true">${text}</span>`;
}
