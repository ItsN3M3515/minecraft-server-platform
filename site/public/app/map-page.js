// The World map page: the real map of one dimension, in a frame.
import { dimensions, mapViewerURL } from '../map-config.js';
import { icon, LEGAL, routeLink } from './html.js';
import { currentState, exampleMode, friends, worldTitle } from './state.js';

export function mapPage(route) {
  const selected = dimensionOf(route);
  const links = dimensions.map(item => dimensionLink(item, selected)).join('');
  return `<section class="world-explorer" aria-label="3D server world map">
    ${heading()}
    <nav class="map-dimensions" aria-label="Map dimension">${links}</nav>
    <div class="world-map-viewport" data-dimension="${selected.id}">${mapFrame(selected) || noMap(selected)}</div>
    ${mapCaption(route)}<p class="legal map-legal">${LEGAL}</p>
  </section>`;
}

function dimensionOf(route) {
  return dimensions.find(item => item.id === route.dimension);
}

function heading() {
  return [
    '<div class="map-page-heading"><div>',
    `<p class="eyebrow">${worldTitle().toUpperCase()} / EXPLORE</p><h1 class="mc-title">World map</h1></div>`,
    `<a class="mc-button" href="${routeLink('overview')}">Back to overview ${icon('arrow')}</a></div>`,
  ].join('');
}

function dimensionLink({ id, name }, selected) {
  const isSelected = selected.id === id;
  return [
    `<a class="portal ${id} ${isSelected ? 'selected' : ''}" href="${routeLink('map')}/${id}" `,
    `${isSelected ? 'aria-current="page"' : ''}>`,
    `<span class="portal-tile" aria-hidden="true"></span>${name}</a>`,
  ].join('');
}

function mapFrame(selected) {
  const viewer = mapViewerURL(selected.id, friends && { origin: friends.mapOrigin() });
  if (!viewer) return '';
  return [
    `<iframe class="world-map-frame" src="${viewer}" title="${selected.name} - server world in 3D" `,
    'sandbox="allow-scripts allow-same-origin" allow="fullscreen"></iframe>',
  ].join('');
}

function noMap(selected) {
  const picture = icon('grass', 'map-empty-icon');
  return `<div class="map-unavailable" role="status">${picture}<h2>${whyNoMap(selected)}</h2></div>`;
}

function whyNoMap(selected) {
  if (!friends || friends.mapOrigin()) return `No ${selected.name} map yet`;
  if (exampleMode) return 'Example: no map';
  return friends.ready() ? 'The map is not connected yet' : 'Loading map';
}

// The map is served from the saved files on the host, so it also works while the
// server is off; say which one the owner is seeing.
export function mapCaption(route) {
  return `<p class="map-caption">${worldTitle()} · ${dimensionOf(route).name}${mapAge()}</p>`;
}

function mapAge() {
  if (exampleMode) return '';
  const { id } = currentState();
  if (['running', 'generating'].includes(id)) return ' · Live';
  return id === 'stopped' ? ' · Saved map, server off' : ' · Saved map';
}
