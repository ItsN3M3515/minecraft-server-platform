// A made-up account for the example mode of the panel. Nothing here is a real person.

const HOUR = 3600000;
const DAY = 24 * HOUR;

export function exampleAccount(now) {
  return {
    name: 'SampleFriend',
    username: 'sample_friend',
    rank: 'Player',
    created: now - 20 * DAY,
    passwordAt: now - 20 * DAY,
    player: null,
    playerCode: null,
    online: ['SampleFriend', 'SampleAdmin'],
    connected: [{ provider: 'discord', name: 'SampleFriend', created: now - 20 * DAY }],
    passkeys: [{ id: 'k', name: 'Chrome on Android', created: now - 3 * DAY, used: now - 2 * HOUR }],
    authenticator: null,
    devices: [
      { id: 'a', device: 'Firefox on Linux', country: 'CO', created: now - DAY, seen: now, here: true },
      { id: 'b', device: 'Chrome on Android', country: 'CO', created: now - 3 * DAY, seen: now - 2 * HOUR },
    ],
    logins: [
      { at: now - DAY, how: 'password', device: 'Firefox on Linux', country: 'CO', session: 'a', here: true },
      { at: now - 3 * DAY, how: 'discord', device: 'Chrome on Android', country: 'CO', session: 'b' },
      { at: now - 9 * DAY, how: 'password', device: 'Firefox on Windows', country: 'CO' },
    ],
  };
}
