// Draws one actor of the scene with everything that belongs to it: waves, fishing line, emote and name.
import { BABY_SCALE } from '../characters/animal-drawing.js';
import { drawCharacter } from '../characters/drawing.js';
import { EMOTES } from '../characters/emotes.js';
import { heldItemTip } from '../characters/person-drawing.js';
import { clock } from '../clock.js';
import { clamp } from '../numbers.js';
import { isNearScreen, landTop, screenX, view } from '../view.js';

const OFFLINE_OPACITY = .72;
const OFFLINE_NAME_COLOUR = '#b4b4b4';

export function drawActor(actor) {
  const x = screenX(actor.x);
  if (!isNearScreen(x, 60) || actor.hidden) return;

  drawBody(actor, x);
  if (actor.swimming) drawWaves(actor, x);
  if (actor.line?.isInWater) drawFishingLine(actor);
  const top = actor.y + actor.jumpY - shownHeight(actor);
  if (actor.emote) drawEmote(actor.emote, x, top);
  if (actor.name) drawName(actor, x, top);
}

function drawBody(actor, x) {
  const { pen, scale } = view;
  pen.save();
  if (actor.swimming) hideBelowWater(actor, x);
  pen.translate(x, landTop() + (actor.y + actor.jumpY) * scale);
  pen.scale(scale * actor.facing, scale);
  if (actor.ghost) pen.globalAlpha = OFFLINE_OPACITY;
  drawCharacter(pen, actor);
  pen.restore();
}

function hideBelowWater(actor, x) {
  const { pen, scale } = view;
  pen.beginPath();
  pen.rect(x - 100 * scale, 0, 200 * scale, Math.max(0, landTop() + actor.waterY * scale + scale));
  pen.clip();
}

function drawWaves(actor, x) {
  const { pen, scale } = view;
  const y = landTop() + actor.waterY * scale;
  const reach = (5 + Math.sin(clock.seconds * 6 + actor.x) * 2) * scale;
  pen.fillStyle = 'rgba(190,225,255,.8)';
  pen.fillRect(x - reach, y, 4 * scale, scale);
  pen.fillRect(x + reach - 3 * scale, y + 2 * scale, 4 * scale, scale);
}

function drawFishingLine(actor) {
  const { pen, scale } = view;
  const { line } = actor;
  pen.strokeStyle = 'rgba(240,240,240,.8)';
  pen.lineWidth = .8 * scale;
  const tip = heldItemTip(actor);
  const tipX = screenX(tip.x);
  const tipY = landTop() + tip.y * scale;
  const floatX = screenX(line.x);
  const floatY = landTop() + (line.y + Math.sin(clock.seconds * 3) * 1.5 + line.dip * 4) * scale;
  pen.beginPath();
  pen.moveTo(tipX, tipY);
  pen.quadraticCurveTo((tipX + floatX) / 2, floatY - 8 * scale, floatX, floatY);
  pen.stroke();
  pen.fillStyle = '#e0392d';
  pen.fillRect(floatX - 1.5 * scale, floatY - 2 * scale, 3 * scale, 3 * scale);
}

function shownHeight({ kind, baby, pose }) {
  const height = kind.height * (baby ? BABY_SCALE : 1);
  return pose === 'sleep' ? height - (kind.legLength || 0) : height;
}

// The emote rises while it appears and fades at the end.
function drawEmote(emote, x, top) {
  const { pen, scale } = view;
  const picture = EMOTES[emote.name];
  const visibility = clamp((emote.seconds - emote.secondsLeft) / .2) * clamp(emote.secondsLeft / .25);
  const lift = (1 - visibility) * 8;
  pen.save();
  pen.globalAlpha = visibility;
  pen.translate(x, landTop() + (top - 12 + lift) * scale);
  pen.fillStyle = 'rgba(0,0,0,.55)';
  pen.fillRect(-8 * scale, -7 * scale, 16 * scale, 15 * scale);
  const width = picture.width * scale;
  const height = picture.height * scale;
  pen.drawImage(picture.canvas, -picture.width / 2 * scale, -picture.height / 2 * scale, width, height);
  pen.restore();
}

function drawName(actor, x, top) {
  const { pen, scale } = view;
  const y = landTop() + (top - (actor.emote ? 27 : 8)) * scale;
  pen.font = `${6 * scale + 2}px Monocraft, monospace`;
  const { width } = pen.measureText(actor.name);
  pen.fillStyle = 'rgba(0,0,0,.45)';
  pen.fillRect(x - width / 2 - 3, y - 7 * scale - 2, width + 6, 7 * scale + 5);
  pen.fillStyle = actor.ghost ? OFFLINE_NAME_COLOUR : '#fff';
  pen.textAlign = 'center';
  pen.fillText(actor.name, x, y);
  pen.textAlign = 'left';
}
