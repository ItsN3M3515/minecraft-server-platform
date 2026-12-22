// Public site only: log in, sign up, the account page, and "is it still you?".
// Username and password always work; everything else is optional.
import { sprite } from './pixel.js';
import { site } from './identity.js';
import { qrPicture } from './qr.js';
import { head } from './skins.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const icon = (name, cls = '') => sprite(name, cls);
const when = value => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));

export const USERNAME = /^[A-Za-z0-9_]{3,20}$/;
/** The slow part of password checking runs here: the site's free plan allows it 10 ms a request.
 *  The password itself never leaves this page. Changing anything below breaks every password. */
export async function passwordKey(username, password) {
  const text = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', text.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode('minecraft-server-platform:' + username.toLowerCase()), iterations: 600000 }, base, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}
/** Four groups of five, about 99 bits. No letters or digits that look alike, because people read it out. */
export function safePassword() {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789', out = [];
  // 248 is 8 x 31: higher bytes are thrown away, so every character is equally likely.
  while (out.length < 20) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 248 && out.length < 20) out.push(letters[b % 31]);
  return out.join('').replace(/.{5}(?=.)/g, '$&-');
}
/** What is wrong with a new password, or null. */
export function passwordProblem(username, password, again = password) {
  const plain = password.toLowerCase();
  if (password.length < 12) return 'Use at least 12 characters. A few unrelated words work well.';
  if (password.length > 200) return 'Use at most 200 characters.';
  if (username && plain.includes(username.toLowerCase())) return 'Leave your username out of the password.';
  if (new Set(plain).size < 5 || /^(?:password|minecraft|qwerty|letmein|welcome|contrase[nñ]a|abc|\d|[!._-])+$/.test(plain)) return 'That password is too easy to guess.';
  return password === again ? null : 'The two passwords are different.';
}

// Passkeys: the browser speaks in bytes, the site in base64url.
const text64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const bytes64 = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const passkeys = () => typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials;
const listed = q => q.passkeys.map(id => ({ type: 'public-key', id: bytes64(id) }));
async function makePasskey(q) {
  const made = await navigator.credentials.create({ publicKey: { challenge: bytes64(q.challenge), rp: { id: q.site, name: 'Minecraft' },
    user: { id: bytes64(q.person.id), name: q.person.name, displayName: q.person.shown }, pubKeyCredParams: q.algorithms.map(alg => ({ type: 'public-key', alg })),
    excludeCredentials: listed(q), authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' }, attestation: 'none', timeout: 240000 } });
  const r = made.response;
  return { id: text64(made.rawId), client: text64(r.clientDataJSON), auth: text64(r.getAuthenticatorData()), key: text64(r.getPublicKey()), alg: r.getPublicKeyAlgorithm() };
}
async function usePasskey(q) {
  const used = await navigator.credentials.get({ publicKey: { challenge: bytes64(q.challenge), rpId: q.site, allowCredentials: listed(q), userVerification: 'required', timeout: 240000 } });
  const r = used.response;
  return { id: text64(used.rawId), client: text64(r.clientDataJSON), auth: text64(r.authenticatorData), signature: text64(r.signature) };
}
// Our own site's errors carry their text; the browser's do not.
const passkeyError = e => e?.text || (e?.name === 'InvalidStateError' ? 'This device already has a passkey here.' : e?.name === 'NotAllowedError' ? 'Passkey cancelled or not found.' : 'Passkey did not work. Try again.');

const EXAMPLE = now => ({ name: 'SampleFriend', username: 'sample_friend', rank: 'Player', created: now - 20 * 86400000, passwordAt: now - 20 * 86400000, player: null, playerCode: null, online: ['SampleFriend', 'SampleAdmin'],
  connected: [{ provider: 'discord', name: 'SampleFriend', created: now - 20 * 86400000 }],
  passkeys: [{ id: 'k', name: 'Chrome on Android', created: now - 3 * 86400000, used: now - 7200000 }], authenticator: null,
  devices: [{ id: 'a', device: 'Firefox on Linux', country: 'CO', created: now - 86400000, seen: now, here: true }, { id: 'b', device: 'Chrome on Android', country: 'CO', created: now - 3 * 86400000, seen: now - 7200000, here: false }],
  logins: [{ at: now - 86400000, how: 'password', device: 'Firefox on Linux', country: 'CO', session: 'a', here: true }, { at: now - 3 * 86400000, how: 'discord', device: 'Chrome on Android', country: 'CO', session: 'b' },
    { at: now - 9 * 86400000, how: 'password', device: 'Firefox on Windows', country: 'CO' }] });
const HOW = { signup: 'Sign-up', password: 'Password', discord: 'Discord', passkey: 'Passkey' };

export function createAccount({ example, me, ready, get, post, refresh, fresh, turnstile, simulation }) {
  let el = null, page = null, shown = null, data = null, error = null, busy = false, notice = null, mountId = 0, unlinking = false;
  let widget = null, token = null, asking = null;
  // A right password from an unusual place waits for another proof, the owner or a co-owner. Kept over a reload.
  let held = false, ways = {}, heldTimer = null, codeTimer = null;
  try { held = !example && sessionStorage.getItem('login-held') === '1'; } catch {}
  const setHeld = on => { held = on; ways = {}; try { on ? sessionStorage.setItem('login-held', '1') : sessionStorage.removeItem('login-held'); } catch {} };
  const value = id => el.querySelector('#' + id)?.value ?? '';
  const note = () => `<div id="account-note">${notice ? `<p class="manage-note note-${notice[0]}" role="status">${icon(notice[0] === 'warn' ? 'info' : 'check')}<span>${esc(notice[1])}</span></p>` : ''}</div>`;
  const heading = (title, tag = '') => `<div class="panel-heading"><h2>${title}</h2><span class="text-muted">${example ? 'EXAMPLE DATA' : tag}</span></div>`;
  const field = (id, label, attributes, hint = '') => `<div class="account-field"><label for="${id}">${label}</label><input id="${id}" required spellcheck="false" autocapitalize="none" ${attributes}>${hint ? `<small id="${id}-hint">${hint}</small>` : ''}</div>`;
  // `p` keeps ids apart when two forms on one page ask for the same things.
  const usernameField = (hint = '', p = 'account') => field(p + '-username', 'Username', `autocomplete="username" minlength="3" maxlength="20" pattern="[A-Za-z0-9_]+" title="3 to 20 letters, numbers or underscores" ${hint ? `aria-describedby="${p}-username-hint"` : ''}`, hint);
  const newPassword = (p = 'account') => field(p + '-password', 'Password', `type="password" autocomplete="new-password" minlength="12" maxlength="200" aria-describedby="${p}-password-hint"`, 'At least 12 characters.')
    + field(p + '-again', 'Password again', 'type="password" autocomplete="new-password" maxlength="200"');
  const codeField = id => field(id, 'Code from your authenticator app', 'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" title="6 digits"');
  const back = `<a class="mc-button small account-back" href="#/servers/survival/overview">${icon('arrow', 'flip')} Back to the server</a>`;
  const discord = text => !site.discord ? '' : `<a class="mc-button" ${example ? 'aria-disabled="true"' : 'href="/auth/login"'}>${text}</a>`;

  function loginView() {
    return `${back}<section class="panel account-entry"><h1>Log in</h1>${note()}
      <form class="account-form" id="login-form">${usernameField()}
      ${field('account-password', 'Password', 'type="password" autocomplete="current-password" maxlength="200"')}
      <div id="human-check" class="human-check"></div><button class="mc-button primary">Log in</button></form>
      <div class="account-other">${discord('Log in with Discord')}${passkeys() ? '<button class="mc-button" data-do="passkey-login">Log in with a passkey</button>' : ''}<a class="mc-button" href="#/signup">Create an account</a></div></section>`;
  }
  // The sentence is the owner's own.
  const heldView = () => `${back}<section class="panel account-entry"><h1>Login on hold</h1>${note()}
      <p>Suspicious activity was detected, further verification of your identity is needed.</p>
      <p role="status">Waiting for approval</p>
      ${ways.authenticator ? `<form class="account-form account-code" id="held-code-form">${codeField('held-code')}<button class="mc-button primary">Verify code</button></form>` : ''}
      <div class="account-buttons">${ways.discord ? '<button class="mc-button primary" data-do="verify">Verify with Discord</button>' : ''}${ways.passkey && passkeys() ? '<button class="mc-button primary" data-do="passkey-login">Verify with a passkey</button>' : ''}<button class="mc-button" data-do="held-cancel">Cancel</button></div></section>`;
  function signupView() {
    return `${back}<section class="panel account-entry"><h1>Create an account</h1>${note()}
      <form class="account-form" id="signup-form">${usernameField('3 to 20 letters, numbers or underscores. Permanent.')}
      ${field('account-name', 'Name others see', 'autocomplete="nickname" maxlength="40"')}${newPassword()}
      <div id="human-check" class="human-check"></div><button class="mc-button primary">Create account</button></form>
      <div class="account-other">${discord('Use Discord instead')}<a class="mc-button" href="#/login">I have an account</a></div></section>`;
  }
  const keysTitle = d => d.passkeys.length ? 'Another passkey' : 'Passkey';
  // One Discord per account. The site refuses the same things again; this says why beforehand.
  // The owner can disconnect it too and stays the owner.
  function connections(d, off) {
    const c = d.connected.find(x => x.provider === 'discord');
    const provider = document.querySelector('.dev-label') ? 'Discord (simulated)' : 'Discord';
    const discordRow = c ? `<li><span><strong>${provider}</strong><small>${esc(c.name)} · since ${esc(when(c.created))}</small></span><button class="mc-button small" data-disconnect="discord" aria-label="Disconnect Discord" ${off}>Disconnect</button></li>`
      : `<li><span><strong>${provider}</strong><small>Not connected</small></span><button class="mc-button small" data-do="connect" aria-label="Connect Discord" ${off}>Connect</button></li>`;
    const keys = d.passkeys.map(k => `<li><span><strong>Passkey</strong><small>${esc(k.name)} · ${k.used ? 'last used ' + esc(when(k.used)) : 'since ' + esc(when(k.created))}</small></span><button class="mc-button small" data-passkey="${esc(k.id)}" aria-label="Remove passkey, ${esc(k.name)}" ${off}>Remove</button></li>`).join('')
      + `<li><span><strong>${keysTitle(d)}</strong>${d.passkeys.length ? '' : '<small>Not connected</small>'}</span>${passkeys() ? `<button class="mc-button small" data-do="passkey-add" aria-label="Add a passkey" ${off}>Add</button>` : '<small>Not supported by this browser</small>'}</li>`;
    const app = `<li><span><strong>Authenticator app</strong><small>${d.authenticator ? 'Since ' + esc(when(d.authenticator.created)) : 'Not connected'}</small></span>${d.authenticator ? `<button class="mc-button small" data-do="app-remove" aria-label="Disconnect authenticator app" ${off}>Disconnect</button>` : d.secret ? '' : `<button class="mc-button small" data-do="app-start" aria-label="Connect authenticator app" ${off}>Connect</button>`}</li>`;
    const link = d.secret && `otpauth://totp/Minecraft:${d.username || 'account'}?secret=${d.secret}&issuer=Minecraft`;
    const setup = d.secret ? `<form class="account-form account-unlink" id="app-form"><p><strong>Scan with your authenticator app</strong></p>
      ${qrPicture(link, 'QR code for your authenticator app')}<a class="mc-button account-open" href="${esc(link)}">Open authenticator app</a>
      <div class="account-field"><span>Or type this key</span><code class="account-key">${esc(d.secret.replace(/.{4}(?=.)/g, '$& '))}</code></div>${codeField('app-code')}
      <div class="confirm-buttons"><button type="button" class="mc-button" data-do="app-cancel">Cancel</button><button class="mc-button primary" ${off}>Connect</button></div></form>` : '';
    const why = !c ? 'Connect Discord to log in without typing your password.' : d.rank === 'Owner' ? 'You stay the owner if you disconnect it. Disconnecting signs out your other devices.' : 'Disconnecting signs out your other devices.';
    // Discord is the only way in: a username and password are chosen here first, then it goes.
    const last = c && unlinking && !d.passwordAt ? `<form class="account-form account-unlink" id="unlink-form"><p><strong>Choose a username and password first.</strong></p>
      ${d.username ? `<input class="visually-hidden" tabindex="-1" aria-hidden="true" autocomplete="username" value="${esc(d.username)}" readonly>` : usernameField('Permanent', 'unlink')}${newPassword('unlink')}
      <div class="confirm-buttons"><button type="button" class="mc-button" data-do="keep">Cancel</button><button class="mc-button primary" ${off}>Set password and disconnect</button></div></form>` : '';
    return `<ul class="account-list">${site.discord || c ? discordRow : ''}${keys}${app}</ul>${setup}${last}${site.discord || c ? `<p class="text-muted">${why}</p>` : ''}`;
  }
  // The Minecraft player: proved with a code the server whispers in the game, or picked by the owner on Ranks.
  function playerView(d, off) {
    if (d.player) return `<ul class="account-list"><li><span class="account-player"><span class="slot">${head(d.player.name)}</span><strong>${esc(d.player.name)}</strong></span><button class="mc-button small" data-do="player-unlink" aria-label="Unlink ${esc(d.player.name)}" ${off}>Unlink</button></li></ul>`;
    const c = d.playerCode;
    if (c?.state === 'sent') return `<form class="account-form" id="code-form">${field('player-code', `Code whispered to ${esc(c.name)}`, 'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" title="6 digits"')}
      <div class="account-buttons"><button class="mc-button primary" ${off}>Link player</button><button type="button" class="mc-button" data-do="player-again" ${off}>New code</button></div></form>`;
    if (c?.state === 'waiting') return `<p role="status">Whispering a code to ${esc(c.name)}…</p>`;
    return `${c ? '<p role="status">Code not delivered.</p>' : ''}${d.online.length ? `<form class="account-form" id="player-form"><div class="account-field"><label for="player-name">Your player, online now</label><select id="player-name">${d.online.map(n => `<option>${esc(n)}</option>`).join('')}</select></div><button class="mc-button" ${off}>Whisper me a code</button></form>`
      : `<p>Nobody is online.</p><button class="mc-button" data-do="retry" ${off}>Check again</button>`}`;
  }
  function accountView() {
    if (error && !data) return `<section class="panel empty-state">${icon('info', 'big-px')}<h1>Account</h1><p>${esc(error)}</p><button class="mc-button" data-do="retry">Try again</button></section>`;
    if (!data) return '<section class="panel empty-state"><h1>Account</h1><p>Reading…</p></section>';
    const d = data, off = busy ? 'disabled' : '', others = d.devices.filter(x => !x.here).length, from = x => x.country ? ` · ${esc(x.country)}` : '';
    return `<div class="account-page">${back}<h1 class="visually-hidden">Account</h1>${note()}
      <section class="panel">${heading('Your account', esc(d.rank).toUpperCase())}
        <dl class="account-facts"><div><dt>Username</dt><dd>${d.username ? esc(d.username) : 'Not chosen yet'}</dd></div><div><dt>Rank</dt><dd>${esc(d.rank)}</dd></div><div><dt>Member since</dt><dd>${esc(when(d.created))}</dd></div></dl>
        <form class="account-form" id="name-form">${field('account-name', 'Name others see', `maxlength="40" autocomplete="nickname" value="${esc(d.name)}"`)}<button class="mc-button" ${off}>Save name</button></form></section>
      <section class="panel" id="account-player">${heading('Minecraft player', d.player ? 'LINKED' : 'NOT LINKED')}${playerView(d, off)}</section>
      <section class="panel">${heading('Password', d.passwordAt ? 'SET ' + esc(when(d.passwordAt)).toUpperCase() : 'NOT SET')}
        <form class="account-form" id="password-form">${d.username ? `<input class="visually-hidden" tabindex="-1" aria-hidden="true" autocomplete="username" value="${esc(d.username)}" readonly>` : usernameField('Permanent')}${newPassword()}<button class="mc-button" ${off}>${d.passwordAt ? 'Change password' : 'Add password'}</button></form></section>
      <section class="panel">${heading('Connected accounts')}${connections(d, off)}</section>
      <section class="panel">${heading('Devices', `${d.devices.length} LOGGED IN`)}<ul class="account-list">${d.devices.map(x => `<li><span><strong>${esc(x.device)}</strong><small>Last used ${esc(when(x.seen))}${from(x)}</small></span>${x.here ? '<span class="badge green"><span class="dot"></span>This device</span>' : `<button class="mc-button small" data-sign-out="${esc(x.id)}" aria-label="Sign out ${esc(x.device)}" ${off}>Sign out</button>`}</li>`).join('')}</ul>${others ? `<button class="mc-button" data-do="others" ${off}>Sign out all other devices</button>` : ''}</section>
      <section class="panel">${heading('Recent logins', 'KEPT 90 DAYS')}<div class="friends-table-wrap"><table class="friends-table"><thead><tr><th>When</th><th>How</th><th>Device</th><th>Country</th><th><span class="visually-hidden">Still signed in</span></th></tr></thead><tbody>${d.logins.map(l => `<tr><td>${esc(when(l.at))}</td><td>${esc(HOW[l.how] || l.how)}</td><td>${esc(l.device)}</td><td>${esc(l.country || 'Unknown')}</td><td>${!l.session ? '' : l.here ? '<span class="badge green"><span class="dot"></span>This device</span>' : `<button class="mc-button small" data-sign-out="${esc(l.session)}" aria-label="Sign out ${esc(l.device)}, logged in ${esc(when(l.at))}" ${off}>Sign out</button>`}</td></tr>`).join('')}</tbody></table></div></section></div>`;
  }
  // Which page this visitor really gets: the account page needs a login, the other two need none.
  const state = () => !ready() ? 'loading' : page === 'account' ? (me() ? 'account' : 'login') : me() ? 'inside' : page === 'login' && held ? 'held' : page;
  const VIEW = { loading: () => '<section class="panel empty-state"><p>Reading…</p></section>', account: accountView, login: loginView, signup: signupView, held: heldView,
    inside: () => `<section class="panel empty-state"><h1>You are logged in</h1><p>${esc(me()?.name)}</p><a class="mc-button primary" href="#/account">Your account</a></section>` };
  function draw() {
    if (!el?.isConnected) return;
    dropCheck(); shown = state(); el.innerHTML = VIEW[shown]();
    if (shown === 'login' || shown === 'signup') void humanCheck(shown);
    if (shown === 'held' && !heldTimer) void askHeld();
    clearTimeout(codeTimer); if (shown === 'account' && data?.playerCode?.state === 'waiting' && !example) codeTimer = setTimeout(askCode, 2000);
  }
  // Only this section is drawn again, so nothing typed in the others is lost.
  async function askCode() {
    const id = mountId; let next = null;
    try { next = document.hidden ? null : await get('/api/account'); } catch {}
    if (id !== mountId || shown !== 'account' || data?.playerCode?.state !== 'waiting') return;
    if (!next || busy || next.playerCode?.state === 'waiting') { codeTimer = setTimeout(askCode, 2000); return; }
    Object.assign(data, { player: next.player, playerCode: next.playerCode, online: next.online });
    const box = el.querySelector('#account-player'); if (!box) return;
    box.innerHTML = heading('Minecraft player', data.player ? 'LINKED' : 'NOT LINKED') + playerView(data, ''); box.querySelector('#player-code')?.focus({ preventScroll: true });
    tell(...(data.playerCode?.state === 'sent' ? ['ok', 'Code sent. Look at the Minecraft chat.'] : ['warn', 'Code not delivered.']));
  }
  function tell(tone, text) {
    notice = text ? [tone, text] : null;
    const slot = el?.querySelector('#account-note'); if (slot) slot.outerHTML = note();
  }

  // Turnstile, only on these two pages and only when it is configured.
  let script = null;
  const load = () => script ??= new Promise((ok, bad) => {
    const tag = document.createElement('script');
    tag.src = simulation() ? '/sim/turnstile.js' : 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    tag.onload = ok; tag.onerror = () => { script = null; tag.remove(); bad(new Error('CHECK_DOWN')); };
    document.head.append(tag);
  });
  function dropCheck() { if (widget !== null) { try { window.turnstile.remove(widget); } catch {} } widget = null; token = null; }
  async function humanCheck(action) {
    const id = mountId, box = el.querySelector('#human-check');
    if (example) { box.textContent = 'The "are you human" check appears here.'; return; }
    if (!turnstile()) { box.hidden = true; return; }
    try {
      await load();
      if (id !== mountId || !box.isConnected) return;
      widget = window.turnstile.render(box, { sitekey: turnstile(), action, theme: 'dark', callback: t => { token = t; }, 'expired-callback': () => { token = null; }, 'error-callback': () => { token = null; } });
    } catch { if (id === mountId) tell('warn', 'The "are you human" check did not load. Turn off blockers and reload.'); }
  }

  // Only the part after # changes, so the page must be loaded again to read the new login.
  function goInside() {
    let back = ''; try { back = sessionStorage.getItem('after-login') || ''; sessionStorage.removeItem('after-login'); } catch {}
    if (back.startsWith('#/')) { history.replaceState(null, '', '/' + back); location.reload(); } else location.href = '/';
  }
  async function askHeld() {
    const id = mountId; clearTimeout(heldTimer); heldTimer = setTimeout(() => { if (document.hidden) { heldTimer = null; return; } void askHeld(); }, 10000);
    let r; try { r = await post('/api/login/held', {}); } catch { return; }
    if (id !== mountId || !held) return;
    if (r.state === 'open') { setHeld(false); return goInside(); }
    if (r.state === 'gone') { setHeld(false); notice = ['warn', 'Login refused or expired.']; return draw(); }
    if (['discord', 'passkey', 'authenticator'].some(w => !!r[w] !== !!ways[w])) { ways = r; draw(); }
  }
  // Opens a login by itself, also one on hold: the device checked a finger, a face or a PIN.
  async function passkeyLogin() {
    if (example) return tell('info', 'Example data: nothing is sent.');
    if (busy) return;
    const id = mountId; busy = true; tell('info', 'Waiting for your device…');
    try { await post('/api/passkey/login', await usePasskey(await post('/api/passkey/login-question', { for: 'login' }))); setHeld(false); goInside(); }
    catch (e) { if (id === mountId) tell('warn', passkeyError(e)); }
    finally { if (id === mountId) busy = false; }
  }
  async function heldCode() {
    if (busy) return;
    const id = mountId; busy = true; tell('info', 'Checking…');
    try { await post('/api/login/code', { code: value('held-code').trim() }); setHeld(false); goInside(); }
    catch (e) { if (id === mountId) { tell('warn', e.text || 'Could not reach the site. Try again.'); el.querySelector('#held-code')?.select(); } }
    finally { if (id === mountId) busy = false; }
  }
  async function passkeyAdd() {
    if (example) return tell('info', 'Example data: nothing is sent.');
    const id = mountId;
    if (busy || !await fresh() || id !== mountId) return;
    busy = true; tell('info', 'Waiting for your device…');
    try { data = await post('/api/passkey/add', await makePasskey(await post('/api/passkey/question', { for: 'add' }))); notice = ['ok', 'Passkey added.']; void refresh(); }
    catch (e) { notice = ['warn', passkeyError(e)]; }
    if (id !== mountId) return;
    busy = false; notice[0] === 'ok' ? draw() : tell(...notice);
  }
  const seen = () => { if (!document.hidden && shown === 'held' && !heldTimer) void askHeld(); };
  async function enter(form) {
    const username = value('account-username').trim(), password = value('account-password'), fresh = form === 'signup';
    if (!USERNAME.test(username)) return tell('warn', 'Usernames have 3 to 20 letters, numbers or underscores.');
    const problem = fresh ? passwordProblem(username, password, value('account-again')) : null;
    if (problem) return tell('warn', problem);
    if (example) return tell('info', 'Example data: nothing is sent.');
    if (turnstile() && !token) return tell('warn', 'Finish the "are you human" check first.');
    if (busy) return;
    const id = mountId, button = el.querySelector('form button'); busy = true; button.disabled = true; tell('info', 'Checking…');
    try {
      const key = await passwordKey(username, password), check = token || '';
      const answer = await post('/api/' + form, fresh ? { username, name: value('account-name').trim(), key, check } : { username, key, check });
      if (answer.held) { setHeld(true); notice = null; if (id === mountId) draw(); return; }
      goInside();
    } catch (e) {
      if (id !== mountId) return;
      tell('warn', e.text || 'Could not reach the site. Try again.');
      token = null; try { window.turnstile.reset(widget); } catch {}   // each check works once
      button.disabled = false;
    } finally { busy = false; }
  }
  async function save(body, done) {
    if (example) return tell('info', 'Example data: nothing is sent.');
    if (busy) return;
    const id = mountId; busy = true; tell('info', 'Saving…');
    try { const next = await post('/api/account', typeof body === 'function' ? await body() : body); data = next; notice = ['ok', done]; void refresh(); }
    catch (e) { notice = ['warn', e.text || 'Not saved: the site did not answer.']; }
    busy = false; if (id === mountId) notice[0] === 'ok' ? draw() : tell(...notice);
  }
  function submit(event) {
    event.preventDefault();
    const form = event.target.id;
    if (form === 'login-form') return void enter('login');
    if (form === 'signup-form') return void enter('signup');
    if (form === 'name-form') return void save({ op: 'name', name: value('account-name').trim() }, 'Name saved.');
    if (form === 'player-form') return void save({ op: 'player-ask', player: value('player-name') }, 'Asked the server.');
    if (form === 'code-form') return void save({ op: 'player-code', code: value('player-code').trim() }, 'Player linked.');
    if (form === 'held-code-form') return void heldCode();
    if (form === 'app-form') return void save({ op: 'authenticator-finish', code: value('app-code').trim() }, 'Authenticator app connected.');
    if (form === 'unlink-form') {
      const username = data.username || value('unlink-username').trim(), password = value('unlink-password');
      const problem = USERNAME.test(username) ? passwordProblem(username, password, value('unlink-again')) : 'Usernames have 3 to 20 letters, numbers or underscores.';
      if (problem) return tell('warn', problem);
      return void unlink(username, password);
    }
    if (form === 'password-form') {
      const username = data.username || value('account-username').trim(), password = value('account-password');
      const problem = USERNAME.test(username) ? passwordProblem(username, password, value('account-again')) : 'Usernames have 3 to 20 letters, numbers or underscores.';
      if (problem) return tell('warn', problem);
      void save(async () => ({ op: 'password', username, key: await passwordKey(username, password) }), 'Password saved. Other devices are signed out.');
    }
  }
  function click(event) {
    const t = event.target.closest('button'); if (!t || t.disabled) return;
    if (t.dataset.do === 'retry') { error = null; draw(); return void read(); }
    if (t.dataset.do === 'held-cancel') { setHeld(false); notice = null; return draw(); }
    if (t.dataset.do === 'verify') { try { sessionStorage.setItem('return-to', '#/login'); } catch {} location.href = '/auth/login?for=verify'; return; }
    if (t.dataset.do === 'passkey-login') return void passkeyLogin();
    if (t.dataset.do === 'passkey-add') return void passkeyAdd();
    if (t.dataset.do === 'app-start') return void save({ op: 'authenticator-start' }, 'Scan the code, then type the 6 digits.').then(() => el?.querySelector('#app-form')?.scrollIntoView({ block: 'nearest' }));
    if (t.dataset.do === 'app-cancel') { delete data.secret; notice = null; return draw(); }
    if (t.dataset.do === 'app-remove') return void save({ op: 'authenticator-remove' }, 'Authenticator app disconnected.');
    if (t.dataset.passkey) return void save({ op: 'passkey-remove', passkey: t.dataset.passkey }, 'Passkey removed. Other devices are signed out.');
    if (t.dataset.do === 'others') return void save({ op: 'sign-out-others' }, 'Other devices are signed out.');
    if (t.dataset.do === 'player-unlink') return void save({ op: 'player-unlink' }, 'Player unlinked.');
    if (t.dataset.do === 'player-again') return void save({ op: 'player-ask', player: data.playerCode.name }, 'Asked the server.');
    if (t.dataset.do === 'connect') return void connect();
    if (t.dataset.do === 'keep') { unlinking = false; return draw(); }
    if (t.dataset.disconnect) {
      if (!data.passwordAt) { unlinking = true; draw(); return void el.querySelector('#unlink-form input:not([readonly])')?.focus(); }
      return void save({ op: 'disconnect', provider: t.dataset.disconnect }, 'Disconnected. Other devices are signed out.');
    }
    if (t.dataset.signOut) return void save({ op: 'sign-out', device: t.dataset.signOut }, 'Signed out.');
  }
  // Asks "is it still you?" before the slow password step, so the answer is not wasted.
  async function unlink(username, password) {
    if (example) return tell('info', 'Example data: nothing is sent.');
    const id = mountId;
    if (!await fresh() || id !== mountId) return;
    await save(async () => ({ op: 'disconnect', provider: 'discord', username, key: await passwordKey(username, password) }), 'Password set. Discord disconnected.');
    if (id === mountId && notice?.[0] === 'ok') { unlinking = false; draw(); }
  }
  async function connect() {
    if (example) return tell('info', 'Example data: nothing is sent.');
    const id = mountId;
    if (!await fresh() || id !== mountId) return;
    try { sessionStorage.setItem('return-to', '#/account'); } catch {}
    location.href = '/auth/login?for=connect';
  }
  async function read() {
    const id = mountId;
    try { const next = example ? EXAMPLE(Date.now()) : await get('/api/account'); if (id !== mountId) return; data = next; error = null; }
    catch (e) { if (id !== mountId) return; error = e.text || 'Could not reach the site. Try again.'; }
    draw();
  }

  // "Is it still you?" Dangerous actions ask when the last proof is over 15 minutes old.
  // One question at a time: everyone who needs the answer waits for the same one.
  const confirmIdentity = () => asking ??= ask().finally(() => { asking = null; });
  function ask() {
    const user = me(); if (!user || example) return Promise.resolve(false);
    return new Promise(resolve => {
      const box = document.createElement('dialog'); box.className = 'confirm-identity'; box.setAttribute('aria-labelledby', 'confirm-title');
      const password = user.confirmWith === 'password';
      box.innerHTML = `<form class="account-form"><h2 id="confirm-title">Is it still you?</h2><p>Confirm to continue.</p>
        ${password ? `<input class="visually-hidden" tabindex="-1" aria-hidden="true" autocomplete="username" value="${esc(user.username)}" readonly><div class="account-field"><label for="confirm-password">Password</label><input id="confirm-password" type="password" autocomplete="current-password" maxlength="200" required></div>` : site.discord ? '<p>Discord will ask you. You come back to this page; then do the action again.</p>' : ''}
        <p class="confirm-note" role="status"></p><div class="confirm-buttons"><button type="button" class="mc-button" data-cancel>Cancel</button>${user.passkey && passkeys() ? '<button type="button" class="mc-button" data-passkey-confirm>Use a passkey</button>' : ''}<button class="mc-button primary">${password ? 'Confirm' : 'Confirm with Discord'}</button></div></form>`;
      const finish = result => { box.close(); box.remove(); resolve(result); };
      box.addEventListener('cancel', event => { event.preventDefault(); finish(false); });
      box.querySelector('[data-cancel]').addEventListener('click', () => finish(false));
      box.querySelector('[data-passkey-confirm]')?.addEventListener('click', async event => {
        const say = box.querySelector('.confirm-note'), button = event.currentTarget; button.disabled = true; say.textContent = 'Waiting for your device…';
        try { await post('/api/passkey/confirm', await usePasskey(await post('/api/passkey/question', { for: 'confirm' }))); await refresh(); if (box.open) finish(true); }
        catch (e) { say.textContent = passkeyError(e); button.disabled = false; }
      });
      box.querySelector('form').addEventListener('submit', async event => {
        event.preventDefault();
        if (!password) {
          // Keep the original form and pending File alive. Only the server can confirm this session.
          const say = box.querySelector('.confirm-note'), button = box.querySelector('.primary');
          const popup = window.open('about:blank', '_blank', 'popup,width=540,height=720');
          if (!popup) { say.textContent = 'Allow pop-ups and try again.'; return; }
          const key = 'confirm-' + crypto.randomUUID(), channel = new BroadcastChannel(key);
          const stop = () => { channel.close(); clearTimeout(timer); clearInterval(watch); button.disabled = false; };
          let closed = 0;
          const watch = setInterval(() => {
            if (popup.closed && ++closed > 2) { stop(); say.textContent = 'Window closed. Try again.'; }
          }, 500);
          const timer = setTimeout(() => { stop(); say.textContent = 'Confirmation expired. Try again.'; }, 180000);
          box.addEventListener('close', stop, {once:true});
          button.disabled = true; say.textContent = 'Confirm in the other window.';
          channel.onmessage = async ({data}) => {
            stop();
            if (data !== 'confirmed') { say.textContent = 'Confirmation failed. Try again.'; return; }
            button.disabled = true;
            try {
              const state = await get('/api/state');
              if (!box.open || !user.csrf || state.me?.csrf !== user.csrf || !(state.me.confirmedUntil > state.now)) throw Error();
              await refresh();
              if (box.open && me()?.csrf === user.csrf) finish(true);
            } catch { say.textContent = 'Session changed. Check your account.'; }
            finally { button.disabled = false; }
          };
          popup.opener = null;
          try { popup.sessionStorage.setItem('confirm-window', key); }
          catch { stop(); popup.close(); say.textContent = 'Allow session storage to confirm.'; return; }
          popup.location.replace('/auth/login?for=confirm');
          return;
        }
        const say = box.querySelector('.confirm-note'), button = box.querySelector('.primary');
        button.disabled = true; say.textContent = 'Checking…';
        try { await post('/api/confirm', { key: await passwordKey(user.username, box.querySelector('#confirm-password').value) }); await refresh(); finish(true); }
        catch (e) { say.textContent = e.text || 'Could not reach the site. Try again.'; button.disabled = false; box.querySelector('#confirm-password').select(); }
      });
      document.body.append(box); box.showModal();
    });
  }

  return {
    confirmIdentity,
    mount(name, container) {
      this.leave(); page = name; el = container; notice = null; data = null; error = null; unlinking = false;
      el.addEventListener('submit', submit); el.addEventListener('click', click); document.addEventListener('visibilitychange', seen);
      draw(); if (shown === 'account') void read();
    },
    // Only a login or logout redraws these pages, so nothing typed is lost to a status reading.
    sync() { if (el && shown !== state()) { draw(); if (shown === 'account') void read(); } },
    leave() { mountId++; dropCheck(); clearTimeout(heldTimer); heldTimer = null; clearTimeout(codeTimer); document.removeEventListener('visibilitychange', seen); el?.removeEventListener('submit', submit); el?.removeEventListener('click', click); el = null; page = null; shown = null; busy = false; },
  };
}
