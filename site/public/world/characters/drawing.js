// Draws any character, standing at the pen's zero point and looking to the right.
// These files paint their pictures while they load. The comparison with older versions records that, so keep the order.
import './items.js';
import './emotes.js';
import { drawCreeper } from './creeper.js';
import { drawSpider } from './spider.js';
import { drawPerson } from './person-drawing.js';
import { drawAnimal } from './animal-drawing.js';

const DRAW_BY_BUILD = { person: drawPerson, animal: drawAnimal, creeper: drawCreeper, spider: drawSpider };

export function drawCharacter(pen, actor) {
  DRAW_BY_BUILD[actor.kind.build](pen, actor);
}
