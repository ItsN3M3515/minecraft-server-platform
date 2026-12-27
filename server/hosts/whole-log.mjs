// For hosts that give the whole log at once: what the console page needs to continue where it was.

const NEW_LINE = 10;

/** The id is a number made from the first line, so it changes when the server starts a new log. */
export function wholeLog(text) {
  const data = Buffer.from(text);
  const end = data.indexOf(NEW_LINE);
  const firstLine = data.subarray(0, end < 0 ? data.length : end);

  let id = 7n;
  for (const byte of firstLine) id = (id * 31n + BigInt(byte)) % 10n ** 15n;
  return { id: String(id), start: 0, data };
}
