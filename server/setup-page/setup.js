const $ = id => document.getElementById(id), form = $('form'), note = $('note');
const VALUES = ['folder', 'memory', 'run', 'panel', 'key', 'server', 'address', 'rcon', 'password', 'name', 'join', 'origin', 'username', 'password2'];
const NONE = [['', 'None yet']];
let about = null, listed = [], looked = false;
const host = () => new FormData(form).get('host') ?? '';

async function ask(path, value) {
  let answer;
  try { answer = await fetch(path, value ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) } : {}); }
  catch { throw { message: 'The setup window was closed. Start it again.' }; }
  const body = await answer.json().catch(() => ({ message: 'Start the setup again.' }));
  if (!answer.ok) throw body;
  return body;
}
function tell(text, good = false) { note.textContent = text; note.hidden = !text; note.classList.toggle('good', good); }
function wrong({ field, message, skippable }) {
  tell(message ?? 'Something went wrong.');
  $('anyway').hidden = !skippable;
  const el = field && $(field === 'folder' && host() === 'rcon' ? 'files' : field);
  if (field === 'eula') $('eula-field').hidden = false;
  if (el) { el.closest('details')?.setAttribute('open', ''); el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', 'note'); el.focus(); }
  else note.scrollIntoView({ block: 'center' });
}
function clear() { tell(''); $('anyway').hidden = true; for (const el of form.querySelectorAll('[aria-invalid]')) { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); } }
const options = (select, list) => select.replaceChildren(...list.map(([value, text]) => new Option(text, value)));

function show() {
  const kind = host();
  for (const el of form.querySelectorAll('[data-host]')) el.hidden = !el.dataset.host.split(' ').includes(kind);
  for (const el of form.querySelectorAll('.setup-saved')) el.hidden = !(about.settings?.saved && about.settings.server.host === kind);
  if (kind === 'local' && !looked) { looked = true; void look(); }
}
function choose(seen) { if (!seen) return; $('folder').value = seen.folder; $('run').value = ''; $('eula-field').hidden = seen.eula; if (!$('name').value) $('name').value = seen.name.slice(0, 40); }
async function look() {
  const select = $('found');
  options(select, [['', 'Looking…']]); select.disabled = true;
  const { servers } = await ask('/setup/found').catch(() => ({ servers: [] }));
  options(select, [['', servers.length ? 'Choose' : 'None found'], ...servers.map((s, i) => [i, `${s.name} (${s.folder})`])]);
  select.disabled = !servers.length;
  select.onchange = () => choose(servers[select.value]);
  if (servers.length === 1 && !$('folder').value) { select.value = '0'; choose(servers[0]); }
}
function pick() {
  const s = listed.find(x => x.id === $('server').value); if (!s) return;
  if (!$('name').value) $('name').value = s.name.slice(0, 40);
  if (!$('join').value) $('join').value = s.address;
}
async function list() {
  clear(); $('list').disabled = true;
  try {
    listed = (await ask('/setup/servers', { host: host(), panel: $('panel').value, key: $('key').value })).servers;
    if (!listed.length) throw { field: 'key', message: 'This key has no servers.' };
    options($('server'), listed.map(s => [s.id, s.name || s.id])); pick();
  } catch (error) { wrong(error); } finally { $('list').disabled = false; }
}
/** The real website starts at this same address. */
async function enter() {
  for (const end = Date.now() + 60000; Date.now() < end;) {
    await new Promise(ok => setTimeout(ok, 700));
    const state = await fetch('/api/state').then(r => r.json()).catch(() => null);
    if (state?.server) return location.replace('/');
  }
  tell('The website did not start. The setup window says why.');
}
async function save(anyway) {
  clear();
  if (!about.owned && $('password2').value !== $('again').value) return wrong({ field: 'again', message: 'The two passwords are not the same.' });
  const buttons = [$('save'), $('anyway')];
  for (const b of buttons) b.disabled = true;
  tell('Checking…', true);
  try {
    // A hidden question has no answer.
    const values = Object.fromEntries(VALUES.filter(id => !$(id).closest('[hidden]')).map(id => [id, $(id).value]));
    if (host() === 'rcon') values.folder = $('files').value;
    const s = listed.find(x => x.id === values.server);
    if (host() === 'pterodactyl') values.address = s?.address || (about.settings?.server.host === 'pterodactyl' ? about.settings.server.address : '') || '';
    const done = await ask('/setup/save', { ...values, host: host(), eula: $('eula').checked, anyway });
    form.querySelectorAll('section').forEach(el => { el.hidden = true; }); buttons.forEach(b => { b.hidden = true; });
    if (!done.elsewhere) { tell('Saved. Opening the website…', true); return void enter(); }
    tell('Saved. Minecraft is already running outside the website. Stop it once, then start it on the website.', true);
    const go = document.createElement('button'); go.type = 'button'; go.className = 'mc-button primary'; go.textContent = 'Open the website'; go.onclick = () => { go.disabled = true; void enter(); };
    form.append(go);
  } catch (error) { wrong(error); } finally { for (const b of buttons) b.disabled = false; }
}

about = await ask('/setup/state').catch(error => { wrong(error); throw error; });
options($('memory'), about.memory.choices.map(n => [n, `${n} GB`])); $('memory').value = about.memory.usual;
$('folder').placeholder = about.windows ? 'C:\\Users\\me\\Desktop\\server' : '/home/me/server';
$('owner').hidden = about.owned;
options($('server'), NONE);
if (about.settings) {
  const { server, name, join, origin } = about.settings;
  $('name').value = name; $('join').value = join ?? ''; $('origin').value = origin ?? ''; $('more').open = Boolean(origin);
  form.querySelector(`[name=host][value=${server.host}]`).checked = true;
  for (const id of ['folder', 'run', 'panel', 'address', 'rcon']) if (server[id]) $(id).value = server[id];
  if (server.host === 'rcon') { $('files').value = server.folder ?? ''; $('folder').value = ''; }
  if (server.server) options($('server'), [[server.server, server.server]]);
}
form.addEventListener('change', e => { if (e.target.name === 'host') { clear(); listed = []; show(); if (host() !== about.settings?.server.host) options($('server'), NONE); } });
$('folder').addEventListener('input', () => { $('run').value = ''; });
$('memory').addEventListener('change', () => { $('run').value = ''; });
$('server').addEventListener('change', pick);
$('list').addEventListener('click', list);
$('key').addEventListener('change', () => { if ($('key').value) void list(); });
form.addEventListener('submit', e => { e.preventDefault(); void save(false); });
$('anyway').addEventListener('click', () => void save(true));
show();
