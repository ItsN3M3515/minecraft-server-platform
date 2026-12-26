// Copies a new username and password, so that they can be sent to the person.

/** Answers with the notice to show: a tone and a text. */
export function copyLogin({ username, password }) {
  return navigator.clipboard.writeText(`${location.origin}\nUsername: ${username}\nPassword: ${password}`).then(
    () => ['ok', 'Copied.'],
    () => ['warn', 'This browser did not allow copying. Select the text instead.'],
  );
}
