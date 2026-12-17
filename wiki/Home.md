# Operating a server that sleeps

A friend wants to play, the game host is asleep, and the owner is away. The website has to accept a request before the machine that will carry it out is even online.

1. [Architecture](Architecture.md) follows a start request from the website to the game.
2. [Stop decisions](Stop-decisions.md) walks through an experiment with two players online and a missing status report.
3. [Panel walkthrough](Walkthrough.md) shows what a player sees and where the owner reviews backups.
4. [Operations](Operations.md) traces a world save and explains the limits of the monitoring signals.
5. [Release process](Release-process.md) explains how to reproduce a published demo and understand its version.

The code examples run in a terminal from the main repository root. The wiki describes the private deployment at a high level. All demo inputs are synthetic.
