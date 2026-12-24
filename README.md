<p align="center">
  <a href="https://supportium.vercel.app"><img src="docs/pictures/cover.svg" width="100%" alt="Supportium: support that points at the answer. Open source, for any website."></a>
</p>

<p align="center">
  <a href="https://supportium.vercel.app"><img src="docs/pictures/see.svg" height="52" alt="See it working"></a>
  &nbsp;
  <a href="#run-it"><img src="docs/pictures/run.svg" height="52" alt="Run it yourself"></a>
</p>

Supportium puts a support bot on your website. It answers from your knowledge base, moves a cursor of its own to the button a visitor is looking for, and tells you what to write down next.

One small Node.js app, one database file, one line on your website. It works without an AI key, and gets better with one.

<br>

<img src="docs/pictures/how.svg" width="100%" alt="Three steps. It reads your articles first: how long is delivery? Prints leave our lab in 2 working days. It points at the right button: a cursor on Gift receipt. It learns what you left out: a solved question becomes an article you can add.">

## What you get

**Answers people can check.** Every question goes to your articles first, and the reply names the one it came from. Write articles, import a web page, or add text files.

**A guide on the page.** The bot's cursor moves to the right button and leaves a comment beside it. It points, and the visitor does the pressing.

**Learning you approve.** When a bot solves something your articles lack, or has no answer, a draft waits for you. Approve it, and every bot uses it from the next question.

**A person when it matters.** A visitor can ask for one at any time. You hear about it in Slack or Discord, and reply from the dashboard.

## Nine skills built in

<img src="docs/pictures/skills.svg" width="100%" alt="The cursor of the bot Nila points at the empty City field of an address form and says: this is still empty.">

They rest on what Supportium has: a cursor of its own, bots that work as a team, and drafts that wait for you. Every bot has them from the first day, and each has a switch.

| For your visitors | What it does |
| --- | --- |
| **Show people around** | Makes a tour of the page they are on, without a walkthrough from you |
| **Find what a form is missing** | Goes to each empty or wrong field and says what it needs |
| **Explain what someone points at** | Answers about that one thing on the page |
| **Notice when someone is stuck** | Offers help after a button is pressed again and again, or a form is refused twice |
| **Ask a teammate** | Works out a two-part question with another bot, and sends one answer |

| For you | What it does |
| --- | --- |
| **Brief the person who takes over** | Tells you what they want and what was tried |
| **Learn a path by watching you** | Records a walkthrough while you press your way through your own site |
| **Keep a path that worked** | Turns a way the bot found by itself into a skill |
| **Notice a path that broke** | Tells you which stop visitors cannot find any more |

Write your own next to them. A skill is a job written down once: it can walk a visitor through the page, collect details in a short form, or call an address of yours. Yours are plain `SKILL.md` files, so you can share them. [More about skills](docs/skills.md).

## One bot, or a team

<img src="docs/pictures/team.svg" width="100%" alt="A group of three bots. Nila greets people and answers first. Dak takes orders, delivery and damaged parcels. Hishab takes payments, invoices and refunds.">

Start with a single bot that does everything. When it gets busy, make a group: the first bot greets people and passes each question to the one that knows it best.

## A dashboard like a chat app

<a href="https://supportium.vercel.app/#dashboard"><img src="docs/pictures/dashboard.png" width="100%" alt="The dashboard: bots and groups listed like chats, with what needs an answer in the middle"></a>

Your bots, groups and visitors are listed like people you message. Open a bot to see what it needs from you, ask it what a visitor would, or teach it something new. [Try it with sample data](https://supportium.vercel.app/#dashboard).

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer.

```sh
git clone https://github.com/Knownassa/supportium.git
cd supportium
npm install
npm run build
npm start
```

Open <http://localhost:4100>. The terminal prints a setup code, which you enter once to create the owner's password.

Prefer Docker? Run `docker compose up --build`.

## Put it on your website

1. In **Settings**, add your website's address to the list of sites that can show the chat.
2. Open a bot or group and copy its line of code from **Details**.
3. Paste it before the end of the body on every page:

```html
<script src="https://support.example.com/widget.js" data-bot="bot_..." defer></script>
```

[What the guide can see, and how to keep parts of a page private](docs/website.md)

## Connect an AI model

Without a model, bots quote your articles, run your skills and point at the page. With one, they understand any wording and solve new problems.

In **Settings**, press a provider and pick a model from its list:

- **Online, with your own key:** Claude, OpenAI, OpenRouter, Gemini, Groq, Mistral, DeepSeek, Grok, Together, or any OpenAI-style address
- **On your own computer:** Ollama or LM Studio, with no key
- **Your own subscription:** a ChatGPT plan, Codex or Claude Code. These answer you in the dashboard, and never your visitors, because the plans are for one person

Each bot can have its own model, and a backup steps in when one fails. Keys are encrypted before they are stored, and a daily limit on AI replies keeps the bill in check. [More about models](docs/models.md).

## Work on it

```sh
npm run dev         # server and dashboard with live reload, on port 4101
npm test            # the core and the server
npm run test:page   # the website, the chat, the guide and the dashboard in a simulated page
npm run build:site  # the website as one file, dist-site/index.html, for any static host
```

<details>
<summary><b>Where things are</b></summary>

| Folder | What is in it |
| --- | --- |
| `src/core` | How bots think, search, learn and store. No server code, so it runs anywhere |
| `src/server` | The Node server, database, key storage and AI providers |
| `src/widget` | The chat and the second cursor, in plain TypeScript |
| `src/dashboard` | The owner's dashboard, in React |
| `src/site` | The website: landing page, example shop and a dashboard with sample data |

While `npm run dev` is running, an example shop with the chat on it is at <http://localhost:4101/example.html>. The website's words are in `src/site/landing.ts`.

</details>

This is version 1.1. See [what changed](CHANGELOG.md), [what is tested and what is planned](docs/plan.md), and [how to help](CONTRIBUTING.md).

Read [SECURITY.md](SECURITY.md) before you put Supportium on a public address.

## Licence

[Apache 2.0](LICENSE)
