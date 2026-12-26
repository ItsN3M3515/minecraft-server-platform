// Pets, coloured by their in-game variant. The colours are hand-picked approximations, not sampled from game textures.
import { picture } from '../canvas.js';
import { makeAnimal, makeWolf } from '../characters/animal.js';
import { makeCat } from '../characters/cat.js';
import { kinds } from '../characters/kinds.js';

// Collar colours, in the game's own order.
export const DYES = [
  '#f9fffe', '#f9801d', '#c74ebd', '#3ab3da', '#fed83d', '#80c71f', '#f38baa', '#474f52',
  '#9d9d97', '#169c9c', '#8932b8', '#3c44aa', '#835432', '#5e7c16', '#b02e26', '#1d1d21',
];

// Fur, spots, chest and, when it has another colour than the spots, the ears.
const CAT_COLOURS = {
  tabby: ['#b98a52', '#7a5a34', '#efe6d0'],
  black: ['#23232b', '#16161c', '#f4f4f4'],
  red: ['#e6a12e', '#b56f18', '#f4e6c8'],
  siamese: ['#efe0c8', '#5a3f30', '#f4efe6', '#3f2c20'],
  british_shorthair: ['#9aa0a8', '#80868e', '#c4c8cc'],
  calico: ['#f4efe6', '#d87a2c', '#ffffff', '#3a2a1a'],
  persian: ['#e8c89a', '#d4ae7a', '#f4e6c8'],
  ragdoll: ['#f2ece0', '#8a7a6a', '#ffffff', '#6b5a4a'],
  white: ['#f4f4f4', '#dcdcdc', '#ffffff'],
  jellie: ['#8a8f94', '#f4f4f4', '#d9dde0'],
  all_black: ['#16161c', '#0e0e12', '#23232b'],
};

const CAT_MARKS = {
  tabby: 'stripe',
  red: 'stripe',
  british_shorthair: 'stripe',
  siamese: 'points',
  ragdoll: 'points',
  calico: 'patch',
  jellie: 'patch',
};

// Fur, mane and muzzle.
const WOLF_COLOURS = {
  pale: ['#e6e2dc', '#c9c4bc', '#f4f1ec'],
  woods: ['#7a5a3a', '#5a3f28', '#d9cbb4'],
  ashen: ['#9a9ea4', '#7e8288', '#d4d7da'],
  black: ['#2a2a30', '#1c1c22', '#5a5a60'],
  chestnut: ['#a8724a', '#7a5032', '#e6d2b8'],
  rusty: ['#c46a3a', '#8f4a26', '#e8c8a8'],
  spotted: ['#e6dccc', '#8a6a44', '#f4efe6'],
  striped: ['#c9a878', '#7a5a34', '#efe0c8'],
  snowy: ['#f4f6f8', '#dfe6ec', '#ffffff'],
};

// Body and wing, by variant number.
const PARROT_COLOURS = [
  ['#d83a2e', '#2f8fd1'],
  ['#3a5fd8', '#e6c95a'],
  ['#5fbf3a', '#2f6f2a'],
  ['#3fc4d8', '#e6c95a'],
  ['#a8a8a8', '#e6a12e'],
];

// Fur, spots and chest of the animals to ride.
const RIDING_ANIMAL_COLOURS = {
  horse: ['#8a5a34', '#5a3a20', '#3a2414'],
  donkey: ['#8a8278', '#6b645a', '#4a443c'],
  mule: ['#5a3a24', '#3f2818', '#2a1a10'],
  llama: ['#e6dcc4', '#c9bc9c', '#a89c7c'],
  trader_llama: ['#e6dcc4', '#3a5fd8', '#a89c7c'],
  camel: ['#d9b47a', '#c09a5e', '#8a6a3a'],
};
const WITHOUT_TAIL = ['llama', 'trader_llama'];

const PET_MAKERS = { cat: makePetCat, wolf: makePetWolf, parrot: makeParrot };

// Gives the kind's name, and paints its pictures the first time.
export function petKind({ type, variant }) {
  const kindName = `pet:${type}:${variant ?? ''}`;
  if (kinds[kindName]) return kindName;
  const variantName = String(variant ?? '');
  const makePet = PET_MAKERS[type];
  kinds[kindName] = makePet ? makePet(variantName) : makeRidingAnimal(type);
  return kindName;
}

function makePetCat(variant) {
  const [fur, spots, chest, ear] = CAT_COLOURS[variant] || CAT_COLOURS.red;
  return makeCat({ fur, spots, chest, ear: ear || spots, marks: CAT_MARKS[variant] });
}

function makePetWolf(variant) {
  return makeWolf(...WOLF_COLOURS[variant] || WOLF_COLOURS.pale);
}

function makeParrot(variant) {
  const [body, wing] = PARROT_COLOURS[Number(variant) % 5] || PARROT_COLOURS[0];
  return {
    build: 'animal',
    height: 12,
    bodyWidth: 6,
    bodyHeight: 7,
    legLength: 3,
    legWidth: 1,
    body: picture(6, 7, [
      [0, 0, 6, 7, body],
      [0, 2, 4, 4, wing],
    ]),
    leg: picture(1, 3, [[0, 0, 1, 3, '#5a5a5a']]),
    head: picture(6, 6, [
      [0, 1, 4, 4, body],
      [4, 2, 2, 3, '#3a3a3a'],
      [2, 2, 1, 1, '#191919'],
    ]),
  };
}

function makeRidingAnimal(type) {
  const [fur, spots, chest] = RIDING_ANIMAL_COLOURS[type] || RIDING_ANIMAL_COLOURS.horse;
  const size = type === 'camel'
    ? { bodyWidth: 26, bodyHeight: 13, legLength: 15, headSize: 10 }
    : { bodyWidth: 22, bodyHeight: 11, legLength: 12, headSize: 9 };
  return makeAnimal({ ...size, legWidth: 3, fur, spots, chest, ear: spots, hasTail: !WITHOUT_TAIL.includes(type) });
}
