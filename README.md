# Minecraft Server Platform

**A website for your Minecraft server. Your friends can start it, see who is online and play, without touching your computer.**

It works with a server on your own computer, on [exaroton](https://exaroton.com), at a host with a Pterodactyl panel, or anywhere with RCON. Setting it up means opening one file and filling in one page.

![The website: the overview of a running server, with its address, status and start, restart and stop buttons](images/overview.png)

*Screenshots show the built-in demo with a made-up server.*

## Set it up

1. **Download** the [latest release](https://github.com/ItsN3M3515/minecraft-server-platform/releases/latest) (Source code, zip) and extract it.
2. **Open the start file.**
   - **Windows:** double-click `start.bat`. If Windows shows a blue warning, choose *More info*, then *Run anyway*. It appears for any file that is not signed by a company.
   - **Mac:** open Terminal, type `sh` and a space, drag `start.sh` into the window and press Enter.
   - **Linux:** run `sh start.sh` in the folder.
3. **Fill in the page** that opens in your browser: where your server runs, and a username and password for yourself. Press **Check and start**.

That is all. From then on, opening the same file starts the website. Keep its window open while you use it; closing it stops the website, and saves and stops a Minecraft server that it started.

<img src="images/setup.png" width="520" alt="The setup page: a server found on this computer, its memory, a name for the website, and an account">

The start file does the rest. If [Node.js](https://nodejs.org) 24 or newer is missing, it downloads the official copy, checks it and keeps it inside this folder. The setup page looks for Minecraft servers on your computer, or lists the ones your API key can reach, and tests the connection before it saves.

To change something later, close the website and open `settings.bat`, or run `sh start.sh settings`.

[Help for each kind of server, letting friends in, and common problems](wiki/Your-own-server.md)

## Try it without a server

In the extracted folder, run `sh start.sh demo` on Mac and Linux, or `start.bat demo` in the Windows command prompt. Open the address it prints and log in with the name and password beside it. Everything in the demo is made up.

## What it does

| | |
| --- | --- |
| **Start, stop, restart** | A countdown warns players first. Someone without the right cannot stop a server while people play. |
| **Players** | Who is online, allowlist, operators, kicks and bans. |
| **Leaderboard** | Play time, blocks, deaths and more, read from the world itself. |
| **Console** | Live, with addresses of players hidden. |
| **Files and settings** | Edit, upload and download. Game rules and server settings have their own page. |
| **Mods** | Turn mods on and off, or install them from [Modrinth](https://modrinth.com). |
| **Backups and worlds** | Make, name and restore backups. Add, switch and download worlds. |
| **Ranks** | Friends create an account; you choose what each rank may do. |

![The console page with four example lines](images/console.png)

## Which servers work

| Your server | Choose | Start | Stop, console, who is online | Files, mods, backups, leaderboard, bans and allowlist |
| --- | --- | --- | --- | --- |
| On the same computer | This computer | Yes | Yes | Yes |
| exaroton | exaroton | Yes | Yes | Yes |
| A host with a Pterodactyl panel | Rented server | Yes | Yes | Yes |
| Anything with RCON, such as a VPS | Another computer | No | Yes | If its folder is on this computer |
| Aternos | Not possible | | | |

Aternos has no official API, and its staff [say](https://board.aternos.org/thread/149583-aternos-api/) that automating their website gets accounts banned. exaroton comes from the same team and has an [official API](https://developers.exaroton.com/).

**What has been tested.** Every kind of server is tested against a simulation of it, not yet against a real exaroton or Pterodactyl account. All tests pass on Windows, Mac and Linux. The start file works on GitHub's Windows and Linux computers; on a Mac it is not confirmed yet. Nobody has yet gone through the whole setup by hand on a Windows computer or a Mac. If something fails, please [open an issue](https://github.com/ItsN3M3515/minecraft-server-platform/issues).

## Is it safe?

- The website answers only on your own computer until you decide to [let friends in](wiki/Your-own-server.md#let-friends-in).
- Keys and passwords stay in the folder `private`, on your computer. The browser never receives them. Do not share that folder.
- A new account can do nothing until you give it a rank.
- **Changing files or installing mods means being able to run programs on the computer with the server.** Give those rights, and the rank Co-owner, only to people you would lend that computer to.

[More about security](SECURITY.md)

---

# How it began

**Can a friend start a sleeping server without getting access to the machine?**

This is the public edition of the website I run for my own Minecraft server, where friends can start a session while the host is asleep. The harder question came at the end of a session. Who gets to turn it off when someone else might still be playing?

## See how it decides

Run the same request as two different people, change the player count, or take the status signal away. No login or network connection is required.

```sh
node demo.mjs
node demo.mjs player stop 2 confirm
node demo.mjs admin stop 2 confirm
node --test policy.test.mjs camera.test.mjs
```

| Request | Result | Reason |
| --- | --- | --- |
| Player stops an empty server | `stop-empty` | The count is exactly zero. |
| Player confirms with two online | `PLAYERS_ONLINE` | Confirmation cannot grant a missing permission. |
| Admin stops with two online | `CONFIRM_PLAYERS` | The caller must acknowledge the interruption. |
| Admin confirms with two online | `stop-countdown` | The platform can request a warning before shutdown. |

Change `2` to `unknown` to simulate a missing player count. Try `unreachable` to lose the entire status report. The [decision guide](wiki/Stop-decisions.md) explains why those cases differ.

## From a browser to a sleeping machine

My own installation is split in three, because a website on a sleeping machine cannot wake it:

```mermaid
flowchart LR
    A[Browser] --> B[Cloudflare Worker]
    B <--> C[(D1 accounts and requests)]
    D[Wake device] -->|Poll for work| B
    D -->|Wake| E[Game host]
    E -->|Report state and collect work| B
    E --> F[Minecraft server]
```

The website stays available while the game host sleeps. In one recorded live test a friend requested a start and the server was ready about four minutes later. That single observation includes the host boot and game startup. It is not a latency guarantee.

The edition in this repository is one program on one computer, with the same pages and the same rules. It cannot wake a computer that sleeps: use it where the computer stays on, or with a host in the cloud.

[policy.mjs](policy.mjs) contains the permission and action logic in its smallest form. [demo.mjs](demo.mjs) supplies fictional roles and status reports, prints a decision and exits.

## The Overview camera

Open [pan.html](pan.html) from the extracted folder in your browser. Drag or swipe the numbered scale past zero: the camera wraps around, waits briefly and eases back into motion. It runs offline and respects reduced motion. [Camera code](camera.js) · [Public settings](production.js)

## Credits

- [@tomastr15](https://github.com/tomastr15) had the idea: the website should work with anyone's server, at home or in the cloud.
- [@ItsN3M3515](https://github.com/ItsN3M3515) designed and directs the project.
- Claude (Anthropic) and Codex (OpenAI), AI agents, helped to write the code, the tests and these pages.
- The font is [Monocraft](https://github.com/IdreesInc/Monocraft), under its [own open licence](site/public/fonts/OFL-Monocraft.txt). The landscape and the icons were made for this project.

## Licence

[MIT](LICENSE): use it, change it and share it. The font keeps the SIL Open Font License.

**Explore** · [Wiki](wiki/Home.md) · [Your own server](wiki/Your-own-server.md) · [How it works](wiki/Architecture.md) · [Changes](CHANGELOG.md) · [Security](SECURITY.md)

Independent project. Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
