// Every kind of character by name. Real players and pets add their own kinds while the page is open.
import { PEOPLE_KINDS } from './people-kinds.js';
import { ANIMAL_KINDS } from './animal-kinds.js';

export const kinds = {
  creeper: { build: 'creeper', height: 26 },
  spider: { build: 'spider', height: 16 },
  ...PEOPLE_KINDS,
  ...ANIMAL_KINDS,
};
