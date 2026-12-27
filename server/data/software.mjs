// Which kind of server this is: its mod loader, its version and its mods folder.

/** Each loader, and the names Modrinth knows its mods by. The longest name first, because "NeoForge" contains "Forge". */
export const LOADERS = {
  NeoForge: ['neoforge'],
  Fabric: ['fabric'],
  Quilt: ['quilt', 'fabric'],
  Forge: ['forge'],
  Paper: ['paper', 'spigot', 'bukkit'],
};
const LIKE_PAPER = /purpur|spigot|bukkit|folia/i;
const VERSION = /^[\w.-]{1,24}$/;

/** What the host says comes first, then what the loader left in the server's folder. */
export async function software(server) {
  const told = server.host.about?.();
  const loader = await loaderInFolder(server, loaderCalled(told?.loader ?? ''));
  const level = await server.level().catch(() => null);
  const written = level && (await server.nbt(`${level}/level.dat`))?.Data?.Version?.Name;
  const isVersion = typeof written === 'string' && VERSION.test(written);
  return {
    loader,
    version: isVersion ? written : told?.version ?? null,
    folder: loader === 'Paper' ? 'plugins' : 'mods',
  };
}

function loaderCalled(name) {
  const found = Object.keys(LOADERS).find(loader => name.toLowerCase().includes(loader.toLowerCase()));
  if (found) return found;
  return LIKE_PAPER.test(name) ? 'Paper' : null;
}

async function loaderInFolder(server, told) {
  const root = await server.files.entries('') ?? [];
  const has = name => root.some(entry => entry.name === name);
  const libraries = has('libraries') ? await server.files.entries('libraries/net') ?? [] : [];
  const hasLibrary = name => libraries.some(entry => entry.name === name);

  if (told) return told;
  if (has('.fabric') || hasLibrary('fabricmc')) return 'Fabric';
  if (hasLibrary('neoforged')) return 'NeoForge';
  if (hasLibrary('minecraftforge')) return 'Forge';
  return has('plugins') ? 'Paper' : 'Minecraft';
}
