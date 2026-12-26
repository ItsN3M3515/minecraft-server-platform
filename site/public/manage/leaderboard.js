// The leaderboard page: facts about the world, and podiums that open into the full ranking.
import { head } from '../skins.js';
import { BOARDS, BOARD_GROUPS, dailyBoards, isKnown, ranked, topThree } from './boards.js';
import { esc, number } from './format.js';
import { fact, failure, heading, loading, note } from './parts.js';
import { readPage } from './reading.js';

export function createLeaderboard({ connection, screen }) {
  const state = { data: null, error: null, showsAll: false };
  const openBoards = new Set();

  function view() {
    if (state.error && !state.data) return failure(state.error, 'leaderboard-retry');
    if (!state.data) return loading('Reading player stats…');

    const { showsAll } = state;
    const { players, facts } = state.data;
    const title = showsAll ? 'All leaderboards' : "Today's leaderboards";
    const tag = connection.tag(showsAll ? `${BOARDS.length} BOARDS` : 'CHANGES DAILY', state);
    const otherView = showsAll ? "Show today's six" : `Show all ${BOARDS.length}`;
    const factsHeading = heading('Server facts', connection.tag('LIVE · THIS WORLD', state));
    const switchButton = `<button class="mc-button" data-do="leaderboard-all">${otherView}</button>`;
    return `<section class="panel">${factsHeading}${serverFacts(facts)}</section>
      <section class="panel leaderboard-panel">${heading(title, tag)}
      ${players.length ? '' : note('No stats in this world.')}
      ${showsAll ? allBoards() : boardList(dailyBoards(players))}<div class="editor-bar">${switchButton}</div></section>`;
  }

  function allBoards() {
    return BOARD_GROUPS.map(group => {
      const boards = BOARDS.filter(board => board.group === group);
      return `<h3 class="board-group">${group}</h3>${boardList(boards)}`;
    }).join('');
  }

  function boardList(boards) {
    return `<div class="boards">${boards.map(boardView).join('')}</div>`;
  }

  function boardView(board) {
    const { key, title } = board;
    const { players } = state.data;
    const winners = podium(board, players);
    if (!players.length) return `<article class="board"><h3>${title}</h3>${winners}</article>`;

    const isOpen = openBoards.has(key);
    const button = `<button type="button" class="board-toggle" id="board-${key}" data-board="${key}"`
      + ` aria-expanded="${isOpen}"${isOpen ? ` aria-controls="ranking-${key}"` : ''}>${title}</button>`;
    return `<article class="board ${isOpen ? 'open' : ''}"><div class="board-top"><h3>${button}</h3>${winners}</div>`
      + `${isOpen ? ranking(board, players) : ''}</article>`;
  }

  function read() {
    return readPage('leaderboard', state, { connection, screen });
  }

  function onClick({ board, do: action }) {
    if (board) {
      toggleBoard(board);
    } else if (action === 'leaderboard-retry') {
      read();
    } else if (action === 'leaderboard-all') {
      state.showsAll = !state.showsAll;
      screen.draw();
    }
  }

  function toggleBoard(key) {
    if (openBoards.has(key)) openBoards.delete(key);
    else openBoards.add(key);
    screen.draw();
  }

  return { state, view, open: read, onClick };
}

// A fact an older reader does not send yet stays unknown (?), never 0.
function serverFacts(facts) {
  const worldAge = facts.worldDays == null ? '?' : `${number(facts.worldDays)} in-game days`;
  return [
    '<dl class="server-facts">',
    fact('World age', worldAge),
    fact('Players with stats', number(facts.players)),
    fact('Deaths, everyone', number(facts.deaths)),
    fact('Blocks mined', number(facts.blocksMined)),
    fact('Hours played, everyone', number(facts.playHours)),
    fact('Distance travelled', `${number(facts.travelKm)} km`),
    fact('Top killer', mobText(facts.topKiller)),
    fact('Mobs killed, everyone', countText(facts.mobKills)),
    fact('Most hunted mob', mobText(facts.mostHunted)),
    fact('Diamonds mined, everyone', countText(facts.diamonds)),
    fact('Items crafted, everyone', countText(facts.itemsCrafted)),
    fact('Hearts lost, everyone', countText(facts.heartsLost)),
    '</dl>',
  ].join('');
}

function mobText(reading) {
  if (!reading) return '-';
  const { mob, count } = reading;
  return `${esc(mob[0].toUpperCase() + mob.slice(1))} (${number(count)})`;
}

function countText(value) {
  return isKnown(value) ? number(value) : '?';
}

function podium({ key, unit }, players) {
  const [first, second, third] = topThree(key, players);
  if (!first) return '<p class="text-muted board-empty">Nobody yet.</p>';

  const step = (player, place) => `<div class="podium-step place-${place}">${podiumPlayer(player, key, unit)}`
    + `<div class="podium-block"><b>${place}</b></div></div>`;
  return `<div class="podium">${step(second, 2)}${step(first, 1)}${step(third, 3)}</div>`;
}

function podiumPlayer(player, key, unit) {
  if (!player) return '<span class="slot"></span><strong>-</strong><small>&nbsp;</small>';
  return `<span class="slot">${head(player.name)}</span><strong>${esc(player.name)}</strong>`
    + `<small>${number(player[key])} ${unit}</small>`;
}

// Zero has no place; a value the reader did not send is unknown (?), never 0.
function ranking({ key, unit }, players) {
  const rows = ranked(key, players).map((player, index) => {
    const value = player[key];
    const hasPlace = value > 0;
    return `<li${hasPlace ? '' : ' class="none"'}><b>${hasPlace ? index + 1 : '-'}</b>`
      + `<span class="slot">${head(player.name)}</span><strong>${esc(player.name)}</strong>`
      + `<span>${isKnown(value) ? `${number(value)} ${unit}` : '?'}</span></li>`;
  });
  return `<ol class="board-ranking" id="ranking-${key}">${rows.join('')}</ol>`;
}
