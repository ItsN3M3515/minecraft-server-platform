// What happens when somebody is hit. Only actors with health can be hurt.
import { burst, puff } from '../effects/particles.js';

export function hurt(actor, damage, direction) {
  if (actor.hidden || actor.health === undefined) return;
  actor.health -= damage;
  actor.fallSpeed = -110;
  actor.x += direction * 8;
  burst(actor.x, actor.y - 18, ['#ffffff', '#e0392d'], 5, 50);
  if (actor.health > 0) return;
  puff(actor.x, actor.y);
  actor.hidden = true;
}
