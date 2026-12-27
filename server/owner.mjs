// The owner's account: made here, on the computer itself, and never through the website.
import { newPassword, randomHex } from '../site/src/crypto.js';
import { isUsername } from '../site/src/input.js';
import { passwordKey } from '../site/public/account.js';

export const SHORTEST_PASSWORD = 12;

export async function hasOwner(db) {
  return await db.prepare('SELECT person FROM owner').first() !== null;
}

/** Creates the owner, or gives the existing one a new password and logs every device out. */
export async function setOwner(db, pepper, { username, password, now = Date.now() }) {
  if (!isUsername(username)) throw new Error('A username is 3 to 20 letters, numbers or _');
  if (password.length < SHORTEST_PASSWORD) throw new Error('The password needs at least 12 characters');

  const [salt, hash] = await newPassword({ PASSWORD_PEPPER: pepper }, await passwordKey(username, password));
  const login = { username, salt, hash, now };
  const owner = await db.prepare('SELECT person FROM owner').first();
  if (owner) {
    await changeLogin(db, owner.person, login);
    return 'changed';
  }
  await createOwner(db, login);
  return 'created';
}

async function changeLogin(db, person, { username, salt, hash, now }) {
  await db.batch([
    db.prepare('UPDATE people SET username = ?, password_salt = ?, password_hash = ?, password_at = ? WHERE id = ?').bind(username, salt, hash, now, person),
    db.prepare('DELETE FROM sessions WHERE person = ?').bind(person),
    db.prepare('DELETE FROM checks WHERE person = ?').bind(person),
    // Whoever had got in must not keep a way back.
    db.prepare('DELETE FROM passkeys WHERE person = ?').bind(person),
    db.prepare('DELETE FROM authenticators WHERE person = ?').bind(person),
  ]);
}

async function createOwner(db, { username, salt, hash, now }) {
  const person = 'p-' + randomHex(8);
  await db.batch([
    db.prepare("INSERT INTO people (id, name, role_id, created, username, password_salt, password_hash, password_at) VALUES (?, ?, 'player', ?, ?, ?, ?, ?)")
      .bind(person, username, now, username, salt, hash, now),
    db.prepare('INSERT INTO owner (one, person) VALUES (1, ?)').bind(person),
  ]);
}
