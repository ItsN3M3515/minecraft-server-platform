// The pixel drawings: one letter per square, "." is empty. Original, placed by hand.

// Each letter's color.
export const palette = {
  k: '#1d1d1d', // outline
  w: '#ffffff', // white
  g: '#6fb03f', // grass
  G: '#4f8a2c', // dark grass
  d: '#8a6346', // dirt
  D: '#5f432d', // dark dirt
  s: '#9a9a9a', // stone
  S: '#5e5e5e', // dark stone
  o: '#b08b50', // wood
  O: '#7a5c31', // dark wood
  y: '#fcd34d', // gold
  Y: '#c08a1e', // dark gold
  r: '#e0392d', // red
  R: '#8c1f18', // dark red
  b: '#4aa3ff', // blue
  e: '#37d67a', // green
  E: '#16834a', // dark green
  p: '#a24bdc', // purple
  P: '#5b2594', // dark purple
  f: '#e0a98a', // skin
  F: '#b97f63', // dark skin
  h: '#4a2f1c', // hair
  c: '#7ee8ea', // light blue
  n: '#e8d9a8', // paper
  x: '#1a1a1a', // black
  z: '#3a3a3a', // dark gray
  l: '#fff3b0', // shine
  '*': 'currentColor', // the color of the text beside it
};

export const sprites = {
  grass: [
    '......kkkk......',
    '....kkggggkk....',
    '..kkggGggggGkk..',
    'kkggggGgggggGgkk',
    'kGGGGggggggDDDDk',
    'kDGGGGggggDDDDdk',
    'kDDDGGGggDDDdddk',
    'kDDDDDGGDDdddddk',
    'kDDDDDDDdddddddk',
    'kDDDhDDDdddhdddk',
    'kDDDDDDDdddddddk',
    'kkDDhDDDdddddkkk',
    '..kkDDDDddddkk..',
    '....kkDDddkk....',
    '......kkkk......',
  ],

  grid: [
    '.kkkkkkkkkkkkkk.',
    '.knnnnnnnnnnnnk.',
    '.knnggnnnnbbnnk.',
    '.kngggnnnnbbbnk.',
    '.knggnnnnnnbbnk.',
    '.knnnnrnnnnnnnk.',
    '.knnnrnrnnggnnk.',
    '.knnnnrnnngggnk.',
    '.knnnnnnnnnggnk.',
    '.knnbbnnnnnnnnk.',
    '.knbbbnnggnnnnk.',
    '.knnnnnnnnnnnnk.',
    '.kkkkkkkkkkkkkk.',
  ],

  users: [
    '..kkkkkkkkkkkk..',
    '.khhhhhhhhhhhhk.',
    '.khhhhhhhhhhhhk.',
    '.khffffffffffhk.',
    '.kfffffffffffkk.',
    '.kfwbffffffbwfk.',
    '.kfwbffffffbwfk.',
    '.kffffffffffffk.',
    '.kffffFFFFffffk.',
    '.kffffFFFFffffk.',
    '.kffffffffffffk.',
    '..kkkkkkkkkkkk..',
  ],

  terminal: [
    '.kkkkkkkkkkkkkk.',
    'kSSSSSSSSSSSSSSk',
    'kSxxxxxxxxxxxxSk',
    'kSxexxxxxxxxxxSk',
    'kSxxexxxxxxxxxSk',
    'kSxxxexxxxxxxxSk',
    'kSxxexxxeeeexxSk',
    'kSxexxxxxxxxxxSk',
    'kSxxxxxxxxxxxxSk',
    'kSSSSSSSSSSSSSSk',
    '.kkkkkkkkkkkkkk.',
  ],

  folder: [
    '..kkkkkkkkkkkk..',
    '.kooooooooooook.',
    '.koOOOOOOOOOOok.',
    '.koOOOOOOOOOOok.',
    '.kkkkkkyykkkkkk.',
    '.kOOOOOyYOOOOOk.',
    '.koooooyYoooook.',
    '.koOOOOOOOOOOok.',
    '.koOOOOOOOOOOok.',
    '.koOOOOOOOOOOok.',
    '.kooooooooooook.',
    '..kkkkkkkkkkkk..',
  ],

  sliders: [
    '......kkkk......',
    '.kkk..kssk..kkk.',
    '.ksskkksskkkssk.',
    '.kssssssssssssk.',
    '..kssSSSSSSssk..',
    '..ksSSkkkkSSsk..',
    'kkkssSkrrkSsskkk',
    'ksssSkrrrrkSsssk',
    'ksssSkrrrrkSsssk',
    'kkkssSkrrkSsskkk',
    '..ksSSkkkkSSsk..',
    '..kssSSSSSSssk..',
    '.kssssssssssssk.',
    '.ksskkksskkkssk.',
    '.kkk..kssk..kkk.',
    '......kkkk......',
  ],

  cube: [
    '......kkkk......',
    '......kOOk......',
    '.......kk.......',
    '......kwwk......',
    '......kwwk......',
    '.....kwwwwk.....',
    '....kwwwwwwk....',
    '...kwppppppwk...',
    '..kwppPpppppwk..',
    '..kwpppppPppwk..',
    '..kwppppppppwk..',
    '..kwpPpppppPwk..',
    '...kwppppppwk...',
    '....kkkkkkkk....',
  ],

  archive: [
    '....kkkkkkkk....',
    '..kkyyyyyyyykk..',
    '.kyyccccccccyyk.',
    '.kyccccxxccccyk.',
    'kyccccxxxxccccyk',
    'kyccccxxccccccyk',
    'kyccccxxccccccyk',
    'kyccccxxxxxxccyk',
    'kyccccccccccccyk',
    'kyccccccccccccyk',
    '.kyccccccccccyk.',
    '.kyycccccccyyk..',
    '..kkyyyyyyyykk..',
    '....kkkkkkkk....',
  ],

  book: [
    '..kkkkkkkkkkkk..',
    '.krrrrrrrrrrrrk.',
    '.krRRRRRRRRRRrk.',
    '.krRyyyyyyyyRrk.',
    '.krRRRRRRRRRRrk.',
    '.krRyyyyyRRRRrk.',
    '.krRRRRRRRRRRrk.',
    '.krrrrrrrrrrrrk.',
    '.knnnnnnnnnnnnk.',
    '.knnnnnnnnnnnnk.',
    '..kkkkkkkkkkkk..',
  ],

  heart: [
    '.kk...kk.',
    'krwrkrrrk',
    'krrrrrrrk',
    'krrrrrRrk',
    '.krrrRrk.',
    '..krrRk..',
    '...krk...',
    '....k....',
  ],

  gem: [
    '..kkkkk..',
    '.kceeeek.',
    'kceeeEEEk',
    'keeeeEEEk',
    '.keeeEEk.',
    '..keEEk..',
    '...kEk...',
    '....k....',
  ],

  face: [
    'hHhhhHhh',
    'HhhHhhhH',
    'hfllllfh',
    'ffffffff',
    'fwbffbwf',
    'fffnnfff',
    'FfmmmmfF',
    'FFmttmFF',
  ],

  play: [
    '**......',
    '****....',
    '******..',
    '********',
    '******..',
    '****....',
    '**......',
  ],

  stop: [
    '********',
    '********',
    '********',
    '********',
    '********',
    '********',
    '********',
  ],

  refresh: [
    '..****.*',
    '.*....**',
    '*....***',
    '*.......',
    '*......*',
    '.*....*.',
    '..****..',
  ],

  arrow: [
    '....*...',
    '....**..',
    '*******.',
    '********',
    '*******.',
    '....**..',
    '....*...',
  ],

  chevron: [
    '.*......',
    '.**.....',
    '..**....',
    '...**...',
    '..**....',
    '.**.....',
    '.*......',
  ],

  check: [
    '.......*',
    '......**',
    '*....**.',
    '**..**..',
    '.****...',
    '..**....',
    '...*....',
  ],

  info: [
    '...**...',
    '...**...',
    '........',
    '..***...',
    '...**...',
    '...**...',
    '..****..',
  ],

  // Gold cup with handles and a shine stripe (Leaderboard menu).
  cup: [
    '...kkkkkkkk...',
    'kkkklyyyyYkkkk',
    'ky.klyyyyYk.yk',
    'ky.klyyyyYk.yk',
    '.kykyyyyyYkyk.',
    '..kkkyyyYkkk..',
    '....kkyYkk....',
    '.....kyYk.....',
    '.....kyYk.....',
    '....kkyYkk....',
    '...kyyyyYYk...',
    '...kkkkkkkk...',
  ],

  // A blank name tag with a plus: a new account.
  nametag: [
    '................',
    '...kkkkkkkkkkkk.',
    '..knnnnnnnnnnnnk',
    '.knnkknnnnnnnnnk',
    'knnk..knSSSSSSnk',
    'knnk..knnnnnnnnk',
    '.knnkknSSSSnnnnk',
    '..knnnnnnnnnnnnk',
    '...kkkkkkkkkkkk.',
    '...........kkk..',
    '...........kek..',
    '.........kkkekkk',
    '.........keeeeek',
    '.........kkkekkk',
    '...........kek..',
    '...........kkk..',
  ],

  // Friends' site menu icons: a gold crown for Ranks, a paper scroll for Activity.
  crown: [
    '................',
    '................',
    '.k.....kk.....k.',
    'kyk...kyyk...kyk',
    'kyyk.kyyyyk.kyyk',
    'kyyykyyyyyykyyyk',
    'kyyyyyyyyyyyyyyk',
    'kyyyyrryyyyrryyk',
    'kyyyyrryyyyrryyk',
    'kYyyyyyyyyyyyyYk',
    'kYYYYYYYYYYYYYYk',
    'kyyyybbyybbyyyyk',
    'kYYYYYYYYYYYYYYk',
    '.kkkkkkkkkkkkkk.',
    '................',
    '................',
  ],

  scroll: [
    '..kkkkkkkkkkkk..',
    '.knnnnnnnnnnnnk.',
    'knOnnnnnnnnnnOnk',
    '.kknnnnnnnnnnkk.',
    '..knzzzznzznk...',
    '..knnnnnnnnnk...',
    '..knzznzzzznk...',
    '..knnnnnnnnnk...',
    '..knzzzzznzznk..',
    '..knnnnnnnnnnk..',
    '..knzznzzzznnk..',
    '..knnnnnnnnnnk..',
    '.kknnnnnnnnnnkk.',
    'knOnnnnnnnnnnOnk',
    '.knnnnnnnnnnnnk.',
    '..kkkkkkkkkkkk..',
  ],
};
