# Architecture

## Two editions

| | The original | The edition in this repository |
| --- | --- | --- |
| Website | Cloudflare Worker | One Node.js program on your computer |
| Accounts | D1 database | A SQLite file in `private` |
| Game | One sleeping machine at home | This computer, exaroton, Pterodactyl or RCON |
| Can wake a sleeping machine | Yes | No |
| Pages and permission rules | The same | The same |

In this edition, `site/` holds the pages and rules of the original, and `server/` holds what replaces the cloud: the program that serves them, the four connections to servers in `server/hosts/`, and the setup. It uses no packages from others. After adding, renaming or removing a script in `site/public/`, run `node tools/early-files.mjs`: it renews the list at the top of `index.html`, which lets a browser ask for every script it needs at once. Never edit that list by hand. The rest of this page is about the original.

## Why the website runs separately

Hosting the start button on the game machine would make it disappear exactly when someone needs it. A Cloudflare Worker serves the public application. D1 stores account information, permissions and action records. A small device on the local network stays awake to receive wake requests.

## One start, three observations

1. **Requested.** A signed-in player asks to start. The application resolves the website permissions and checks the reported state. A second request during startup can return `ALREADY_STARTING`.
2. **Waking.** The local device polls for work and sends a wake signal to a fixed machine. Sending that signal only proves that an attempt was made.
3. **Ready.** The host comes online, exchanges work and status with the application, and starts the game. Players still need a game-ready report before joining.

The split introduces a delay and a failure mode. The website can be healthy while the game host is unreachable. Keeping status separate from requests makes that difference visible.

## Where the demo stops

The demo evaluates a single snapshot at step one. It cannot authenticate anyone, queue work, wake a device or verify readiness. Real player counts can change between a decision and execution. A static test cannot demonstrate that a shutdown is safe at execution time.

[Next experiment](Stop-decisions.md) · [Home](Home.md)
