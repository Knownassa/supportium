# Security

## Report a problem

Please report it privately, through **Report a vulnerability** on the repository's Security tab, and not in a public issue.

## Before you go public

- Serve Supportium over HTTPS, behind a proxy such as Caddy or nginx. Set `TRUST_PROXY=1` only when such a proxy is in front of it.
- Set `SUPPORTIUM_SECRET` to a long random value, and keep a copy. It encrypts your provider keys and your mail password. Without it, Supportium makes a `secret.key` file in the data folder.
- Back up the data folder. It holds your articles and your visitors' chats.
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
- Pictures of a visitor's page are drawn without what was typed and without parts marked `data-supportium-private`, go to your AI provider, and are not stored
- Subscriptions refused for visitors, both when settings are saved and when a question comes in
- Codes for recording a path that work once, for one skill, for 30 minutes. They can change that skill's stops and nothing else
- Web page import that refuses private network addresses
- Visitor messages, articles and page text go to the model as content, and a bot has no tool that can change your settings or articles

## What to know

- A model can be wrong, and a visitor can try to talk it into something. Do not give a skill an address that can do harm without its own checks.
- A notice carries the visitor's question to the service you chose, such as Slack. With Slack connected, a ticket's thread holds the visitor's name, email and everything they write after it.
- Anyone who can write in your Slack channel can answer visitors, unless you switch on **Only people on the team can answer** in Settings. Use a channel that only your team is in.
- Set **Old chats** in Settings if you do not want to keep what visitors wrote.
- Codex and Claude Code run on your server as the user that runs Supportium, in an empty folder and with their tools switched off. Only the owner's own chats reach them.
- With a model connected, questions, matching articles and page labels are sent to that provider. With **Look at the visitor's screen** on, a picture of the page can go too. Mark what must stay private.
- **Look up prices** in Analytics asks OpenRouter for its public price list. Nothing about you or your visitors goes along.
