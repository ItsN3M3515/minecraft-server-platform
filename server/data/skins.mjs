// Each player's own skin, from Mojang's public profile service. Players without one keep the drawn face.
const PROFILES = 'https://sessionserver.mojang.com/session/minecraft/profile/';
const TEXTURES = 'https://textures.minecraft.net/texture/';
const PNG = '\x89PNG\r\n\x1a\n';

const LARGEST_ANSWER = 65536;
const ANSWER_WITHIN_MS = 5000;
/** One request reads new skins for this long; the others come next time. */
const READING_TIME = 12000;
const READ_AGAIN = 6 * 3600000;
const TRY_AGAIN = 1800000;

export function skinReader() {
  const kept = new Map();

  return async people => {
    const until = Date.now() + READING_TIME;
    for (const person of people) {
      const old = kept.get(person.uuid);
      const isDue = !old || Date.now() > old.again;
      if (isDue && Date.now() < until) kept.set(person.uuid, await readAgain(person.uuid, old));

      const { skin = null, slim = false } = kept.get(person.uuid) ?? {};
      Object.assign(person, { skin, slim });
    }
    return people;
  };
}

/** A skin that cannot be read now stays the one from before. */
async function readAgain(uuid, old) {
  try {
    return { ...await readSkin(uuid), again: Date.now() + READ_AGAIN };
  } catch {
    return { skin: null, slim: false, ...old, again: Date.now() + TRY_AGAIN };
  }
}

async function readSkin(uuid) {
  const profile = JSON.parse(await get(PROFILES + uuid.replaceAll('-', '')));
  const textures = profile.properties?.find(property => property?.name === 'textures')?.value;
  const found = JSON.parse(Buffer.from(textures, 'base64').toString()).textures?.SKIN;
  if (!found) return { skin: null, slim: false };

  const id = /^https?:\/\/textures\.minecraft\.net\/texture\/([0-9a-f]{32,80})$/.exec(found.url)?.[1];
  const png = await get(TEXTURES + id);
  if (!isSkin(png)) throw new Error('not a skin');
  return { skin: 'data:image/png;base64,' + png.toString('base64'), slim: found.metadata?.model === 'slim' };
}

async function get(url) {
  const answer = await fetch(url, { signal: AbortSignal.timeout(ANSWER_WITHIN_MS), redirect: 'error' });
  const data = answer.ok ? Buffer.from(await answer.arrayBuffer()) : null;
  if (!data || data.length > LARGEST_ANSWER) throw new Error('no answer');
  return data;
}

function isSkin(png) {
  const isPng = png.toString('latin1', 0, PNG.length) === PNG;
  return isPng && png.readUInt32BE(16) === 64 && [32, 64].includes(png.readUInt32BE(20));
}
