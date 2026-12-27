// Reads the name, version and description that a mod or plugin carries in its own jar.
import { fromBuffer, zipText } from './zip.mjs';

export const LARGEST_JAR = 256 << 20;
const NOTHING = { name: null, version: null, id: null, description: null };

/** A jar without readable details is still listed, with nothing beside its file name. */
export async function jarDetails(jar) {
  try {
    return await readDetails(fromBuffer(jar));
  } catch {
    return { ...NOTHING };
  }
}

async function readDetails(source) {
  const fabric = await zipText(source, 'fabric.mod.json');
  if (fabric) return fabricDetails(fabric);

  const forge = await zipText(source, 'META-INF/neoforge.mods.toml') ?? await zipText(source, 'META-INF/mods.toml');
  if (forge !== null) return forgeDetails(forge);

  const plugin = await zipText(source, 'paper-plugin.yml') ?? await zipText(source, 'plugin.yml');
  return plugin === null ? { ...NOTHING } : pluginDetails(plugin);
}

function fabricDetails(text) {
  const mod = JSON.parse(text.replace(/[\x00-\x1f]+/g, ' '));
  return details(mod.name || mod.id, mod.version, mod.id, mod.description);
}

function forgeDetails(text) {
  const value = key => valueOf(text, new RegExp(`^\\s*${key}\\s*=\\s*(?:'''|"""|["'])([^"'\\n]*)`, 'm'));
  const version = value('version');
  const isFilledInLater = version?.startsWith('$');
  return details(value('displayName') ?? value('modId'), isFilledInLater ? null : version, value('modId'), value('description'));
}

function pluginDetails(text) {
  const value = key => valueOf(text, new RegExp(`^${key}:\\s*["']?([^"'\\n]*)`, 'm'));
  return details(value('name'), value('version'), value('name')?.toLowerCase(), value('description'));
}

function valueOf(text, line) {
  return line.exec(text)?.[1].trim() || null;
}

function details(name, version, id, description) {
  return { name: cut(name, 80), version: cut(version, 40), id: cut(id, 64), description: cut(description, 220) };
}

function cut(value, length) {
  return value == null ? null : String(value).slice(0, length);
}
