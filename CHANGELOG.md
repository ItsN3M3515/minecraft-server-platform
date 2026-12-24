# Changelog

## 2.0.1

- Production deployments checked: 1. Refreshed the offline camera settings from the latest live assets.

## 2.0.0

The whole website is now here, and it works with your own server. Idea by [@tomastr15](https://github.com/tomastr15).

- **Set up by opening one file.** `start.bat` on Windows, `start.sh` on Mac and Linux. They bring Node.js when it is missing and open a setup page in the browser.
- **The setup page does the looking up.** It finds servers on your computer and what starts them, lists the servers of your API key, and tests the connection before saving.
- **Four kinds of server:** this computer, exaroton, hosts with a Pterodactyl panel, and anything with RCON.
- **Every page of the original:** players, leaderboard, console, files, settings, mods, backups, worlds, activity and ranks.
- **Accounts for friends,** with ranks you can change, passkeys and authenticator codes.
- **Security review** of the program before this release. [What it protects and what it does not](SECURITY.md).
- A demo with a made-up server: `sh start.sh demo` or `start.bat demo`.
- MIT licence.
- The program needs Node.js 24. The decision simulator and the camera demo are unchanged.

## 1.2.2

- Production deployments checked: 1. Refreshed the offline camera settings from the latest live assets.

## 1.2.1

- Production deployments checked: 1. Refreshed the offline camera settings from the latest live assets.

## 1.2.0

- Explore Overview panning offline with a mouse, trackpad or touchscreen.
- Test camera wrapping, automatic movement and vertical scrolling.
- Refresh the public camera settings and release record after verified production changes.

## 1.1.0

- Follow a player and an owner through four screenshots from the local simulation.
- Trace authorization, monitoring, backup and recovery decisions in the operations guide.
- The offline command interface and policy behavior are unchanged.

## 1.0.0

- Run six offline scenarios or supply a custom role, action and server state.
- Inspect permission overrides and the difference between empty, occupied and unknown status.
- Reproduce the decisions with 18 automated tests.
- Follow a wake request in the architecture guide.

This version covers the showcase only. It contains no game distribution or deployment bundle.
