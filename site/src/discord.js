import { discordSigned } from './crypto.js';
import { permissionsOf } from './permissions.js';
import { requestAction, Refused } from './actions.js';
import { serverState, readFact } from './facts.js';
import { BOARDS, podium } from './boards.js';
import { ERRORS, progress } from './messages.js';

export const API = 'https://discord.com/api/v10';
const sub = (name, description, options = []) => ({ type: 1, name, description, options });
const anyway = { type: 5, name: 'countdown', description: 'Warn the players and count down 60 seconds', required: false };
// Registered for one Discord server. It needs no server permission; ranks are checked here, on every use.
export const COMMANDS = [{
  name: 'mc', description: 'Minecraft server', type: 1, contexts: [0], options: [
    sub('status', 'Is the server online?'), sub('start', 'Start the server'), sub('stop', 'Stop the server', [anyway]), sub('restart', 'Restart the server', [anyway]),
    sub('players', 'Who is online (only you see the answer)'), sub('address', 'The join address (only you see the answer)'),
    sub('top', 'A leaderboard', [{ type: 3, name: 'board', description: 'Which one', required: false, choices: BOARDS.slice(0, 25).map(([, value, name]) => ({ name, value })) }]),
  ],
}];

const plain = name => String(name).replace(/[\\*_~`|>#@[\]()<:]/g, '\\$&');
const say = (content, hidden = false) => ({ type: 4, data: { content, allowed_mentions: { parse: [] }, ...(hidden ? { flags: 64 } : {}) } });
export const displayName = user => String(user.global_name || user.username || 'Unknown').replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '').trim().slice(0, 64) || 'Unknown';

const STATE = { online: 'The server is online', starting: 'The server is starting.', stopped: 'The server is off.', asleep: 'The server is off.', unknown: "The server's state is unknown right now." };
export const stateLine = s => s.state === 'online'
  ? `${STATE.online}${s.players ? `. ${s.players.online} of ${s.players.max} players` : '. Player count unknown'}.` : STATE[s.state];
const actionText = (action, awake) => `${progress(action, awake)}\nAsked by ${plain(action.actor_name)}.`;

export async function interaction(request, env, now) {
  const body = await request.text();
  if (body.length > 65536 || !await discordSigned(env.DISCORD_PUBLIC_KEY, request.headers.get('x-signature-timestamp'), body, request.headers.get('x-signature-ed25519') || ''))
    return new Response('bad signature', { status: 401 });
  let call;
  try { call = JSON.parse(body); } catch { return new Response('bad request', { status: 400 }); }
  // An old signed request stays valid forever for Discord's scheme, so limit its age here.
  if (Math.abs(now - Number(request.headers.get('x-signature-timestamp')) * 1000) > 5 * 60000) return new Response('too old', { status: 401 });
  if (call?.type === 1) return Response.json({ type: 1 });
  return Response.json(await command(env, now, call));
}

async function command(env, now, call) {
  const user = call?.member?.user, option = call?.data?.options?.[0];
  if (call?.type !== 2 || call.data?.name !== 'mc' || !option || !/^\d{17,20}$/.test(String(user?.id)) || !/^\d{17,20}$/.test(String(call.id))) return say(ERRORS.INVALID_REQUEST, true);
  if (call.guild_id !== env.DISCORD_GUILD_ID || call.channel_id !== env.DISCORD_CHANNEL_ID) return say(`I only answer in <#${env.DISCORD_CHANNEL_ID}>.`, true);
  // The bot knows a Discord account; ranks belong to the site account it is connected to.
  const known = await env.DB.prepare("SELECT person FROM identities WHERE provider = 'discord' AND subject = ?").bind(user.id).first();
  const actor = { id: known?.person ?? 'discord:' + user.id, name: displayName(user) }, args = Object.fromEntries((option.options || []).map(o => [o.name, o.value]));
  const server = await serverState(env, now);
  switch (option.name) {
    case 'status': return say(stateLine(server));
    case 'players': case 'address': {
      const held = await permissionsOf(env, actor.id);
      if (option.name === 'address') return !held.has('address.view') ? say(ERRORS.NOT_ALLOWED, true) : say(env.JOIN_ADDRESS ? `\`${env.JOIN_ADDRESS}\`` : 'The join address is not set yet.', true);
      return say(server.state !== 'online' || !server.players ? stateLine(server) : server.names.length ? `Online now: ${server.names.map(plain).join(', ')}` : 'Nobody is online.', true);
    }
    case 'top': {
      const board = BOARDS.find(b => b[1] === (args.board ?? 'playHours')), fact = await readFact(env, 'boards');
      if (!board) return say(ERRORS.INVALID_REQUEST, true);
      if (!fact) return say('No leaderboard has arrived yet.');
      const top = podium(fact.value.players, board[1]);
      return say(`**${board[2]}**\n${top.length ? top.map(p => `${p.place}. ${plain(p.name)}: ${p.value.toLocaleString('en-US')} ${board[3]}`).join('\n') : 'Nobody yet.'}\nFrom <t:${Math.floor(fact.observed / 1000)}:R>.`);
    }
    case 'start': case 'stop': case 'restart': {
      try {
        const action = await requestAction(env, now, { id: 'discord:' + call.id, kind: option.name, actor, via: 'discord', confirmed: args.countdown === true,
          replyToken: /^[\w.-]{10,400}$/.test(String(call.token)) ? call.token : null });
        const text = actionText(action, server.host === 'awake');
        await env.DB.prepare('UPDATE actions SET reply_text = ? WHERE id = ?').bind(text, action.id).run();
        return say(text);
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        return say(error.code === 'CONFIRM_PLAYERS' ? `${server.players ? `${server.players.online} playing now` : 'The player count is unknown'}. To warn them and count down 60 seconds, use \`/mc ${option.name} countdown:True\`.` : ERRORS[error.code], true);
      }
    }
    default: return say(ERRORS.INVALID_REQUEST, true);
  }
}

/** Update the bot's original answer. Discord allows this for 15 minutes; failing is harmless, the site still shows the result. */
export async function notify(env, now) {
  const { results } = await env.DB.prepare('SELECT * FROM actions WHERE reply_token IS NOT NULL').all();
  const awake = (await serverState(env, now)).host === 'awake';
  for (const action of results) {
    const text = actionText(action, awake), final = action.active === null;
    // Claim the change first, so two simultaneous requests do not both send it.
    const claimed = await env.DB.prepare(`UPDATE actions SET reply_text = ?2, reply_token = CASE WHEN ?3 THEN NULL ELSE reply_token END
      WHERE id = ?1 AND reply_token IS NOT NULL AND (reply_text IS NULL OR reply_text <> ?2 OR ?3) RETURNING id`).bind(action.id, text, final ? 1 : 0).first();
    if (!claimed || (final && action.reply_text === text)) continue;
    try {
      const r = await fetch(`${env.DISCORD_API || API}/webhooks/${env.DISCORD_CLIENT_ID}/${action.reply_token}/messages/@original`,
        { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: text, allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(5000) });
      if (!r.ok) console.warn('Discord update refused', r.status);   // never log the URL: it holds the token
    } catch { console.warn('Discord update failed'); }
  }
}
