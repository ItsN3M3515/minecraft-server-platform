# Operations and recovery

## Following a request across the system

A player signs in to the website. Website roles and individual overrides determine what the account can request. For a protected panel request, the cloud service checks the permission and signs the request. The service near the game checks the signature and required permission again. This keeps an accidentally visible button from becoming an authorization decision.

The wake device handles a different job. It can wake the designated machine while the game host is asleep. It cannot tell a player the world is ready. That requires a report from the running game.

## What to watch

| Observation | What it establishes | What to check next |
| --- | --- | --- |
| Website responds | The public application is reachable | Has the game host reported in? |
| Host responds | The machine is available | Is the game accepting players? |
| Online count missing | Occupancy is unknown | Get a fresh reading before an empty-only stop |
| Tick time stays above 50 ms | The game is exceeding its time budget at 20 ticks per second | Compare tick rate, memory and recent workload |
| New local snapshot | A recovery point was recorded locally | Check the off-site copy and test a separate restore |

## How a backup protects an active world

1. **Coordinate access.** Backup and world-management operations share a lock so that one operation cannot swap the world while another is reading it.
2. **Make the save consistent.** For a running game, the backup job temporarily pauses automatic saves and requests a flush to disk. It waits up to a minute for a matching server acknowledgement. A timeout fails the attempt.
3. **Capture the files.** Restic stores an encrypted snapshot. Rebuildable map tiles, caches and logs are excluded. The job resumes automatic saving and releases the lock before housekeeping.
4. **Keep another copy.** Local retention preserves recent sessions and progressively coarser history. The off-site copy is a separate job. A successful local backup does not establish that the remote copy finished.

## How to demonstrate recovery

Choose a specific snapshot and restore it to an isolated directory. Check the world identity, dimensions and expected recent changes. Start the recovered copy in isolation and inspect a known location. Record which snapshot was tested, how long recovery took and what was missing.

This is a recovery procedure. No production world was restored for this showcase. Account database copies are separate from game-world snapshots. Neither is distributed here.

[Architecture](Architecture.md) · [Panel walkthrough](Walkthrough.md) · [Wiki home](Home.md)
