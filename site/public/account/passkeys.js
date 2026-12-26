// Passkeys: asking the browser for one. The browser speaks in bytes, the site in base64url.

const ANSWER_LIMIT_MS = 240000;

const BROWSER_ERRORS = {
  InvalidStateError: 'This device already has a passkey here.',
  NotAllowedError: 'Passkey cancelled or not found.',
};

export function passkeysWork() {
  return typeof window !== 'undefined' && Boolean(window.PublicKeyCredential) && Boolean(navigator.credentials);
}

/** `question` comes from the site; the answer goes back to it. */
export async function makePasskey(question) {
  const { person } = question;
  const made = await navigator.credentials.create({
    publicKey: {
      challenge: toBytes(question.challenge),
      rp: { id: question.site, name: 'Minecraft' },
      user: { id: toBytes(person.id), name: person.name, displayName: person.shown },
      pubKeyCredParams: question.algorithms.map(alg => ({ type: 'public-key', alg })),
      excludeCredentials: knownPasskeys(question),
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
      attestation: 'none',
      timeout: ANSWER_LIMIT_MS,
    },
  });

  const { response } = made;
  return {
    id: toText(made.rawId),
    client: toText(response.clientDataJSON),
    auth: toText(response.getAuthenticatorData()),
    key: toText(response.getPublicKey()),
    alg: response.getPublicKeyAlgorithm(),
  };
}

export async function usePasskey(question) {
  const used = await navigator.credentials.get({
    publicKey: {
      challenge: toBytes(question.challenge),
      rpId: question.site,
      allowCredentials: knownPasskeys(question),
      userVerification: 'required',
      timeout: ANSWER_LIMIT_MS,
    },
  });

  const { response } = used;
  return {
    id: toText(used.rawId),
    client: toText(response.clientDataJSON),
    auth: toText(response.authenticatorData),
    signature: toText(response.signature),
  };
}

/** Our own site's errors carry their text; the browser's do not. */
export function passkeyError(error) {
  if (error?.text) return error.text;
  const known = Object.hasOwn(BROWSER_ERRORS, error?.name ?? '');
  return known ? BROWSER_ERRORS[error.name] : 'Passkey did not work. Try again.';
}

function knownPasskeys(question) {
  return question.passkeys.map(id => ({ type: 'public-key', id: toBytes(id) }));
}

function toText(bytes) {
  const base64 = btoa(String.fromCharCode(...new Uint8Array(bytes)));
  return base64.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function toBytes(text) {
  const base64 = text.replaceAll('-', '+').replaceAll('_', '/');
  return Uint8Array.from(atob(base64), character => character.charCodeAt(0));
}
