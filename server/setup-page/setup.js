// The setup page: asks where the server runs, finds servers to choose from, and saves the answers.
// server/wizard.mjs answers the requests to /setup/.

const ANSWERS = ['folder', 'memory', 'run', 'panel', 'key', 'server', 'address', 'rcon', 'password', 'name', 'join', 'origin', 'username', 'password2'];
const SAVED_SERVER_ANSWERS = ['folder', 'run', 'panel', 'address', 'rcon'];
const NO_SERVERS = [['', 'None yet']];
const LONGEST_NAME = 40;
const LONGEST_START = 60_000;
const TIME_BETWEEN_LOOKS = 700;

const $ = id => document.getElementById(id);
const form = $('form');
const note = $('note');
let reachable = [];   // the servers the key can reach: { id, name, address }
let hasLookedForFolders = false;

const about = await ask('/setup/state').catch(error => {
  showProblem(error);
  throw error;
});
fillForm();
listen();
showQuestions();

// ---- The form ----

function fillForm() {
  setOptions($('memory'), about.memory.choices.map(size => [size, `${size} GB`]));
  $('memory').value = about.memory.usual;
  $('folder').placeholder = about.windows ? 'C:\\Users\\me\\Desktop\\server' : '/home/me/server';
  $('owner').hidden = about.owned;
  setOptions($('server'), NO_SERVERS);
  if (about.settings) fillSaved(about.settings);
}

function fillSaved({ server, name, join, origin }) {
  $('name').value = name;
  $('join').value = join ?? '';
  $('origin').value = origin ?? '';
  $('more').open = Boolean(origin);

  form.querySelector(`[name=host][value=${server.host}]`).checked = true;
  for (const id of SAVED_SERVER_ANSWERS) {
    if (server[id]) $(id).value = server[id];
  }
  if (server.host === 'rcon') {
    // Its folder is another question on the page: only for the files.
    $('files').value = server.folder ?? '';
    $('folder').value = '';
  }
  if (server.server) setOptions($('server'), [[server.server, server.server]]);
}

function listen() {
  form.addEventListener('change', event => {
    if (event.target.name === 'host') changeHost();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    void save(false);
  });
  $('anyway').addEventListener('click', () => void save(true));

  // A start command belongs to the folder and memory it was made for.
  $('folder').addEventListener('input', forgetStartCommand);
  $('memory').addEventListener('change', forgetStartCommand);

  $('server').addEventListener('change', useReachable);
  $('list').addEventListener('click', listReachable);
  $('key').addEventListener('change', () => {
    if ($('key').value) void listReachable();
  });
}

function changeHost() {
  clearProblem();
  reachable = [];
  showQuestions();
  const isSavedHost = chosenHost() === about.settings?.server.host;
  if (!isSavedHost) setOptions($('server'), NO_SERVERS);
}

function forgetStartCommand() {
  $('run').value = '';
}

/** Only the questions that belong to the chosen host. */
function showQuestions() {
  const host = chosenHost();
  const hasSavedSecret = Boolean(about.settings?.saved) && about.settings.server.host === host;
  for (const element of form.querySelectorAll('[data-host]')) {
    element.hidden = !element.dataset.host.split(' ').includes(host);
  }
  for (const element of form.querySelectorAll('.setup-saved')) element.hidden = !hasSavedSecret;

  if (host === 'local' && !hasLookedForFolders) {
    hasLookedForFolders = true;
    void findFolders();
  }
}

function chosenHost() {
  return new FormData(form).get('host') ?? '';
}

// ---- Servers to choose from ----

async function findFolders() {
  const select = $('found');
  setOptions(select, [['', 'Looking…']]);
  select.disabled = true;

  const { servers } = await ask('/setup/found').catch(() => ({ servers: [] }));
  const choices = servers.map(({ name, folder }, index) => [index, `${name} (${folder})`]);
  setOptions(select, [['', servers.length ? 'Choose' : 'None found'], ...choices]);
  select.disabled = !servers.length;
  select.onchange = () => useFolder(servers[select.value]);

  if (servers.length === 1 && !$('folder').value) {
    select.value = '0';
    useFolder(servers[0]);
  }
}

function useFolder(server) {
  if (!server) return;
  $('folder').value = server.folder;
  forgetStartCommand();
  $('eula-field').hidden = server.eula;
  suggestName(server.name);
}

async function listReachable() {
  clearProblem();
  $('list').disabled = true;
  try {
    const answer = await ask('/setup/servers', { host: chosenHost(), panel: $('panel').value, key: $('key').value });
    reachable = answer.servers;
    if (!reachable.length) throw { field: 'key', message: 'This key has no servers.' };
    setOptions($('server'), reachable.map(({ id, name }) => [id, name || id]));
    useReachable();
  } catch (error) {
    showProblem(error);
  } finally {
    $('list').disabled = false;
  }
}

function useReachable() {
  const server = reachable.find(({ id }) => id === $('server').value);
  if (!server) return;
  suggestName(server.name);
  if (!$('join').value) $('join').value = server.address;
}

function suggestName(name) {
  if (!$('name').value) $('name').value = name.slice(0, LONGEST_NAME);
}

function setOptions(select, choices) {
  select.replaceChildren(...choices.map(([value, text]) => new Option(text, value)));
}

// ---- Saving ----

async function save(anyway) {
  clearProblem();
  const isSamePassword = $('password2').value === $('again').value;
  if (!about.owned && !isSamePassword) return showProblem({ field: 'again', message: 'The two passwords are not the same.' });

  const buttons = [$('save'), $('anyway')];
  for (const button of buttons) button.disabled = true;
  tell('Checking…', true);
  try {
    const { elsewhere } = await ask('/setup/save', { ...readAnswers(), anyway });
    for (const element of [...form.querySelectorAll('section'), ...buttons]) element.hidden = true;
    if (elsewhere) return offerWebsite();
    tell('Saved. Opening the website…', true);
    void openWebsite();
  } catch (error) {
    showProblem(error);
  } finally {
    for (const button of buttons) button.disabled = false;
  }
}

function readAnswers() {
  const host = chosenHost();
  // A hidden question has no answer.
  const asked = ANSWERS.filter(id => !$(id).closest('[hidden]'));
  const answers = Object.fromEntries(asked.map(id => [id, $(id).value]));
  if (host === 'rcon') answers.folder = $('files').value;
  if (host === 'pterodactyl') answers.address = rentedAddress(answers.server);
  return { ...answers, host, eula: $('eula').checked };
}

/** The panel says the address; without a new list, the saved one stays. */
function rentedAddress(serverId) {
  const listed = reachable.find(({ id }) => id === serverId)?.address;
  const saved = about.settings?.server;
  return listed || (saved?.host === 'pterodactyl' && saved.address) || '';
}

function offerWebsite() {
  tell('Saved. Minecraft is already running outside the website. Stop it once, then start it on the website.', true);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'mc-button primary';
  button.textContent = 'Open the website';
  button.onclick = () => {
    button.disabled = true;
    void openWebsite();
  };
  form.append(button);
}

/** The real website starts at this same address. */
async function openWebsite() {
  const end = Date.now() + LONGEST_START;
  while (Date.now() < end) {
    await new Promise(resolve => setTimeout(resolve, TIME_BETWEEN_LOOKS));
    const state = await fetch('/api/state').then(response => response.json()).catch(() => null);
    if (state?.server) return location.replace('/');
  }
  tell('The website did not start. The setup window says why.');
}

// ---- Requests and problems ----

/** With a value it is sent; without one the page only asks. Throws { field?, message, skippable? }. */
async function ask(path, value) {
  const sending = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) };
  const answer = await fetch(path, value ? sending : {}).catch(() => {
    throw { message: 'The setup window was closed. Start it again.' };
  });
  const body = await answer.json().catch(() => ({ message: 'Start the setup again.' }));
  if (!answer.ok) throw body;
  return body;
}

function showProblem({ field, message, skippable }) {
  tell(message ?? 'Something went wrong.');
  $('anyway').hidden = !skippable;
  if (field === 'eula') $('eula-field').hidden = false;

  const input = field && $(field === 'folder' && chosenHost() === 'rcon' ? 'files' : field);
  if (!input) return note.scrollIntoView({ block: 'center' });
  input.closest('details')?.setAttribute('open', '');
  input.setAttribute('aria-invalid', 'true');
  input.setAttribute('aria-describedby', 'note');
  input.focus();
}

function clearProblem() {
  tell('');
  $('anyway').hidden = true;
  for (const input of form.querySelectorAll('[aria-invalid]')) {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
}

function tell(text, isGood = false) {
  note.textContent = text;
  note.hidden = !text;
  note.classList.toggle('good', isGood);
}
