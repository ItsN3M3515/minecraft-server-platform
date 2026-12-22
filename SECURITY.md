# Security and privacy

## What the website protects

- **It answers only on your own computer.** It refuses any other setting. To let others in, a program that provides https has to stand in front of it.
- **Keys stay with you.** API keys, the RCON password and the website's own keys are in the folder `private`. No page ever receives them. On Mac and Linux the website refuses to start when other users of the computer can read them. On Windows, your user account protects them.
- **Passwords** are stored so that they cannot be read back. Guessing is slowed down and then blocked, and a login that looks unusual waits until you approve it.
- **Every action is checked twice:** when it is asked for, and again by the part that talks to the server.
- **Secrets in files are hidden.** Passwords in `server.properties` and player addresses in logs are not shown, also not after a file is renamed or deleted.
- **Setup** works through a link that can be used once, on the same computer only.
- **Node.js**, when the start file downloads it, is compared with the checksum published by nodejs.org. A different file is not installed.

## What it cannot protect

- **"Change files" and "install mods" are rights to run programs.** A mod is a program. When the server runs on your computer, those programs run as you. Only give these rights, and the rank Co-owner, to people you trust with the computer.
- **The console can do anything in the game.** Reading it also shows the chat.
- **RCON is not encrypted.** Use it on the same computer, inside a VPN or through an SSH tunnel. Never open its port to the internet.
- **An API key can control everything in that host account.** If the folder `private` ever leaks, delete the key at the host and create a new one.
- **Anyone who can open the website can create an account.** It has no rights until you give it a rank.

If you forget your password, `sh start.sh password` (Windows: `start.bat password`) sets a new one from the computer itself. It also removes passkeys and authenticators from your account and logs every device out.

The program was reviewed by its authors, AI agents included. No outside company has audited it.

## The simulator

The simulator trusts synthetic inputs for teaching. Anyone can select an admin role. Never use it as an authentication service or connect its output to a privileged command.

## Report a problem

Keep reports free of player records, private addresses, world files, credentials and real logs. For a sensitive finding, use GitHub private vulnerability reporting when available. If unavailable, open an issue requesting a private contact channel without disclosing the finding.

Only use fictional reproduction steps in public issues.
