// The Overview page below its title: vital signs, the world's progress or totals, and the last line of news.
import { metric } from '../model.js';
import { site } from '../identity.js';
import { count, esc, hint, icon, routeLink } from './html.js';
import { currentState, exampleMode, friends, readings, worldTitle } from './state.js';
import { vitals } from './vitals.js';

export function overview(state) {
  return friends ? friendsOverview(state) : ownerOverview(state);
}

function ownerOverview(state) {
  const isGenerating = currentState().id === 'generating' || (exampleMode && readings.scenario === 'generating');
  const isKnown = state.progress !== null;
  return `${vitals(state)}
    <div class="overview-grid">
      <section class="panel world-panel">${generationHeading(isGenerating)}
        <div class="world-body">${chunkMapLink(state, isKnown)}
        <div class="world-content">${isKnown ? '' : '<strong class="world-line">Status unknown</strong>'}
          ${progressLabel(state, { isKnown, isGenerating })}
          ${progressBar(state, isKnown)}
          ${hint(state)}
          <div class="dimensions">${dimensionsProgress(state)}</div>
        </div></div></section>
    </div>
    ${ownerNews(state)}`;
}

function generationHeading(isGenerating) {
  const title = isGenerating ? 'World generation' : 'World map';
  const source = exampleMode ? 'EXAMPLE DATA' : 'PRE-GENERATION';
  return `<div class="panel-heading"><h2>${title}</h2><span class="text-muted">${source}</span></div>`;
}

function chunkMapLink(state, isKnown) {
  const label = isKnown ? `Example map of generated chunks, ${state.progress}% complete` : 'Chunk map unavailable';
  return [
    `<a class="map-stage" href="${routeLink('map')}" aria-label="Explore the server world in 3D">`,
    `<div class="map-slab"><canvas id="chunk-map" width="246" height="246" role="img" aria-label="${label}"></canvas>`,
    '<i class="slab a"></i><i class="slab b"></i></div>',
    `<span class="map-open-label">Explore in 3D ${icon('arrow')}</span></a>`,
  ].join('');
}

function progressLabel(state, { isKnown, isGenerating }) {
  const text = progressText({ isKnown, isGenerating });
  return `<div class="progress-label"><span>${text}</span><strong>${metric(state.progress, '%')}</strong></div>`;
}

function progressText({ isKnown, isGenerating }) {
  if (!isKnown) return 'No generation reading';
  if (isGenerating) return 'Overworld generation';
  return exampleMode ? 'Example world preparation' : 'Overworld preparation';
}

function progressBar({ progress }, isKnown) {
  if (!isKnown) return '<div class="xp unknown"></div>';
  const label = `${exampleMode ? 'Example' : 'Reported'} overworld generation`;
  return `<progress class="xp" value="${progress}" max="100" aria-label="${label}">${progress}%</progress>`;
}

function dimensionsProgress(state) {
  return [
    portal('Overworld', 'overworld', dimensionProgress(state, 'overworld')),
    portal('Nether', 'nether', dimensionProgress(state, 'nether')),
    portal('The End', 'end', dimensionProgress(state, 'end')),
  ].join('');
}

function dimensionProgress(state, dimension) {
  return exampleMode ? exampleProgress(state, dimension) : reportedProgress(state.generation?.[dimension]);
}

function exampleProgress({ progress }, dimension) {
  if (progress === null) return 'Unknown';
  return dimension === 'overworld' ? `${progress}%` : 'Prepared';
}

function reportedProgress(report) {
  if (report?.state === 'complete') return 'Complete';
  return report?.percent != null ? `${report.percent}%` : 'Unknown';
}

function portal(name, cls, text) {
  return `<div class="portal ${cls}"><span class="portal-tile"></span><span>${name}<small>${text}</small></span></div>`;
}

function ownerNews(state) {
  return news(newsText(state), link('console', 'View console'));
}

function friendsOverview(state) {
  return `${vitals(state)}
    <div class="overview-grid">
      <section class="panel world-panel">${factsHeading()}
        <div class="world-body friends-world"><dl class="server-facts world-facts">${worldFacts(readings.facts)}</dl>
          <a class="mc-button" href="${routeLink('leaderboard')}">${icon('cup')} See the leaderboards ${icon('arrow')}</a>
          ${site.map ? mapButton() : ''}
          ${hint(state)}
        </div></section>
    </div>
    ${friendsNews(state)}`;
}

function mapButton() {
  return `<a class="mc-button" href="${routeLink('map')}">${icon('grass')} Explore in 3D ${icon('arrow')}</a>`;
}

function factsHeading() {
  const source = exampleMode ? 'EXAMPLE DATA' : 'HOST REPORT';
  return `<div class="panel-heading"><h2>This world</h2><span class="text-muted">${source}</span></div>`;
}

function worldFacts(facts) {
  if (!facts) return fact('Facts', 'Not reported yet');
  const { topKiller, mostHunted } = facts;
  return [
    fact('Blocks mined', count(facts.blocksMined)),
    fact('Mobs defeated', count(facts.mobKills)),
    fact('Diamonds found', count(facts.diamonds)),
    fact('Items crafted', count(facts.itemsCrafted)),
    fact('Most dangerous mob', topKiller ? `${esc(topKiller.mob)} · ${count(topKiller.count)} deaths` : '?'),
    fact('Most hunted', mostHunted ? `${esc(mostHunted.mob)} · ${count(mostHunted.count)}` : '?'),
  ].join('');
}

function fact(label, value) {
  return `<div><dt>${label}</dt><dd>${value}</dd></div>`;
}

function friendsNews(state) {
  const done = friends.recentAction();
  const text = `${newsText(state)}${done ? ` · ${esc(done.text)}` : ''}`;
  const more = friends.visible('console') ? link('console', 'View console') : link('leaderboard', 'Leaderboards');
  return news(text, more);
}

function newsText(state) {
  return `${state.label} · ${worldTitle()}${exampleMode ? ' · example' : ''}`;
}

function news(text, more) {
  const line = `<span><b>&lt;Server&gt;</b> ${text}</span>`;
  return `<section class="chat-log" aria-label="At a glance">${line}${more}</section>`;
}

function link(section, text) {
  return `<a href="${routeLink(section)}">${text} ${icon('arrow')}</a>`;
}
