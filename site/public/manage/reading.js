// Reading a page's data from the host. A reading that fails keeps the last answer, with the reason beside it.

/** `state` is a page's own `{ data, error }`. */
export function keepReading(state, result) {
  if (result?.ok) {
    state.data = result;
    state.error = null;
  } else {
    state.error = errorOf(result);
  }
}

export function errorOf(result) {
  return result?.error || 'NETWORK';
}

/** Reads the page at the address with its own name. An answer that arrives after the page was left is ignored. */
export async function readPage(name, state, { connection, screen }) {
  const result = await connection.call(`/${name}`);
  if (!screen.isShowing(name)) return;

  keepReading(state, result);
  screen.draw();
}
