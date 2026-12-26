// How each kind of animal in the overworld looks. Pets get their colours from the server instead.
import { picture } from '../canvas.js';
import { makeAnimal, makeFox, makeWolf } from './animal.js';

const BLACK = '#26262a';
const EYE = '#191919';
const COW_WHITE = '#efeae0';
const COW_PINK = '#f0a8b0';
const COW_HORN = '#c9c0b0';
const WOOL = '#f2eee6';
const WOOL_SHADOW = '#d9d3c6';
const SHEEP_SKIN = '#4a443c';
const FEATHER = '#f4f1e8';
const BEAK = '#e6a12e';

const RABBIT_SHAPE = { bodyWidth: 9, bodyHeight: 6, legLength: 3, legWidth: 2, headSize: 6, longEars: true };

export const ANIMAL_KINDS = {
  wolf: makeWolf('#d3cfc7', '#999991', '#efece6'),
  fox: makeFox('#cd682c', '#994722', '#f5e8cb'),
  snowfox: makeFox('#e8edf3', '#bbc6ce', '#ffffff'),
  rabbit: makeAnimal({ ...RABBIT_SHAPE, fur: '#a8835a', spots: '#8a6a44', chest: '#efe6d0', ear: '#a8835a' }),
  snowrabbit: makeAnimal({ ...RABBIT_SHAPE, fur: '#f4f6f8', spots: '#dfe6ec', chest: '#ffffff', ear: '#f4f6f8' }),
  goat: makeAnimal({
    bodyWidth: 18, bodyHeight: 11, legLength: 9, legWidth: 3, headSize: 9, horns: true,
    fur: '#e6e2d6', spots: '#c9c4b4', chest: '#f4f1e8', ear: '#a89f88',
  }),
  bear: makeAnimal({
    bodyWidth: 28, bodyHeight: 16, legLength: 11, legWidth: 6, headSize: 12,
    fur: '#f2efe6', spots: '#ddd8cb', chest: '#ffffff', ear: '#c9c4b4',
  }),
  cow: {
    build: 'animal', height: 26, bodyWidth: 24, bodyHeight: 13, legLength: 9, legWidth: 4,
    body: picture(24, 13, [
      [0, 0, 24, 13, COW_WHITE],
      [3, 0, 7, 8, BLACK],
      [14, 3, 6, 8, BLACK],
      [10, 10, 5, 3, BLACK],
      [9, 11, 5, 2, COW_PINK],
    ]),
    leg: picture(4, 9, [
      [0, 0, 4, 9, COW_WHITE],
      [0, 7, 4, 2, '#3a3a3a'],
    ]),
    head: picture(11, 11, [
      [0, 0, 10, 10, COW_WHITE],
      [0, 0, 5, 5, BLACK],
      [0, -0, 2, 2, COW_HORN],
      [5, 6, 5, 4, COW_PINK],
      [6, 3, 2, 2, EYE],
      [1, 0, 2, 1, COW_HORN],
    ]),
  },
  sheep: {
    build: 'animal', height: 24, bodyWidth: 20, bodyHeight: 13, legLength: 8, legWidth: 3,
    body: picture(20, 13, [
      [0, 0, 20, 13, WOOL],
      [2, 1, 4, 3, WOOL_SHADOW],
      [8, 4, 4, 3, WOOL_SHADOW],
      [14, 2, 4, 3, WOOL_SHADOW],
      [5, 8, 4, 3, WOOL_SHADOW],
      [12, 9, 4, 3, WOOL_SHADOW],
    ]),
    leg: picture(3, 8, [[0, 0, 3, 8, SHEEP_SKIN]]),
    head: picture(9, 9, [
      [0, 0, 8, 8, SHEEP_SKIN],
      [0, 0, 4, 3, WOOL],
      [5, 3, 2, 2, '#ffffff'],
      [6, 3, 1, 2, EYE],
    ]),
  },
  hen: {
    build: 'animal', height: 13, bodyWidth: 9, bodyHeight: 8, legLength: 4, legWidth: 1,
    body: picture(9, 8, [
      [0, 0, 9, 8, FEATHER],
      [0, 1, 3, 4, WOOL_SHADOW],
    ]),
    leg: picture(1, 4, [[0, 0, 1, 4, BEAK]]),
    head: picture(6, 7, [
      [0, 2, 5, 5, FEATHER],
      [1, 0, 3, 2, '#d83a2e'],
      [5, 4, 1, 1, BEAK],
      [3, 3, 1, 1, EYE],
    ]),
  },
};
