// The servers a key can reach at a host: [{ id, name, address }].
import { apiAddress, call, json } from './hosts/http.mjs';

const EXAROTON = 'https://api.exaroton.com/v1';
const PTERODACTYL_ANSWER = 'Application/vnd.pterodactyl.v1+json';
const MOST_PAGES = 10;

export function serversOf({ host, key, panel, api = EXAROTON }) {
  return host === 'exaroton' ? exarotonServers(api, key) : pterodactylServers(panel, key);
}

async function exarotonServers(api, key) {
  const answer = json(await call(`${apiAddress(api)}/servers/`, { key }));
  return listIn(answer).map(server => ({
    id: shortText(server?.id),
    name: shortText(server?.name),
    address: shortText(server?.address),
  }));
}

async function pterodactylServers(panel, key) {
  const found = [];
  let pages = 1;
  for (let page = 1; page <= Math.min(pages, MOST_PAGES); page++) {
    const answer = json(await call(`${apiAddress(panel)}/api/client?page=${page}`, { key, headers: { Accept: PTERODACTYL_ANSWER } }));
    pages = Number(answer?.meta?.pagination?.total_pages) || 1;
    for (const { attributes } of listIn(answer)) {
      found.push({ id: shortText(attributes?.identifier), name: shortText(attributes?.name), address: addressOf(attributes) });
    }
  }
  return found;
}

/** The address marked as the usual one, or the first. */
function addressOf(server) {
  const allocations = (server?.relationships?.allocations?.data ?? []).map(entry => entry.attributes);
  const chosen = allocations.find(allocation => allocation?.is_default) ?? allocations[0];
  if (!chosen) return '';
  const name = shortText(chosen.ip_alias) || shortText(chosen.ip);
  return `${name}:${Number(chosen.port)}`;
}

function listIn(answer) {
  return Array.isArray(answer?.data) ? answer.data : [];
}

function shortText(value) {
  return typeof value === 'string' ? value.slice(0, 100) : '';
}
