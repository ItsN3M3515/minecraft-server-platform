// The colours of the sky: ten bands from the top down for each part of the day, and what a storm makes of them.
import { redGreenBlue } from '../canvas.js';
import { blend, clamp } from '../numbers.js';

const STORM_STRENGTH = .85;

const BANDS = {
  night: ['#060a20', '#080d27', '#0a102e', '#0d1435', '#10183c', '#131c44', '#17204b', '#1a2552', '#1e2a59', '#222f61'],
  dawn: ['#2b3768', '#3a4279', '#4d4c88', '#6a5592', '#8d5f94', '#b26a8d', '#d27c7c', '#e8926a', '#f4aa66', '#ffd38a'],
  day: ['#3a79d4', '#4585db', '#5191e1', '#5f9de7', '#6fa9ec', '#80b5f0', '#93c1f4', '#a7cdf7', '#bbd9fa', '#d0e6fc'],
  dusk: ['#1f2a5e', '#35306e', '#573a7c', '#7d4583', '#a55080', '#c95f6f', '#e2745a', '#ef8f4d', '#f7ab4f', '#fcc865'],
};
const STORM_BANDS = [
  '#242a33', '#293039', '#2f3640', '#343c47', '#39424e', '#3f4955', '#444f5c', '#4a5563', '#505b6a', '#566171',
].map(redGreenBlue);

// Between two of these moments the sky changes little by little.
const MOMENTS = [
  { minute: 0, bands: 'night', daylight: 0, warmth: 0 },
  { minute: 325, bands: 'night', daylight: 0, warmth: 0 },
  { minute: 375, bands: 'dawn', daylight: .55, warmth: 1 },
  { minute: 450, bands: 'day', daylight: 1, warmth: 0 },
  { minute: 1000, bands: 'day', daylight: 1, warmth: 0 },
  { minute: 1072, bands: 'dusk', daylight: .55, warmth: 1 },
  { minute: 1130, bands: 'night', daylight: 0, warmth: 0 },
  { minute: 1440, bands: 'night', daylight: 0, warmth: 0 },
];

// The light at a minute of the day: how bright, how warm, and the bands as lists of red, green and blue.
export function lightAt(minute, stormy) {
  let index = 0;
  while (index < MOMENTS.length - 2 && minute >= MOMENTS[index + 1].minute) index++;
  const before = MOMENTS[index];
  const after = MOMENTS[index + 1];
  const progress = clamp((minute - before.minute) / (after.minute - before.minute));

  return {
    daylight: blend(before.daylight, after.daylight, progress) * (stormy ? .55 : 1),
    warmth: stormy ? 0 : blend(before.warmth, after.warmth, progress),
    bands: blendBands(BANDS[before.bands], BANDS[after.bands], progress, stormy),
  };
}

function blendBands(fromBands, toBands, progress, stormy) {
  return fromBands.map((fromColour, band) => {
    const from = redGreenBlue(fromColour);
    const to = redGreenBlue(toBands[band]);
    return [0, 1, 2].map(channel => {
      const value = blend(from[channel], to[channel], progress);
      return Math.round(stormy ? blend(value, STORM_BANDS[band][channel], STORM_STRENGTH) : value);
    });
  });
}
