# Changelog

## 2.0.6

- Production deployments checked: 1. Refreshed the offline camera settings from the latest live assets.

## 2.0.5

The website, the host programs and their tests are easier to read. Two old bugs are fixed.

**Fixes**

- A download or upload never finished when the host gives no files. It is now refused right away.
- After an answer that belonged to another report, the website could show old server facts for up to five minutes. The host now sends them again.

## 2.0.4

Fixes for old bugs. No page gets a new design.

**Accounts**

- The password of a new account could appear again on the page when you left while the account was being made. It is now shown only on the page where you made it.
- A signed request from the last minute could be accepted a second time after the website restarted.
- Answers to the login, passkey and player code pages that arrive after you left the page no longer change the page that is open.

**Uploads and files**

- A double click could start two uploads.
- A world archive that was cut off could be accepted as complete. It is now refused.
- Text typed in a file while it was being saved could be lost.

**Pages**

- The power buttons could stay on "busy" when the connection was lost. They now lock and ask you to refresh the status.
- The console could show old lines late after you sent a command or left the page.
- The world map always had the title "Survival". It now shows the name of your server.
- Requests with something other than text where text is needed are refused.

## 2.0.3

The code of the pages is rewritten so that people can read it. Pages look and work as before.

- One file per subject, clear names, and comments that say why.
- On Windows, files in subfolders of the pages are found whichever way the folder names are written.
- The pages are now about 180 small scripts. Over a slow connection the first visit takes longer: about half a second more in a test with 60 ms per answer.

## 2.0.2

Twelve fixes. No page gets a new design.

**Worlds and backups**

- Uploading a world over a damaged one (without `level.dat`) deleted the damaged world for good. It is now set aside first, and the page says where it is.
- Closing the website during a backup could leave autosave off on exaroton, Pterodactyl and RCON servers. The website turns it on again before it closes. It cannot do that when it is killed outright.
- Uploading a large world could show "failed" although it had worked.
- A backup, restore or upload that was cut off left a large unfinished file or folder on the disk. It is removed at the next start of the website. Finished backups are not touched.
- After a restart of the website, a backup or restore was shown as loading for ever. The page now says that the result is unknown.

**Files and settings**

- Text typed in a file could be lost when the page refreshed. It stays until you save or discard it. A first empty line is no longer lost either.
- Saving a file with an older text encoding damaged its accented letters. Such files can now be read but not changed on the website. This includes changing settings when `server.properties` is one of them.
- The server description showed extra backslashes, and every save added more.
- Passwords in `server.properties` are now also hidden when the line is written with spaces or a colon. Before, everyone whose rank can open files could read them. By default those are the owner and co-owners.

**Pages**

- When the server's computer does not answer, pages say OLD READING instead of LIVE. The Console says NO ANSWER, LAST LOG.
- When Start, Stop or Restart is refused, the reason is shown for 15 seconds.
- The leaderboard showed 0 hours played for Minecraft versions before 1.17.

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
