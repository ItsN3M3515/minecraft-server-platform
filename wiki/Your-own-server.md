# Your own server

*Idea by [@tomastr15](https://github.com/tomastr15).*

[Download and open the start file](../README.md#set-it-up) first. This page helps with the answers.

![The setup page](../images/setup.png)

## Where does it run?

### This computer

1. Choose your server under **Servers found**. If it is not there, copy the full path of the folder that contains `server.properties` into **Folder of the server**.
2. Choose the **memory**. 4 GB fits most servers. Leave at least a quarter of the computer's memory free.
3. If the server never ran before, read the [Minecraft EULA](https://aka.ms/MinecraftEULA) and tick the box if you agree.

**Stop the server first if it is running.** The website can only control a server that it started itself.

You need Java, as for any Minecraft server. [adoptium.net](https://adoptium.net) has it for free. Vanilla, Fabric, Quilt, Paper, Purpur, Spigot, Forge and NeoForge are recognised. For anything else, open **Start command** and paste the line from your own start script. Put quotes around names with spaces.

### exaroton

1. Open [your exaroton account](https://exaroton.com/account/) and create an API key.
2. Paste it, press **Find servers** and choose the server.

Starting the server spends your credits, as it does on their website.

### Rented server

This works with hosts that use the Pterodactyl panel, often under their own name.

1. Copy the address of the panel, for example `https://panel.example.com`.
2. In the panel, open **Account**, then **API Credentials**, and create a key. It starts with `ptlc_`.
3. Paste both, press **Find servers** and choose the server.

No such page in your panel? Ask the host whether they offer the *Pterodactyl client API*. If not, use RCON.

### Another computer

This uses RCON, which every Minecraft server has.

1. In `server.properties`, set `enable-rcon=true` and a long `rcon.password`, then restart the server.
2. Fill in the address of the server, the address of RCON (port 25575 unless you changed it) and the password.

RCON is not encrypted: for another computer, use a VPN or an SSH tunnel and never open its port to the internet. RCON cannot start a server that is off. Files, mods, backups, the leaderboard, the allowlist and bans need the server's folder on the same computer as the website.

### Aternos

Not possible. Aternos has no official API, and its staff [say](https://board.aternos.org/thread/149583-aternos-api/) that automating the website gets accounts banned. You can download your world there and upload it to another host.

## Let friends in

At first only your own computer can open the website. Friends need an address that starts with `https://`. Your computer has to stay on.

### With Tailscale: free, no domain needed

1. Install [Tailscale](https://tailscale.com/download) and log in.
2. In a terminal, run `tailscale funnel --bg 8790`. The first time, it shows a link where you allow it. Then it prints your address, like `https://my-computer.example.ts.net`. It can take ten minutes until it works.
3. Close the website, open `settings.bat` or run `sh start.sh settings`, open **Web address for friends** and paste the address.

`tailscale funnel reset` closes it again. If your website uses another number than 8790 in its own address, use that one.

### With your own domain

Use a [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/get-started/) with the service address `http://127.0.0.1:8790`, or a web server such as [Caddy](https://caddyserver.com/docs/quick-starts/reverse-proxy) on the same computer. Then do step 3 above. The website must receive its own name in the `Host` header, and the visitor's address as the last one in `X-Forwarded-For`; Caddy does both by itself.

*These routes follow the official instructions of each service. They have not been tried with this website yet.*

### Give them a rank

1. Send your friend the address. They choose **Create an account**.
2. On the page **Ranks**, choose a rank for them.

| Rank | Can do |
| --- | --- |
| Visitor (no rank) | See the public pages |
| Player | See the address, start, stop when nobody is online |
| Admin | Also stop while people play and restart, with a countdown |
| Co-owner | Everything, including files, mods, backups and ranks |

You can change what each rank may do. **Co-owner can run programs on the computer with the server**, so choose well.

A login that looks unusual can wait for your approval. Approve it on the website, or on the computer itself with [the command](#commands) `logins`.

## Common problems

| What you see | What to do |
| --- | --- |
| Windows warns about `start.bat` | *More info*, then *Run anyway*. Or right-click the ZIP before extracting, *Properties*, *Unblock*. |
| "Extract the ZIP first" | Right-click the ZIP, *Extract All*, and open `start.bat` in the new folder. |
| Nothing opens in the browser | Copy the address from the window into the browser. |
| "This setup link was already used" | Close the window and open the start file again. |
| "Java is missing" | Install it from [adoptium.net](https://adoptium.net), then open the start file again. |
| The server starts and stops at once | Read the page **Console**. Often the Java version is too old for that Minecraft version. |
| "The key or password was refused" | Create a new key and copy all of it. |
| You forgot your password | Run [the command](#commands) `password`. |
| The website cannot stop a running server | It was started outside the website. Stop it once, then start it on the website. |

## Updates and moving

Everything of yours is in the folder `private`: settings, accounts and backups. To update, download the new release and copy `private` into the new folder. Close the website first.

Backups are kept on the computer that runs the website. It keeps the newest 20 and every backup that has a name. Copy important ones to another place too: a backup on the same disk does not survive a broken disk.

## Commands

- **Windows:** open the folder, click its address bar, type `cmd` and press Enter. Then type `start.bat` and the command, for example `start.bat password`.
- **Mac and Linux:** in a terminal in the folder, type `sh start.sh` and the command, for example `sh start.sh password`.

| Command | What it does |
| --- | --- |
| `password` | Sets a new password for the owner |
| `logins` | Shows logins that wait, to approve them |
| `settings` | Opens the setup page again |
| `demo` | Starts a made-up server |
| `setup` | Asks the setup questions as text, for a computer without a screen |
| `start` | Starts without opening a browser |

With `PANEL_HOME` you choose another place than `private`. In `private/config.json` you can also set a BlueMap (`map`), a Discord bot (`discord`), Cloudflare Turnstile (`turnstile`), the `port` and `backups.keep`.

[Home](Home.md) · [Security](../SECURITY.md)
