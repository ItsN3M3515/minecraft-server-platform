# From the server list to a recovery point

These are screenshots of the website with made-up data. The address, counters, dates and backup entries are examples. Run `sh start.sh demo` or `start.bat demo` to click through the same pages yourself.

## 1. Can I join?

![Server list showing Survival online with three of twenty slots in use](../images/servers.png)

The player starts with one question. Is the world ready? The green indicator shows that the game is running. A wake request alone would be too early to invite friends to join.

## 2. Which world is this?

![Survival overview showing the running state, the example address and the start, restart and stop buttons](../images/overview.png)

The overview keeps the connection details and game version together. The scene behind them is decorative. The characters in it do not represent connected players.

## 3. Is the game keeping up?

![Performance cards showing 20 ticks per second, 2.6 of 6 GiB in use and an 8 millisecond tick](../images/performance.png)

The server aims to simulate 20 steps per second. That gives each step 50 milliseconds. At 8 milliseconds in this example there is room to spare. A player reporting lag could still be experiencing network delay. These three readings alone cannot diagnose it.

## 4. Who played the most?

![Leaderboard page with facts about the example world](../images/leaderboard.png)

The numbers come from the statistics that Minecraft itself keeps in the world. Nothing has to be installed on the server for them.

## 5. What could the owner restore?

![Backups page with two sample backups and locked restore buttons](../images/backups.png)

Before a group event the owner can name a snapshot to make it easier to find later. Here the newer entry is labelled “Before the dragon event”. An update notice appears above it. A responsible next check would be to confirm the snapshot contains the right world and can be restored separately before making a change.

Restoring is locked while the server is on. To try a real permission decision offline, run `node demo.mjs player stop 3 confirm` in the repository. Even a confirmed request is refused while those three players are online.

[Operations](Operations.md) · [Wiki home](Home.md)
