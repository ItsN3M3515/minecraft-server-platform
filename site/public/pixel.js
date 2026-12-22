// Original hand-placed pixel sprites, rendered as crisp inline SVG.
const palette = { k: '#1d1d1d', w: '#ffffff', g: '#6fb03f', G: '#4f8a2c', d: '#8a6346', D: '#5f432d', s: '#9a9a9a', S: '#5e5e5e', o: '#b08b50', O: '#7a5c31', y: '#fcd34d', Y: '#c08a1e', r: '#e0392d', R: '#8c1f18', b: '#4aa3ff', e: '#37d67a', E: '#16834a', p: '#a24bdc', P: '#5b2594', f: '#e0a98a', F: '#b97f63', h: '#4a2f1c', c: '#7ee8ea', n: '#e8d9a8', x: '#1a1a1a', z: '#3a3a3a', l: '#fff3b0', '*': 'currentColor' };
const sprites = {
  grass: ['......kkkk......', '....kkggggkk....', '..kkggGggggGkk..', 'kkggggGgggggGgkk', 'kGGGGggggggDDDDk', 'kDGGGGggggDDDDdk', 'kDDDGGGggDDDdddk', 'kDDDDDGGDDdddddk', 'kDDDDDDDdddddddk', 'kDDDhDDDdddhdddk', 'kDDDDDDDdddddddk', 'kkDDhDDDdddddkkk', '..kkDDDDddddkk..', '....kkDDddkk....', '......kkkk......'],
  grid: ['.kkkkkkkkkkkkkk.', '.knnnnnnnnnnnnk.', '.knnggnnnnbbnnk.', '.kngggnnnnbbbnk.', '.knggnnnnnnbbnk.', '.knnnnrnnnnnnnk.', '.knnnrnrnnggnnk.', '.knnnnrnnngggnk.', '.knnnnnnnnnggnk.', '.knnbbnnnnnnnnk.', '.knbbbnnggnnnnk.', '.knnnnnnnnnnnnk.', '.kkkkkkkkkkkkkk.'],
  users: ['..kkkkkkkkkkkk..', '.khhhhhhhhhhhhk.', '.khhhhhhhhhhhhk.', '.khffffffffffhk.', '.kfffffffffffkk.', '.kfwbffffffbwfk.', '.kfwbffffffbwfk.', '.kffffffffffffk.', '.kffffFFFFffffk.', '.kffffFFFFffffk.', '.kffffffffffffk.', '..kkkkkkkkkkkk..'],
  terminal: ['.kkkkkkkkkkkkkk.', 'kSSSSSSSSSSSSSSk', 'kSxxxxxxxxxxxxSk', 'kSxexxxxxxxxxxSk', 'kSxxexxxxxxxxxSk', 'kSxxxexxxxxxxxSk', 'kSxxexxxeeeexxSk', 'kSxexxxxxxxxxxSk', 'kSxxxxxxxxxxxxSk', 'kSSSSSSSSSSSSSSk', '.kkkkkkkkkkkkkk.'],
  folder: ['..kkkkkkkkkkkk..', '.kooooooooooook.', '.koOOOOOOOOOOok.', '.koOOOOOOOOOOok.', '.kkkkkkyykkkkkk.', '.kOOOOOyYOOOOOk.', '.koooooyYoooook.', '.koOOOOOOOOOOok.', '.koOOOOOOOOOOok.', '.koOOOOOOOOOOok.', '.kooooooooooook.', '..kkkkkkkkkkkk..'],
  sliders: ['......kkkk......', '.kkk..kssk..kkk.', '.ksskkksskkkssk.', '.kssssssssssssk.', '..kssSSSSSSssk..', '..ksSSkkkkSSsk..', 'kkkssSkrrkSsskkk', 'ksssSkrrrrkSsssk', 'ksssSkrrrrkSsssk', 'kkkssSkrrkSsskkk', '..ksSSkkkkSSsk..', '..kssSSSSSSssk..', '.kssssssssssssk.', '.ksskkksskkkssk.', '.kkk..kssk..kkk.', '......kkkk......'],
  cube: ['......kkkk......', '......kOOk......', '.......kk.......', '......kwwk......', '......kwwk......', '.....kwwwwk.....', '....kwwwwwwk....', '...kwppppppwk...', '..kwppPpppppwk..', '..kwpppppPppwk..', '..kwppppppppwk..', '..kwpPpppppPwk..', '...kwppppppwk...', '....kkkkkkkk....'],
  archive: ['....kkkkkkkk....', '..kkyyyyyyyykk..', '.kyyccccccccyyk.', '.kyccccxxccccyk.', 'kyccccxxxxccccyk', 'kyccccxxccccccyk', 'kyccccxxccccccyk', 'kyccccxxxxxxccyk', 'kyccccccccccccyk', 'kyccccccccccccyk', '.kyccccccccccyk.', '.kyycccccccyyk..', '..kkyyyyyyyykk..', '....kkkkkkkk....'],
  book: ['..kkkkkkkkkkkk..', '.krrrrrrrrrrrrk.', '.krRRRRRRRRRRrk.', '.krRyyyyyyyyRrk.', '.krRRRRRRRRRRrk.', '.krRyyyyyRRRRrk.', '.krRRRRRRRRRRrk.', '.krrrrrrrrrrrrk.', '.knnnnnnnnnnnnk.', '.knnnnnnnnnnnnk.', '..kkkkkkkkkkkk..'],
  heart: ['.kk...kk.', 'krwrkrrrk', 'krrrrrrrk', 'krrrrrRrk', '.krrrRrk.', '..krrRk..', '...krk...', '....k....'],
  gem: ['..kkkkk..', '.kceeeek.', 'kceeeEEEk', 'keeeeEEEk', '.keeeEEk.', '..keEEk..', '...kEk...', '....k....'],
  face: ['hHhhhHhh', 'HhhHhhhH', 'hfllllfh', 'ffffffff', 'fwbffbwf', 'fffnnfff', 'FfmmmmfF', 'FFmttmFF'],
  play: ['**......', '****....', '******..', '********', '******..', '****....', '**......'],
  stop: ['********', '********', '********', '********', '********', '********', '********'],
  refresh: ['..****.*', '.*....**', '*....***', '*.......', '*......*', '.*....*.', '..****..'],
  arrow: ['....*...', '....**..', '*******.', '********', '*******.', '....**..', '....*...'],
  chevron: ['.*......', '.**.....', '..**....', '...**...', '..**....', '.**.....', '.*......'],
  check: ['.......*', '......**', '*....**.', '**..**..', '.****...', '..**....', '...*....'],
  info: ['...**...', '...**...', '........', '..***...', '...**...', '...**...', '..****..'],
  // Gold cup with handles and a shine stripe (Leaderboard menu).
  cup: ['...kkkkkkkk...', 'kkkklyyyyYkkkk', 'ky.klyyyyYk.yk', 'ky.klyyyyYk.yk', '.kykyyyyyYkyk.', '..kkkyyyYkkk..', '....kkyYkk....', '.....kyYk.....', '.....kyYk.....', '....kkyYkk....', '...kyyyyYYk...', '...kkkkkkkk...'],
  // Friends' site menu icons: a gold crown for Ranks, a paper scroll for Activity.
  // A blank name tag with a plus: a new account.
  nametag: ['................', '...kkkkkkkkkkkk.', '..knnnnnnnnnnnnk', '.knnkknnnnnnnnnk', 'knnk..knSSSSSSnk', 'knnk..knnnnnnnnk', '.knnkknSSSSnnnnk', '..knnnnnnnnnnnnk', '...kkkkkkkkkkkk.', '...........kkk..', '...........kek..', '.........kkkekkk', '.........keeeeek', '.........kkkekkk', '...........kek..', '...........kkk..'],
  crown: ['................', '................', '.k.....kk.....k.', 'kyk...kyyk...kyk', 'kyyk.kyyyyk.kyyk', 'kyyykyyyyyykyyyk', 'kyyyyyyyyyyyyyyk', 'kyyyyrryyyyrryyk', 'kyyyyrryyyyrryyk', 'kYyyyyyyyyyyyyYk', 'kYYYYYYYYYYYYYYk', 'kyyyybbyybbyyyyk', 'kYYYYYYYYYYYYYYk', '.kkkkkkkkkkkkkk.', '................', '................'],
  scroll: ['..kkkkkkkkkkkk..', '.knnnnnnnnnnnnk.', 'knOnnnnnnnnnnOnk', '.kknnnnnnnnnnkk.', '..knzzzznzznk...', '..knnnnnnnnnk...', '..knzznzzzznk...', '..knnnnnnnnnk...', '..knzzzzznzznk..', '..knnnnnnnnnnk..', '..knzznzzzznnk..', '..knnnnnnnnnnk..', '.kknnnnnnnnnnkk.', 'knOnnnnnnnnnnOnk', '.knnnnnnnnnnnnk.', '..kkkkkkkkkkkk..'],
  trophy: ['********', '*.****.*', '*.****.*', '.******.', '..****..', '...**...', '..****..', '.******.'],
  clock: ['..****..', '.*.**.*.', '*..**..*', '*..***.*', '*......*', '.*....*.', '..****..'],
};
function svg(rows, map = {}, cols) {
  const width = Math.max(...rows.map(row => row.length));
  let rects = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const char = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === char) end++;
      const limit = cols === undefined ? end : Math.min(end, cols);
      const fill = map[char] ?? palette[char];
      if (char !== '.' && fill && limit > x) rects += `<rect x="${x}" y="${y}" width="${limit - x}" height="1" fill="${fill}"/>`;
      x = end;
    }
  });
  return { width, height: rows.length, rects };
}
export function sprite(name, cls = '', map) {
  const { width, height, rects } = svg(sprites[name] || sprites.cube, map);
  return `<svg class="px ${cls}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
const fog = { r: '#6f6f6f', R: '#585858', w: '#858585', e: '#6f6f6f', E: '#585858', c: '#858585' };
const dim = { r: '#3b3b3b', R: '#2e2e2e', w: '#4a4a4a', e: '#3b3b3b', E: '#2e2e2e', c: '#4a4a4a' };
// Steve, drawn here in his likeness (not Mojang's texture). An 8x8 grid: show it at multiples of 8 px.
const steve = { h: '#3a2412', H: '#2b190b', l: '#d0a07c', f: '#bd8b68', F: '#a87757', b: '#4b3fa8', n: '#8a5a3c', m: '#4d2f1a', t: '#8f4f3d' };
export function face(cls = '') { return sprite('face', `face ${cls}`, steve); }
// A gauge of icons. `amount` runs 0..count in halves; null means "no reading", which must not look like zero.
export function gauge(name, count, amount) {
  return Array.from({ length: count }, (_, i) => {
    if (amount === null) return `<span class="pip unknown">${sprite(name, '', fog)}<b aria-hidden="true">?</b></span>`;
    const left = amount - i;
    if (left >= 1) return `<span class="pip">${sprite(name)}</span>`;
    if (left < .25) return `<span class="pip">${sprite(name, '', dim)}</span>`;
    const base = svg(sprites[name], dim), half = svg(sprites[name], {}, 4);
    return `<span class="pip"><svg class="px" viewBox="0 0 ${base.width} ${base.height}" shape-rendering="crispEdges" aria-hidden="true">${base.rects}${half.rects}</svg></span>`;
  }).join('');
}
