# Stop decisions

Keep the role constant and change one input at a time.

```sh
node demo.mjs player stop 0
node demo.mjs player stop 2
node demo.mjs player stop unknown
node demo.mjs player stop unreachable
```

The first request produces `stop-empty`. The next three return `PLAYERS_ONLINE`, `PLAYERS_UNKNOWN` and `STATUS_UNKNOWN`. Only the first observation establishes that the server is empty.

## Permission and confirmation are separate

```sh
node demo.mjs player stop 2 confirm
node demo.mjs admin stop 2
node demo.mjs admin stop 2 confirm
```

The player still gets blocked. The admin has permission but must confirm before the decision changes to `stop-countdown`. With an unknown count and a known online server, an authorized admin can also confirm a countdown. An unreachable server blocks both stop paths.

## Try other cases

Choose a role (`guest`, `player`, `admin`), an action (`start`, `stop`, `restart`), then a nonnegative player count or `offline`, `starting`, `unknown` or `unreachable`. Append `confirm` to acknowledge a possible interruption. The simulated roles are examples. Production permissions are configurable.

The resolver combines role and individual grants, then applies personal denials. The owner has a separate override. The CLI deliberately offers no owner identity.

[Home](Home.md) · [Release process](Release-process.md)
