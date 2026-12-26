// Paints four versions of every block, and a darker copy of each for the layer behind the characters.
import { BLOCKS } from './blocks.js';
import { darkenedCopy, newCanvas } from '../canvas.js';
import { BLOCK_SIZE } from '../grid.js';
import { pickWith, seededRandom } from '../numbers.js';

const VERSIONS = [1, 2, 3, 4];
const BACK_LAYER_SHADOW = .16;

const COLOURS = {
  dirt: ['#866043', '#79553a', '#6b4a30', '#96694a', '#59402c'],
  stone: ['#7f7f7f', '#747474', '#888888', '#6d6d6d'],
  grass: ['#6fb03f', '#5f9f35', '#7cbd48', '#4f8a2c'],
  forestGrass: ['#3f7f2c', '#357024', '#4a8a33'],
  sand: ['#dbcf8e', '#d0c280', '#e4d99c'],
  log: ['#6b4f2a', '#5a4122', '#755831'],
  plank: ['#a88b58', '#9c7f4e', '#8f7345', '#b09560'],
  leaf: ['#2f7a25', '#3a8c2e', '#25661e', '#458f35'],
  roof: ['#9a4a35', '#8a3f2c', '#a85540'],
  cobble: ['#6e6e6e', '#8a8a8a', '#585858', '#7b7b7b'],
  darkWood: ['#3a2c22', '#2f241b', '#443428'],
  bedrock: ['#2a2a2a', '#1a1a1a', '#3d3d3d', '#111111'],
  caveWall: ['#35353c', '#2d2d33', '#3b3b43'],
  hay: ['#d9b945', '#c4a236', '#e6c95a'],
  snow: ['#f4f7fa', '#e6edf3', '#ffffff'],
  spruce: ['#3f2d18', '#352512', '#4a3620'],
  spruceLeaf: ['#2a5a30', '#24502a', '#2f6638'],
  portalFrame: ['#14101f', '#1c1630', '#0f0b18', '#2a2145'],
};

const PLANK_JOINTS = [[0, 3, 16, 1], [0, 7, 16, 1], [0, 11, 16, 1], [0, 15, 16, 1]];
const PLANK_ENDS = [[5, 0, 1, 4], [12, 4, 1, 4], [3, 8, 1, 4], [10, 12, 1, 4]];
const COBBLE_GAPS = [
  [0, 5, 7, 1],
  [7, 0, 1, 5],
  [0, 11, 5, 1],
  [5, 11, 1, 5],
  [8, 7, 8, 1],
  [8, 7, 1, 5],
  [11, 12, 5, 1],
];
const WINDOW_FRAME = [
  [0, 0, 16, 2],
  [0, 14, 16, 2],
  [0, 0, 2, 16],
  [14, 0, 2, 16],
  [7, 0, 2, 16],
  [0, 7, 16, 2],
];

const PAINTERS = {
  [BLOCKS.GRASS]: brush => paintGround(brush, COLOURS.grass, 4),
  [BLOCKS.FOREST_GRASS]: brush => paintGround(brush, COLOURS.forestGrass, 4),
  [BLOCKS.SNOW]: brush => paintGround(brush, COLOURS.snow, 5),
  [BLOCKS.DIRT]: brush => speckle(brush, COLOURS.dirt),
  [BLOCKS.STONE]: brush => speckle(brush, COLOURS.stone),
  [BLOCKS.SAND]: brush => speckle(brush, COLOURS.sand),
  [BLOCKS.BEDROCK]: brush => speckle(brush, COLOURS.bedrock),
  [BLOCKS.CAVE_WALL]: brush => speckle(brush, COLOURS.caveWall),
  [BLOCKS.COAL]: brush => paintOre(brush, ['#1f1f1f', '#2d2d2d']),
  [BLOCKS.GOLD]: brush => paintOre(brush, ['#fcee4b', '#c9a227']),
  [BLOCKS.GEM]: brush => paintOre(brush, ['#5decf5', '#2bb4bd']),
  [BLOCKS.RED_ORE]: brush => paintOre(brush, ['#e23d2e', '#9c1f15']),
  [BLOCKS.WATER]: paintWater,
  [BLOCKS.ICE]: paintIce,
  [BLOCKS.LEAF]: paintLeaves,
  [BLOCKS.SNOWY_LEAF]: paintSnowyLeaves,
  [BLOCKS.MUSHROOM]: paintMushroom,
  [BLOCKS.FLOWER]: paintFlower,

  [BLOCKS.HAY](brush) {
    speckle(brush, COLOURS.hay);
    boxes(brush, '#9c7f2a', [[0, 7, 16, 2]]);
  },
  [BLOCKS.LOG](brush) {
    speckle(brush, COLOURS.log);
    boxes(brush, '#4a3519', [[3, 0, 1, 16], [9, 0, 1, 16], [13, 0, 1, 16]]);
  },
  [BLOCKS.SPRUCE](brush) {
    speckle(brush, COLOURS.spruce);
    boxes(brush, '#241a0e', [[4, 0, 1, 16], [10, 0, 1, 16]]);
  },
  [BLOCKS.DARK_WOOD](brush) {
    speckle(brush, COLOURS.darkWood);
    boxes(brush, '#1c140e', [[4, 0, 1, 16], [11, 0, 1, 16]]);
  },
  [BLOCKS.PLANK](brush) {
    speckle(brush, COLOURS.plank);
    boxes(brush, '#6a5430', [...PLANK_JOINTS, ...PLANK_ENDS]);
  },
  [BLOCKS.ROOF](brush) {
    speckle(brush, COLOURS.roof);
    boxes(brush, '#6a2c1d', PLANK_JOINTS);
  },
  [BLOCKS.COBBLE](brush) {
    speckle(brush, COLOURS.cobble);
    boxes(brush, '#3f3f3f', COBBLE_GAPS);
  },
  [BLOCKS.PORTAL_FRAME](brush) {
    speckle(brush, COLOURS.portalFrame);
    boxes(brush, '#3b2f5c', [[3, 4, 3, 1], [10, 11, 3, 1]]);
  },
  [BLOCKS.GLASS](brush) {
    boxes(brush, 'rgba(190,230,245,.75)', [[0, 0, 16, 16]]);
    boxes(brush, '#6b4f2a', WINDOW_FRAME);
  },
  [BLOCKS.DOOR](brush) {
    speckle(brush, COLOURS.log);
    boxes(brush, '#3f2c14', [[2, 2, 12, 12]]);
    boxes(brush, '#8a6c3d', [[3, 3, 10, 10]]);
    boxes(brush, '#fcd34d', [[11, 8, 2, 2]]);
  },
  [BLOCKS.TORCH](brush) {
    boxes(brush, '#6b4f2a', [[7, 7, 2, 9]]);
    boxes(brush, '#ffb02e', [[6, 3, 4, 5]]);
    boxes(brush, '#fff3b0', [[7, 4, 2, 3]]);
  },
  [BLOCKS.CROP](brush) {
    boxes(brush, '#4f8a2c', [[2, 6, 2, 10], [7, 6, 2, 10], [12, 6, 2, 10]]);
    boxes(brush, '#d9b945', [[1, 3, 4, 6], [6, 2, 4, 6], [11, 4, 4, 6]]);
  },
  [BLOCKS.TUFT](brush) {
    boxes(brush, '#4f8a2c', [[3, 10, 1, 6], [6, 7, 1, 9], [9, 9, 1, 7], [12, 11, 1, 5]]);
  },
  [BLOCKS.BANNER](brush) {
    boxes(brush, '#2a1a1a', [[2, 0, 12, 16]]);
    boxes(brush, '#b23225', [[4, 2, 8, 12]]);
    boxes(brush, '#efe6d0', [[7, 4, 2, 8], [5, 6, 6, 2]]);
  },
};

export const frontTextures = {};
export const backTextures = {};

for (const block of Object.values(BLOCKS)) {
  if (block === BLOCKS.AIR) continue;
  const shadow = block === BLOCKS.CAVE_WALL ? 0 : BACK_LAYER_SHADOW;
  frontTextures[block] = VERSIONS.map(version => paintBlock(block, version));
  backTextures[block] = frontTextures[block].map(texture => darkenedCopy(texture, shadow));
}

function paintBlock(block, version) {
  const canvas = newCanvas(BLOCK_SIZE, BLOCK_SIZE);
  const random = seededRandom(version * 97 + block * 13);
  PAINTERS[block]({ pen: canvas.getContext('2d'), random });
  return canvas;
}

function dot({ pen }, x, y, colour) {
  pen.fillStyle = colour;
  pen.fillRect(x, y, 1, 1);
}

function boxes({ pen }, colour, list) {
  pen.fillStyle = colour;
  for (const [x, y, width, height] of list) pen.fillRect(x, y, width, height);
}

function everyDot(brush, chooseColour) {
  for (let y = 0; y < BLOCK_SIZE; y++) {
    for (let x = 0; x < BLOCK_SIZE; x++) dot(brush, x, y, chooseColour());
  }
}

function speckle(brush, colours) {
  everyDot(brush, () => pickWith(brush.random, colours));
}

// Dirt with an uneven layer of grass or snow on top.
function paintGround(brush, topColours, thinnest) {
  speckle(brush, COLOURS.dirt);
  for (let x = 0; x < BLOCK_SIZE; x++) {
    const thickness = thinnest + Math.floor(brush.random() * 3);
    for (let y = 0; y < thickness; y++) dot(brush, x, y, pickWith(brush.random, topColours));
  }
}

function paintOre(brush, colours) {
  speckle(brush, COLOURS.stone);
  for (let lump = 0; lump < 4; lump++) {
    const x = 1 + Math.floor(brush.random() * 10);
    const y = 1 + Math.floor(brush.random() * 10);
    boxes(brush, colours[lump % colours.length], [[x, y, 4, 3], [x + 1, y + 2, 3, 2]]);
  }
}

function paintWater(brush) {
  everyDot(brush, () => (brush.random() < .5 ? 'rgba(63,118,228,.82)' : 'rgba(74,130,236,.82)'));
  boxes(brush, 'rgba(190,220,255,.55)', [[0, 0, 16, 2]]);
}

function paintIce(brush) {
  everyDot(brush, () => (brush.random() < .5 ? '#bfe3f4' : '#a8d6ee'));
  boxes(brush, '#e8f6fc', [[2, 3, 7, 1], [8, 9, 6, 1], [1, 12, 5, 1]]);
}

function paintLeaves(brush) {
  speckle(brush, COLOURS.leaf);
  for (let hole = 0; hole < 18; hole++) {
    const x = Math.floor(brush.random() * 16);
    const y = Math.floor(brush.random() * 16);
    brush.pen.clearRect(x, y, 1, 1);
  }
}

function paintSnowyLeaves(brush) {
  speckle(brush, COLOURS.spruceLeaf);
  for (let x = 0; x < BLOCK_SIZE; x++) {
    const thickness = 3 + Math.floor(brush.random() * 5);
    for (let y = 0; y < thickness; y++) {
      if (brush.random() < .85) dot(brush, x, y, pickWith(brush.random, COLOURS.snow));
    }
  }
}

function paintFlower(brush) {
  boxes(brush, '#3a8c2e', [[7, 8, 2, 8]]);
  boxes(brush, brush.random() < .5 ? '#e2574c' : '#f2d44b', [[5, 3, 6, 5]]);
  boxes(brush, '#fff3b0', [[7, 5, 2, 2]]);
}

function paintMushroom(brush) {
  boxes(brush, '#efe6d0', [[7, 9, 3, 7]]);
  boxes(brush, brush.random() < .5 ? '#c43a2e' : '#a8743a', [[3, 4, 11, 6]]);
  boxes(brush, '#ffffff', [[5, 5, 2, 2], [10, 7, 2, 2]]);
}
