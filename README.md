# Supportium

Open source support bots for your website. A Supportium bot answers from your knowledge base, shows visitors around the page with a second cursor, and tells you what to write down next.

**[See it working](https://supportium.vercel.app)**: a live bot, an example shop and a dashboard with sample data.

![A bot's cursor pointing at the Gift receipt button in an example shop, with a comment beside it](docs/pictures/guide.png)

This is version 0.1, the first working version. [What works and what is planned](docs/plan.md).

## What it does

- **One bot or a group.** A single bot can do everything. In a group, the lead greets the visitor and passes each question to the bot that knows it best.
- **Your knowledge base, always first.** Every question is looked up in your articles before a bot answers, and the answer names the article it came from. Write articles, import a web page, or add text files.
- **Skills.** A skill is a job written down once: when to use it and what to do. It can walk a visitor through the page, collect details in a short form, or call an address of yours. Skills import and export as `SKILL.md` files.
- **A guide on the page.** The bot's own cursor moves to the right button and leaves a comment beside it. It points, and the visitor does the pressing.
- **A dashboard like a chat app.** Your bots, groups and visitors are listed like people you message. Open a bot to see what it needs from you, ask it what a visitor would, or teach it something new.
- **Learning you approve.** When a bot solves something your knowledge base lacks, or has no answer, a draft article waits for you. Approve it and every bot uses it from the next question.
- **People.** A visitor can ask for a person at any time. You reply from **Visitors**.

![The dashboard: bots and groups listed like chats, with what needs an answer in the middle](docs/pictures/dashboard.png)

Supportium works without an AI model: it then quotes your articles, runs your skills and points at the page. Connect a model and it understands any wording and solves new problems.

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

Or with Docker:

```sh
docker compose up --build
```

An example shop with the chat on it is at <http://localhost:4100/example.html> while `npm run dev` is running.

## Put it on your website

1. In **Settings**, add your website's address to the list of sites that can show the chat.
2. Open a bot or group and copy its line of code from **Details**.
3. Paste it before the end of the body on every page:

```html
<script src="https://support.example.com/widget.js" data-bot="bot_..." defer></script>
```

[More on adding it, and on what the guide can see](docs/website.md).

## Connect an AI model

In **Settings**, choose a provider and paste your key. It is encrypted before it is stored and is never shown again. Supportium speaks to Anthropic, and to any provider with an OpenAI-style address, such as OpenAI, OpenRouter, Gemini, Groq, or Ollama on your own computer.

The provider charges you for what your bots use. Settings has a daily limit on AI replies. After it is reached, bots keep working from your articles and skills.

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/core` | How bots think, search, learn and store. No server code, so it runs anywhere |
| `src/server` | The Node server, database, key storage and AI providers |
| `src/widget` | The chat and the second cursor, in plain TypeScript |
| `src/dashboard` | The owner's dashboard, in React |
| `src/site` | The website: landing page, example shop and a dashboard with sample data |

```sh
npm run dev         # server and dashboard with live reload, on port 4101
npm test            # the core and the server
npm run test:page   # the website, the chat, the guide and the dashboard in a simulated page
npm run build:site  # the website as one file, dist-site/index.html, for any static host
```

The website's words are in `src/site/landing.ts`. `REPO` there is the link to the code. The live website is put online from [supportium-landing-page](https://github.com/Knownassa/supportium-landing-page), a copy of this code.

## Safety

Read [SECURITY.md](SECURITY.md) before you put Supportium on a public address.

## Licence

[Apache 2.0](LICENSE)
