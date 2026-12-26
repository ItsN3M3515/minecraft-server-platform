// Usernames and passwords: what is allowed, and the key that the site gets instead of a password.

export const USERNAME = /^[A-Za-z0-9_]{3,20}$/;
export const USERNAME_RULE = 'Usernames have 3 to 20 letters, numbers or underscores.';

const SHORTEST_PASSWORD = 12;
const LONGEST_PASSWORD = 200;
const FEWEST_DIFFERENT_CHARACTERS = 5;
const ONLY_COMMON_WORDS = /^(?:password|minecraft|qwerty|letmein|welcome|contrase[nñ]a|abc|\d|[!._-])+$/;

// No letters or digits that look alike, because people read a password out.
const CLEAR_CHARACTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
// 248 is 8 x 31: higher bytes are thrown away, so every character is equally likely.
const FIRST_UNFAIR_BYTE = 248;
const SAFE_PASSWORD_LENGTH = 20;

/** The slow part of password checking runs here: the site's free plan allows it 10 ms a request.
 *  The password itself never leaves this page. Changing anything below breaks every password. */
export async function passwordKey(username, password) {
  const text = new TextEncoder();
  const secret = text.encode(password.normalize('NFKC'));
  const salt = text.encode('minecraft-server-platform:' + username.toLowerCase());

  const base = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveBits']);
  const settings = { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 };
  const bits = await crypto.subtle.deriveBits(settings, base, 256);

  return [...new Uint8Array(bits)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

/** Four groups of five, about 99 bits. */
export function safePassword() {
  const characters = [];
  while (characters.length < SAFE_PASSWORD_LENGTH) {
    const fair = [...crypto.getRandomValues(new Uint8Array(32))].filter(byte => byte < FIRST_UNFAIR_BYTE);
    characters.push(...fair.map(byte => CLEAR_CHARACTERS[byte % CLEAR_CHARACTERS.length]));
  }
  const password = characters.slice(0, SAFE_PASSWORD_LENGTH).join('');
  return password.replace(/.{5}(?=.)/g, '$&-');
}

/** What is wrong with a new password, or null. */
export function passwordProblem(username, password, again = password) {
  if (password.length < SHORTEST_PASSWORD) return 'Use at least 12 characters. A few unrelated words work well.';
  if (password.length > LONGEST_PASSWORD) return 'Use at most 200 characters.';

  const plain = password.toLowerCase();
  if (username && plain.includes(username.toLowerCase())) return 'Leave your username out of the password.';

  const isRepetitive = new Set(plain).size < FEWEST_DIFFERENT_CHARACTERS;
  if (isRepetitive || ONLY_COMMON_WORDS.test(plain)) return 'That password is too easy to guess.';

  return password === again ? null : 'The two passwords are different.';
}

/** What is wrong with a new username and password together, or null. */
export function newLoginProblem(username, password, again = password) {
  return USERNAME.test(username) ? passwordProblem(username, password, again) : USERNAME_RULE;
}
