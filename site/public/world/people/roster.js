// The real people and the pets in the scene. Kept apart, so the Nether can show the same ones.

// Name in small letters > person: { name, kindName, slot, home, online, actor, kind, greyKind, figure, greyFigure }.
// `figure` is the tiny picture for the Nether. Both it and `actor` are missing until the skin has loaded.
export const people = new Map();

// Each pet: { actor, ownerKey, type }.
export const pets = [];

export function nameKey(name) {
  return String(name).toLowerCase();
}
