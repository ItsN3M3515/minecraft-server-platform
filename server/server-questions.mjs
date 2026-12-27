// The questions about the Minecraft server, for the setup in the terminal.
import path from 'node:path';
import { inspect } from './find.mjs';
import { serversOf } from './hosted-servers.mjs';
import { plain } from './terminal.mjs';

const KINDS = `
Where does the Minecraft server run?
  1  exaroton
  2  A host with a Pterodactyl panel
  3  This computer
  4  Another place, through RCON`;
const QUESTIONS = { 1: askExaroton, 2: askPterodactyl, 3: askLocal, 4: askRcon };
const USUAL_COMMAND = ['java', '-Xmx4G', '-jar', 'server.jar', 'nogui'];
const USUAL_ADDRESS = '127.0.0.1:25565', USUAL_RCON = '127.0.0.1:25575';

export async function askServer(terminal) {
  console.log(KINDS);
  const kind = await terminal.ask('Number', { ok: answer => /^[1-4]$/.test(answer) });
  return QUESTIONS[kind](terminal);
}

async function askExaroton({ ask }) {
  const key = await ask('API key (exaroton.com/account)', { secret: true });
  return chooseServer(ask, { host: 'exaroton', key });
}

async function askPterodactyl({ ask }) {
  const isAddress = answer => /^https:\/\/[^/]+/.test(answer) && URL.canParse(answer);
  const panel = new URL(await ask('Address of the panel', { ok: isAddress, hint: 'It starts with https://' })).origin;
  const key = await ask('Client API key (Account, API credentials)', { secret: true });

  const chosen = await chooseServer(ask, { host: 'pterodactyl', panel, key });
  return { ...chosen, address: await ask('Address players type', { standard: chosen.address }) };
}

/** From a list when the key shows one. Otherwise the ID is typed. */
async function chooseServer(ask, access) {
  const servers = await serversOf(access).catch(() => []);
  if (!servers.length) return { ...access, server: await ask('Server ID') };

  servers.forEach((server, index) => console.log(plain(`  ${index + 1}  ${server.name}  ${server.address}`)));
  const isInList = answer => /^\d+$/.test(answer) && Number(answer) >= 1 && Number(answer) <= servers.length;
  const number = await ask('Server', { standard: '1', ok: isInList });
  const { id, address } = servers[number - 1];
  return { ...access, server: id, address };
}

async function askLocal({ ask, agrees }) {
  const folder = await ask('Folder of the server', { ok: path.isAbsolute, hint: 'The full path.' });
  const found = await inspect(folder);
  const run = await ask('Command that starts it', { standard: asLine(found?.run ?? USUAL_COMMAND) });

  const needsAgreement = found && !found.eula;
  const eula = !needsAgreement || await agrees('Do you agree to the Minecraft EULA (https://aka.ms/MinecraftEULA)?');
  const address = await ask('Address', { standard: found?.address ?? USUAL_ADDRESS });
  return { host: 'local', folder, run, eula, address };
}

function asLine(command) {
  return command.map(word => /\s/.test(word) ? `"${word}"` : word).join(' ');
}

async function askRcon({ ask }) {
  const address = await ask('Address of the server', { standard: USUAL_ADDRESS });
  const rcon = await ask('Address of RCON', { standard: USUAL_RCON });
  const password = await ask('RCON password', { secret: true });
  const answers = { host: 'rcon', address, rcon, password };

  const isFolderOrNone = answer => answer === '-' || path.isAbsolute(answer);
  const folder = await ask('Folder of the server on this computer, or -', { standard: '-', ok: isFolderOrNone, hint: 'The full path, or -' });
  return folder === '-' ? answers : { ...answers, folder };
}
