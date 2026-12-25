# Security

## Report a problem

Please report it privately, through **Report a vulnerability** on the repository's Security tab, and not in a public issue.

## Before you go public

- Serve Supportium over HTTPS, behind a proxy such as Caddy or nginx. Set `TRUST_PROXY=1` only when such a proxy is in front of it.
- Set `SUPPORTIUM_SECRET` to a long random value, and keep a copy. It encrypts your provider keys and your mail password. Without it, Supportium makes a `secret.key` file in the data folder.
- Make a backup in Settings now and then, or copy the data folder. It holds your articles and your visitors' chats.
- Set a daily limit in Settings, and a spending limit with your provider.

## What is in place

- A setup code in the server's terminal, so a stranger cannot sign up on a new install. Sign-up closes after the first owner
- Teammates get a link that works once, for a week, and pick their own password. They can read and answer visitors' chats, and every other request of theirs is refused
- Replies from Slack count only with Slack's signature, less than five minutes old, and only from the thread of a ticket in the channel you chose
- One answer for a wrong email and a wrong password, and a limit on wrong tries
- Passwords stored with scrypt, sessions stored as hashes, and an HttpOnly cookie
- A list of websites that may show the chat, and limits on how often anyone can write
- Provider keys, the keys of your Slack app, the password of your mail service and the address for notices encrypted at rest. A provider key or mail password is dropped when its server changes
- Links for a forgotten password work once, for an hour, and the form gives the same answer whether or not the email has an account
- Articles are private until you mark them as public, and the help center shows only those. What an article holds is cleaned before it is shown, so it cannot run a script
- Pictures of a visitor's page are drawn without what was typed and without parts marked `data-supportium-private`, go nowhere until the visitor has seen them and pressed **Share**. Then your AI provider gets it, and it stays with the chat until the chat is deleted. Every answer is on record
- Subscriptions refused for visitors, both when settings are saved and when a question comes in
- Codes for recording a path that work once, for one skill, for 30 minutes. They can change that skill's stops and nothing else
- Web page import that refuses private network addresses
- Visitor messages, articles and page text go to the model as content, and in a visitor's chat a bot has no tool that can change your settings, bots or articles. Only your own chat with the main bot can propose a new or changed bot, and it starts working when you press the button

## Files that people send

Files in chats come from strangers, so nobody can open one before it was checked. The same checks hold for files from your own team.

**Always on**

- What a file is goes by its bytes, never by its name or by what the browser says. Its name gets the ending that fits
- Taken: JPG, PNG, WebP and GIF pictures, voice messages, and plain text such as a log or a CSV. Everything else is refused: programs, scripts, web pages, SVG, archives and disk images
- Pictures come out as a clean copy: only the picture, without where it was taken, without notes, and without anything hidden behind it
- PDF files with scripts, files inside them, or things that start by themselves are refused. So are Office files with macros or parts they fetch from elsewhere, and packed files that unpack without end
- At most 10 MB a file and five files a message, with a limit on how many one visitor can send in ten minutes
- Files are encrypted at rest, on your server or in storage of your own, away from the database, under names that say nothing. They are only sent to the two sides of that chat, as a download that a browser may not run, and they go when the chat is deleted
- Each file has a checksum (SHA-256) from the moment it was checked. It is compared every time the file is opened, so a file that was changed or swapped where it is kept stays closed. You can block a file by its checksum
- The viewer in the dashboard shows files without running anything in them. PDF files are drawn by PDF.js without scripts, forms or WebAssembly, and of Office files only the words are read

**With a virus scanner**

Connect [ClamAV](https://www.clamav.net), which is free, by setting `CLAMAV` to its address, such as `clamav:3310`, or to the path of its socket. With Docker, two lines in a `.env` file start one beside Supportium: `COMPOSE_PROFILES=scan` and `CLAMAV=clamav:3310`. It needs about 3 GB of memory.

Every file then goes through it as well. When it does not answer, no file gets through. PDF, Word, Excel and PowerPoint files are only taken when a scanner is connected, or a check of your own that stopped the test virus.

**With a check of your own**

An API of yours, or a service such as Cloudmersive, can look at every file too. Connect it in Settings, under **Files and safety**. Its key is kept encrypted, never follows a change of address and never follows a redirect. When it does not answer, or answers with anything but a clear yes, no file gets through. [How it works](docs/files.md).

**Where files are kept**

On your server, or in S3 storage of your own. A file is encrypted before it leaves for the storage, and is deleted there when its chat is deleted.

No check finds everything. Open files from strangers with the same care as files from a mail.

## Backups

A backup from Settings holds everything, also the secret that your keys and files are encrypted with. It is locked with your password (scrypt and AES-256-GCM), so the file alone tells nobody anything. Only the owner can make one or put one back, making one asks for the password again, and its download address works once, for a minute. A file that is damaged, cut short or changed is refused before anything here is touched.

## What to know

- Once a day Supportium asks GitHub for the public list of its releases, to tell you about a newer one. Nothing about you, your visitors or your version goes along. Switch it off in Settings under **Updates**, or with `UPDATE_CHECK=off`. It never updates itself.
- A model can be wrong, and a visitor can try to talk it into something. Do not give a skill an address that can do harm without its own checks.
- A notice carries the visitor's question to the service you chose, such as Slack. With Slack connected, a ticket's thread holds the visitor's name, email and everything they write after it.
- Anyone who can write in your Slack channel can answer visitors, unless you switch on **Only people on the team can answer** in Settings. Use a channel that only your team is in.
- Set **Old chats** in Settings if you do not want to keep what visitors wrote.
- Codex and Claude Code run on your server as the user that runs Supportium, in an empty folder and with their tools switched off. Only the owner's own chats reach them.
- With a model connected, questions, matching articles and page labels are sent to that provider. With **Ask to see the visitor's screen** on, a picture of the page can go too, once the visitor agrees. Mark what must stay private.
- With a file check of your own connected, every file goes to that service. With storage of your own connected, encrypted files lie there.
- **Look up prices** in Analytics asks OpenRouter for its public price list. Nothing about you or your visitors goes along.
