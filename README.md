# Minecraft Server Platform

**Can a friend start a sleeping server without getting access to the machine?**

I built a web control panel for a private Minecraft server so friends can start a session while the host is asleep. The harder question came at the end of a session. Who gets to turn it off when someone else might still be playing?

This repository shows how the platform makes that decision. Run the same request as two different people, change the player count, or take the status signal away.

![The simulated Survival overview at night with a lit house and a running status](images/overview.png)

*Local simulation with an example address and a fictional host label.* [Walk through the player and owner views](wiki/Walkthrough.md) or [follow a backup from the game to off-site storage](wiki/Operations.md).

## Try the Overview camera

Download the [latest release](https://github.com/ItsN3M3515/minecraft-server-platform/releases/latest), extract it and open [pan.html](pan.html) in your browser. Drag or swipe the numbered scale past zero. The camera wraps around, waits briefly and eases back into motion. The demo runs offline and respects reduced motion.

[Camera code](camera.js) · [Public settings](production.js) · [Release process](wiki/Release-process.md)

## Try the server controls

From the repository root, use Node.js 22 or newer. No package installation, login or network connection is required.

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

```mermaid
flowchart LR
    A[Browser] --> B[Cloudflare Worker]
    B <--> C[(D1 accounts and requests)]
    D[Wake device] -->|Poll for work| B
    D -->|Wake| E[Game host]
    E -->|Report state and collect work| B
    E --> F[Minecraft server]
```

The public website stays available while the game host sleeps. In one recorded live test a friend requested a start and the server was ready about four minutes later. That single observation includes the host boot and game startup. It is not a latency guarantee.

[policy.mjs](policy.mjs) contains selected permission and action logic from the running project, with the permission list narrowed to server controls. [demo.mjs](demo.mjs) supplies fictional roles and status reports. It prints a decision and exits. The private system handles identity, delivery, backups and actual execution.

**Explore** · [Wiki home](wiki/Home.md) · [Architecture](wiki/Architecture.md) · [Tests](policy.test.mjs) · [Changes](CHANGELOG.md) · [Security](SECURITY.md)

Independent project. Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
