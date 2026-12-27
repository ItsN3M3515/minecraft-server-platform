// Asks questions in the terminal. Keys and passwords are typed here, never given as arguments.
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

/** ask gives an answer that is ok, asking again until there is one. A secret is not shown while it is typed. */
export function openTerminal() {
  let isHidden = false;
  const output = new Writable({
    write(part, _, done) {
      if (!isHidden) process.stdout.write(part);
      done();
    },
  });
  const reader = createInterface({ input: process.stdin, output, terminal: Boolean(process.stdin.isTTY) });
  const lines = reader[Symbol.asyncIterator]();

  async function readLine(secret) {
    isHidden = secret;
    const { value, done } = await lines.next();
    isHidden = false;
    if (secret) process.stdout.write('\n');
    if (done) throw new Error('Stopped. Nothing was saved.');
    return value.trim();
  }

  async function ask(question, { standard, ok = isFilledIn, hint = 'Try again.', secret = false } = {}) {
    for (;;) {
      process.stdout.write(`${question}${standard ? ` [${standard}]` : ''}: `);
      const answer = await readLine(secret) || standard || '';
      if (ok(answer)) return answer;
      console.log(hint);
    }
  }

  async function agrees(question) {
    return /^y/i.test(await ask(`${question} (y/n)`));
  }

  return { ask, agrees, close: () => reader.close() };
}

function isFilledIn(answer) {
  return answer.length > 0;
}

/** Text from elsewhere, without characters that could do something in the terminal. */
export function plain(text) {
  return text.replace(/[^\x20-\x7e]/g, '');
}
