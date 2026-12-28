<p align="center">
  <a href="https://supportium.itsthesa.com"><img src="docs/pictures/cover.svg" width="100%" alt="Supportium: support that points at the answer. Open source, for any website."></a>
</p>

<p align="center">
  <a href="https://supportium.itsthesa.com"><img src="docs/pictures/see.svg" height="52" alt="See it working"></a>
  &nbsp;
  <a href="#run-it"><img src="docs/pictures/run.svg" height="52" alt="Run it yourself"></a>
</p>

<p align="center">
  <a href="https://github.com/Knownassa/supportium/releases/latest"><img src="https://img.shields.io/github/v/release/Knownassa/supportium?color=c6de41&amp;labelColor=0b2328&amp;label=version" alt="Newest version"></a>
  <a href="https://github.com/Knownassa/supportium/actions/workflows/check.yml"><img src="https://img.shields.io/github/actions/workflow/status/Knownassa/supportium/check.yml?branch=main&amp;label=tests&amp;labelColor=0b2328" alt="Tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-c6de41?labelColor=0b2328" alt="License: Apache 2.0"></a>
  <a href="https://github.com/Knownassa/supportium/stargazers"><img src="https://img.shields.io/github/stars/Knownassa/supportium?style=flat&amp;color=c6de41&amp;labelColor=0b2328&amp;logo=github&amp;logoColor=white" alt="GitHub stars"></a>
  <a href="https://www.producthunt.com/products/supportium"><img src="https://img.shields.io/badge/Product%20Hunt-Supportium-c6de41?labelColor=0b2328&amp;logo=producthunt&amp;logoColor=white" alt="Supportium on Product Hunt"></a>
  <br>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/Node.js-22.18%2B-c6de41?labelColor=0b2328&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js 22.18 or newer"></a>
  <a href="Dockerfile"><img src="https://img.shields.io/badge/Docker-ready-c6de41?labelColor=0b2328&amp;logo=docker&amp;logoColor=white" alt="Runs in Docker"></a>
  <a href="https://supportium.itsthesa.com/docs/"><img src="https://img.shields.io/badge/docs-read%20them-c6de41?labelColor=0b2328" alt="Read the docs"></a>
  <a href="https://supportium.itsthesa.com/roadmap/"><img src="https://img.shields.io/badge/roadmap-what%20comes%20next-c6de41?labelColor=0b2328" alt="Roadmap"></a>
  <a href="https://github.com/Knownassa/supportium/issues"><img src="https://img.shields.io/github/issues/Knownassa/supportium?color=c6de41&amp;labelColor=0b2328" alt="Open issues"></a>
  <a href="https://discord.gg/tCdppKpEgq"><img src="https://img.shields.io/badge/Discord-join%20the%20chat-c6de41?labelColor=0b2328&amp;logo=discord&amp;logoColor=white" alt="Supportium on Discord"></a>
</p>

<p align="center">
  <a href="https://ko-fi.com/G2G8G6CYN"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support Supportium on Ko-fi"></a>
</p>

Supportium puts a support bot on your website. It answers from your knowledge base, moves a cursor of its own to the button a visitor is looking for, and tells you what to write down next.

One small Node.js app, one database file, one line on your website. It works without an AI key, and gets better with one.

<br>

<img src="docs/pictures/how.svg" width="100%" alt="Three steps. It reads your articles first: how long is delivery? Prints leave our lab in 2 working days. It points at the right button: a cursor on Gift receipt. It learns what you left out: a solved question becomes an article you can add.">

## What you get

**Answers people can check.** Every question goes to your articles first, and the reply names the one it came from. Give it your website's address and it reads your pages, then looks at them again once a week. Add articles, or PDF, Word, Excel and text files, for the rest.

**A guide on the page.** The bot's cursor moves to the right button and leaves a comment beside it. It points, and the visitor does the pressing. While it guides, a thin border goes around the page, with the bot's name, the steps and a Stop button in a notch at the top. The cursor never points at something that deletes or cancels: the bot says so and offers a person.

**Learning you approve.** When a bot solves something your articles lack, the visitor presses Done, emoji fly, and a draft waits for you. When it has no answer, you get a draft for that too. Approve it, and every bot uses it from the next question.

**A real person when it matters.** A visitor fills in a short ticket. Someone from your team joins, and the chat shows them: their picture, their name and what they do. Answer from the dashboard, or in the ticket's own thread in Slack. A ticket that nobody writes in closes after the days you choose. [Tickets, teams and Slack](docs/people.md). Snooze a ticket until a day you pick, and it comes back sooner when the visitor writes.

**A help center from the same articles.** Write in an editor with headings, steps, pictures and tip boxes. Choose who can read each article: everyone, or only your bots.

**Files, screenshots and voice.** Visitors add or paste a picture, take a screenshot of the part they mean, or record a message. Before a bot or a person sees a visitor's screen, the visitor sees the picture and says yes or no, and the answer is on record. Every file is checked before anyone can open it, and a virus scanner or an API of your own can look too. Keep them on your server, or in your own S3 storage. [What is checked](SECURITY.md#files-that-people-send), [your own check and storage](docs/files.md).

**Your brand.** Your colour is the main colour of every chat. It also shows on the help center, with your logo, and your icon on the browser tab.

**Every token, counted.** Analytics shows what bots solved alone, and the tokens and cost of every day, bot and model. It also lists the chats that used the most.

**A message field that helps.** Type `/` for commands and saved replies, put in the article that answers the question, let your AI model fix or translate what you wrote, and leave notes that only your team reads.

**Mail through your own service.** Invites, new tickets, forgotten passwords, and your reply to a visitor who already left.

## Nine skills built in

<img src="docs/pictures/skills.svg" width="100%" alt="The cursor of the bot Supportium points at the empty City field of an address form and says: this is still empty.">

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

## One main bot, and everyone it brings in

<img src="docs/pictures/team.svg" width="100%" alt="One main bot and two that it brings in. Supportium opens every chat. Dak takes orders, delivery and damaged parcels. Hishab takes payments, invoices and refunds.">

Your website has one chat, and the main bot opens it. It answers what it can, and brings in another bot or a real person when the question is theirs.

Need a new bot? Tell the main bot: "Make a bot for returns and refunds". It writes the name, the job and the instructions. You read it, change what you like, and put it to work with one press. Each bot has every skill, or only the ones you pick for it.

## A dashboard like a chat app

<a href="https://supportium.itsthesa.com/#demo"><img src="docs/pictures/dashboard.png" width="100%" alt="The dashboard: bots listed like chats, with what needs an answer in the middle"></a>

Your bots and visitors are listed like people you message. The main bot tells you what needs you. Ask it what a visitor would, teach it something new, or tell it how a bot should work. [Try the demo](https://supportium.itsthesa.com/#demo).

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer.

```sh
git clone https://github.com/Knownassa/supportium.git
cd supportium
npm install
npm run build
npm start
```

The terminal prints a link. Open it and sign up with your name, your email and a password. Six short steps follow:

1. **Your business:** its name, what you do, and your website
2. **Your main bot:** its name, its colour and how it talks
3. **What it knows:** write an answer, add your files, or read a page you already have
4. **AI model:** pick one, or go on without
5. **Try it:** ask it something, and teach it what it did not know
6. **Your website:** one line to paste, and a sign that it works

Skip what you like and come back to it later. [Try the first steps with an example](https://supportium.itsthesa.com/#start), or read [the docs](https://supportium.itsthesa.com/docs/).

Prefer Docker? Run `docker compose up --build`.

## Put it on your website

The last of the six steps does this with you. For another website later:

1. In **Settings**, add your website's address to the list of sites that can show the chat.
2. Copy the line from **Settings**, **Chat on your website**.
3. Paste it before the end of the body on every page. It is the same line everywhere:

```html
<script src="https://support.example.com/widget.js" defer></script>
```

For a mobile app, open `https://support.example.com/chat` instead: there the chat fills the screen. [More ways to use it as a page](docs/website.md#as-a-page-for-a-mobile-app)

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

This is version 1.8.2. See [what changed](CHANGELOG.md), [what is tested and what is planned](docs/plan.md), and [how to help](CONTRIBUTING.md). Questions and ideas are welcome on [Discord](https://discord.gg/tCdppKpEgq).

Read [SECURITY.md](SECURITY.md) before you put Supportium on a public address.

## Licence

[Apache 2.0](LICENSE)
