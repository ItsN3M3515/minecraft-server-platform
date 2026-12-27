// The /mc bot. Discord sends each command as a signed request; there is no bot process.
import { discordSigned } from './crypto.js';
import { permissionsOf } from './permissions.js';
import { requestAction } from './actions.js';
import { Refused } from './refused.js';
import { withoutHiddenCharacters } from './input.js';
import { serverState, readFact } from './facts.js';
import { BOARDS, podium } from './boards.js';
import { ERRORS, progress } from './messages.js';

export const API = 'https://discord.com/api/v10';

// Discord's own numbers for what is sent and asked.
const PING = 1;
const COMMAND = 2;
const MESSAGE = 4;
const ONLY_FOR_THE_ASKER = 64;
const SUBCOMMAND = 1;
const TEXT = 3;
const YES_OR_NO = 5;
const MOST_CHOICES = 25;

const LONGEST_REQUEST = 65536;
const OLDEST_REQUEST = 5 * 60000;
const DISCORD_ID = /^\d{17,20}$/;
const REPLY_TOKEN = /^[\w.-]{10,400}$/;
const DEFAULT_BOARD = 'playHours';

const subcommand = (name, description, options = []) => ({ type: SUBCOMMAND, name, description, options });
const countdown = { type: YES_OR_NO, name: 'countdown', description: 'Warn the players and count down 60 seconds', required: false };
const board = {
  type: TEXT,
  name: 'board',
  description: 'Which one',
  required: false,
  choices: BOARDS.slice(0, MOST_CHOICES).map(([, value, name]) => ({ name, value })),
};

// Registered for one Discord server. It needs no server permission; ranks are checked here, on every use.
export const COMMANDS = [{
  name: 'mc',
  description: 'Minecraft server',
  type: 1,
  contexts: [0],
  options: [
    subcommand('status', 'Is the server online?'),
    subcommand('start', 'Start the server'),
    subcommand('stop', 'Stop the server', [countdown]),
    subcommand('restart', 'Restart the server', [countdown]),
    subcommand('players', 'Who is online (only you see the answer)'),
    subcommand('address', 'The join address (only you see the answer)'),
    subcommand('top', 'A leaderboard', [board]),
  ],
}];

const ANSWERS = {
  status: ({ server }) => say(stateLine(server)),
  players: sayPlayers,
  address: sayAddress,
  top: sayBoard,
  start: act,
  stop: act,
  restart: act,
};

export async function interaction(request, env, now) {
  const timestamp = request.headers.get('x-signature-timestamp');
  const signature = request.headers.get('x-signature-ed25519') || '';
  const body = await request.text();
  const isSigned = body.length <= LONGEST_REQUEST && await discordSigned(env.DISCORD_PUBLIC_KEY, timestamp, body, signature);
  if (!isSigned) return new Response('bad signature', { status: 401 });

  let call;
  try {
    call = JSON.parse(body);
  } catch {
    return new Response('bad request', { status: 400 });
  }
  // An old signed request stays valid forever for Discord's scheme, so limit its age here.
  if (Math.abs(now - Number(timestamp) * 1000) > OLDEST_REQUEST) return new Response('too old', { status: 401 });
  if (call?.type === PING) return Response.json({ type: PING });
  return Response.json(await answerCommand(env, now, call));
}

async function answerCommand(env, now, call) {
  const user = call?.member?.user;
  const option = call?.data?.options?.[0];
  const isCommand = call?.type === COMMAND && call.data?.name === 'mc' && option;
  const isKnown = isCommand && typeof option.name === 'string' && Object.hasOwn(ANSWERS, option.name);
  const hasIds = DISCORD_ID.test(String(user?.id)) && DISCORD_ID.test(String(call?.id));
  if (!isCommand || !hasIds) return whisper(ERRORS.INVALID_REQUEST);

  const isOurChannel = call.guild_id === env.DISCORD_GUILD_ID && call.channel_id === env.DISCORD_CHANNEL_ID;
  if (!isOurChannel) return whisper(`I only answer in <#${env.DISCORD_CHANNEL_ID}>.`);
  if (!isKnown) return whisper(ERRORS.INVALID_REQUEST);

  return ANSWERS[option.name]({
    env,
    now,
    call,
    kind: option.name,
    asked: Object.fromEntries((option.options || []).map(({ name, value }) => [name, value])),
    actor: await actorOf(env, user),
    server: await serverState(env, now),
  });
}

/** The bot knows a Discord account; ranks belong to the site account it is connected to. */
async function actorOf(env, user) {
  const known = await env.DB.prepare("SELECT person FROM identities WHERE provider = 'discord' AND subject = ?").bind(user.id).first();
  return { id: known?.person ?? 'discord:' + user.id, name: displayName(user) };
}

export function displayName(user) {
  const name = String(user.global_name || user.username || 'Unknown');
  return withoutHiddenCharacters(name).trim().slice(0, 64) || 'Unknown';
}

// --- The answers ---

function sayPlayers({ server }) {
  if (server.state !== 'online' || !server.players) return whisper(stateLine(server));
  if (!server.names.length) return whisper('Nobody is online.');
  return whisper(`Online now: ${server.names.map(plain).join(', ')}`);
}

async function sayAddress({ env, actor }) {
  const held = await permissionsOf(env, actor.id);
  if (!held.has('address.view')) return whisper(ERRORS.NOT_ALLOWED);
  return whisper(env.JOIN_ADDRESS ? `\`${env.JOIN_ADDRESS}\`` : 'The join address is not set yet.');
}

async function sayBoard({ env, asked }) {
  const chosen = BOARDS.find(([, key]) => key === (asked.board ?? DEFAULT_BOARD));
  if (!chosen) return whisper(ERRORS.INVALID_REQUEST);
  const fact = await readFact(env, 'boards');
  if (!fact) return say('No leaderboard has arrived yet.');

  const [, key, title, unit] = chosen;
  const lines = podium(fact.value.players, key)
    .map(({ place, name, value }) => `${place}. ${plain(name)}: ${value.toLocaleString('en-US')} ${unit}`);
  const reported = `From <t:${Math.floor(fact.observed / 1000)}:R>.`;
  return say([`**${title}**`, ...(lines.length ? lines : ['Nobody yet.']), reported].join('\n'));
}

/** Start, stop or restart. */
async function act({ env, now, call, kind, asked, actor, server }) {
  const hasToken = REPLY_TOKEN.test(String(call.token));
  try {
    const action = await requestAction(env, now, {
      id: 'discord:' + call.id,
      kind,
      actor,
      via: 'discord',
      confirmed: asked.countdown === true,
      replyToken: hasToken ? call.token : null,
    });
    const text = actionText(action, server.host === 'awake');
    await env.DB.prepare('UPDATE actions SET reply_text = ? WHERE id = ?').bind(text, action.id).run();
    return say(text);
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    return whisper(error.code === 'CONFIRM_PLAYERS' ? askForCountdown(kind, server) : ERRORS[error.code]);
  }
}

function askForCountdown(kind, server) {
  const playing = server.players ? `${server.players.online} playing now` : 'The player count is unknown';
  return `${playing}. To warn them and count down 60 seconds, use \`/mc ${kind} countdown:True\`.`;
}

const STATE = {
  starting: 'The server is starting.',
  stopped: 'The server is off.',
  asleep: 'The server is off.',
  unknown: "The server's state is unknown right now.",
};

function stateLine(server) {
  if (server.state !== 'online') return STATE[server.state];
  const { players } = server;
  return `The server is online. ${players ? `${players.online} of ${players.max} players` : 'Player count unknown'}.`;
}

const actionText = (action, isAwake) => `${progress(action, isAwake)}\nAsked by ${plain(action.actor_name)}.`;

// Names come from people, so nothing in one may format the message or mention anybody.
const plain = name => String(name).replace(/[\\*_~`|>#@[\]()<:]/g, '\\$&');
const NO_MENTIONS = { parse: [] };

const say = content => ({ type: MESSAGE, data: { content, allowed_mentions: NO_MENTIONS } });
const whisper = content => ({ type: MESSAGE, data: { content, allowed_mentions: NO_MENTIONS, flags: ONLY_FOR_THE_ASKER } });

// --- Keeping an answer up to date ---

/** Update the bot's original answer. Discord allows this for 15 minutes; failing is harmless, the site still shows the result. */
export async function notify(env, now) {
  const { results } = await env.DB.prepare('SELECT * FROM actions WHERE reply_token IS NOT NULL').all();
  const { host } = await serverState(env, now);
  for (const action of results) {
    const text = actionText(action, host === 'awake');
    if (await claimUpdate(env, action, text)) await updateAnswer(env, action, text);
  }
}

/** Claims the change first, so two simultaneous requests do not both send it. Gives whether there is one to send. */
async function claimUpdate(env, action, text) {
  const isFinal = action.active === null;
  const claimed = await env.DB.prepare(`UPDATE actions SET reply_text = ?2, reply_token = CASE WHEN ?3 THEN NULL ELSE reply_token END
      WHERE id = ?1 AND reply_token IS NOT NULL AND (reply_text IS NULL OR reply_text <> ?2 OR ?3) RETURNING id`)
    .bind(action.id, text, isFinal ? 1 : 0).first();
  return claimed && action.reply_text !== text;
}

async function updateAnswer(env, action, text) {
  const address = `${env.DISCORD_API || API}/webhooks/${env.DISCORD_CLIENT_ID}/${action.reply_token}/messages/@original`;
  try {
    const answer = await fetch(address, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ content: text, allowed_mentions: NO_MENTIONS }),
      signal: AbortSignal.timeout(5000),
    });
    if (!answer.ok) console.warn('Discord update refused', answer.status);   // never log the URL: it holds the token
  } catch {
    console.warn('Discord update failed');
  }
}
