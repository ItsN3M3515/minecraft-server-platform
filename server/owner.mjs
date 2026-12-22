import { newPassword, randomHex } from '../site/src/crypto.js';
import { isUsername } from '../site/src/ranks.js';
import { passwordKey } from '../site/public/account.js';

export const goodName = isUsername;

/** Creates the owner, or gives the existing one a new password and logs every device out. */
export async function setOwner(db, pepper, { username, password, now = Date.now() }) {
  if (!goodName(username)) throw new Error('A username is 3 to 20 letters, numbers or _');
  if (password.length < 12) throw new Error('The password needs at least 12 characters');
  const [salt, hash] = await newPassword({ PASSWORD_PEPPER: pepper }, await passwordKey(username, password));
  const owner = await db.prepare('SELECT person FROM owner').first();
  if (owner) {
    await db.batch([
      db.prepare('UPDATE people SET username = ?, password_salt = ?, password_hash = ?, password_at = ? WHERE id = ?').bind(username, salt, hash, now, owner.person),
      db.prepare('DELETE FROM sessions WHERE person = ?').bind(owner.person), db.prepare('DELETE FROM checks WHERE person = ?').bind(owner.person),
      // Whoever had got in must not keep a way back.
      db.prepare('DELETE FROM passkeys WHERE person = ?').bind(owner.person), db.prepare('DELETE FROM authenticators WHERE person = ?').bind(owner.person)]);
    return 'changed';
  }
  const id = 'p-' + randomHex(8);
  await db.batch([
    db.prepare("INSERT INTO people (id, name, role_id, created, username, password_salt, password_hash, password_at) VALUES (?, ?, 'player', ?, ?, ?, ?, ?)").bind(id, username, now, username, salt, hash, now),
    db.prepare('INSERT INTO owner (one, person) VALUES (1, ?)').bind(id)]);
  return 'created';
}
