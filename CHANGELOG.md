# What changed

## 1.5.0, 24 December 2026

### A new chat

- **A new look:** a welcome in the bot's colour with the bots looking over the edge, the questions people often ask as a list, and answers that read like text instead of bubbles. It folds to a slim line once a visitor starts talking
- The line at the bottom leads to Supportium's website

### A faster guide that shows it is guiding

- **Faster:** with an AI model, the bot answers and starts its cursor in one step instead of two, and the cursor itself sets off sooner
- **A border with a notch:** while a bot guides, a thin border in its colour goes around the page. A notch at the top says who is guiding and how far along it is, and stops it. The page gets a little smaller, so the border covers nothing. Prefer your page as it is? Switch off **Shrink the page while a bot guides** in Settings
- **It can look:** an AI model that takes pictures can see the page as a picture when the names on it are not enough. What people typed and private parts are left out

### Analytics

- Chats, what bots solved alone, whether it helped, tokens and cost, for 7, 30 or 90 days, for each bot and model
- **Token usage:** what was read new, read from cache and written, for each day. It shows what the tokens were for, what a reply and a chat take, how much of your daily limit is gone, and which chats used the most. Each chat shows its own tokens too
- Set a price for a model yourself, or look prices up in OpenRouter's public list

### Articles worth reading, and a help center

- **A real editor:** headings, steps, pictures, tip boxes, a menu when you press `/`, and an AI model that can improve a text and take it back
- **Help center:** your articles as public pages at `/help`, with search, collections, your logo and colour, and the chat. You choose who can read each article: everyone, only your bots, or nobody yet
- Answers in the chat link to the public article they came from

### Teams, Slack and mail

- **Teams:** groups of people, such as Billing. A team gets the tickets of its bots, and only its people see them. Move a ticket to another team beside its chat
- **Slack:** a team can have a channel of its own. People are matched to their Slack account by email, or you pick it. Replies can be limited to people on the team
- **Mail:** connect your own mail service (SMTP). Teammates get their link, the team hears about new tickets, a visitor who left gets your reply, and a forgotten password can be reset

### Settings

- A panel at the side, with a part for each thing, in place of the shortcuts at the top
- **Chat on your website** has the line to copy, for whichever bot or group should open

### When you update

- Your articles stay between you and your bots until you make them public
- **Look at the visitor's screen** is off until you switch it on, under **AI model** in Settings
- To match people in Slack, install the Slack app again: it needs one more permission, to see the email of people in your workspace. Everything else keeps working without it

### For developers

- New: `/help`, `POST /api/forgot`, and under `/api/owner/`: `mail`, `help`, `collections`, `teams`, `slack/people`, `analytics/:days`, `prices` and `prices/find`
- New packages: TipTap for the editor, and Nodemailer for mail

## 1.4.0, 24 December 2026

### People step in

- **Tickets:** a visitor who wants a person fills in their name, email and what they need. The ticket has a number, and it stays the same when they ask again. You can switch the form off in Settings, and then they wait at once
- **The logo turns into a person:** when someone from your team joins, the chat shows their name and picture instead of the bot, also on the closed chat button. It turns back when the bot takes over again
- **Teammates:** add them in Settings and send each one their link. They log in with their own email and password, see visitors, and answer them. Everything else stays with the owner
- **Answer from Slack:** connect a Slack app of your own, and each ticket becomes a thread in your channel. A reply in the thread reaches the visitor. `!done` marks the ticket as solved, and anything else that starts with `!` stays between you
- Visitors see when someone is writing to them, and new messages arrive within a few seconds on both sides

### A dashboard that moves

- An article opens out of the row you press, and the highlight slides along the list. Messages, tickets, panels, switches and buttons answer when you use them. All of it is off for people who ask their device for less motion
- Fixed: opening an article or a skill squeezed the page and pushed its list to the middle
- Settings has shortcuts to its parts at the top

### Better pages from your website

- Words of links and buttons that stand side by side no longer run together, menus are left out, and a title loses the name of the website at its end. Read a page again under **Knowledge**, **Website** to get the better text

Nothing to do when you update. Until now a visitor could wait for a person without saying who they are. To keep it that way, switch off **Ask for a ticket first** in Settings.

### For developers

- New: `POST /api/chat/:id/ticket`, `GET /api/face/:id`, `POST /api/slack/events`, and under `/api/owner/`: `me`, `team`, `slack`, and `join` and `writing` for a conversation
- `POST /api/chat/:id/person` now asks for the ticket first, unless that is switched off

## 1.3.0, 24 December 2026

### Give it your website

- **Your whole website at once:** type its address, and Supportium finds up to 60 of its pages, from the sitemap or the links. The helpful ones come first. You pick which ones it reads. It is part of the first steps, and under **Knowledge**, **Website**
- **It stays up to date:** pages that were read are looked at again once a week. When you change the words of an article yourself, yours stay
- Pages that a website keeps from robots, carts and login pages are left out
- Reading the same page twice no longer makes a second article
- The guide's comment no longer covers the name beside the cursor near the bottom of a page

### On the website

- You can try it with an example at [supportium.vercel.app/#start](https://supportium.vercel.app/#start)

### For developers

- `POST /api/owner/articles/pages` lists the pages of a website. An article from a web page has `read`, with the day it was read

## 1.2.0, 24 December 2026

### Sign up, and set it up in six steps

- **Sign-up and login:** the owner has a name, an email and a password. The setup code still guards a new install, and it is already in the link that the terminal prints
- **First steps:** your business, your first bot, what it knows, an AI model, a try, and your website, one thing at a time. Every step can be skipped, and the home page says what is still open
- **Teach while you try:** when the bot does not know something in the fifth step, you teach it right there
- **A sign that it works:** Supportium tells you when your website opens the chat for the first time
- **Your account in Settings:** change your name, email and password, or go through the first steps again
- **With and without www:** the website you name in the first steps is allowed both ways
- Only wrong passwords count toward the limit on tries

You logged in with only a password before? That still works, until you add an email in Settings. Your bots, articles and chats stay as they are.

### On the website

- The first steps can be tried with an example at [supportium.vercel.app/#start](https://supportium.vercel.app/#start)
- New [docs](https://supportium.vercel.app/docs/) explain every part

### For developers

- `POST /api/auth/setup` needs an `email`, and `POST /api/auth/login` needs it once the owner has one
- `POST /api/auth/account` takes the place of `/api/auth/password`
- `PUT /api/owner/onboarding` moves the first steps

## 1.1.0, 24 December 2026

### Choose your AI model

- **Many providers at once:** Claude, OpenAI, OpenRouter, Gemini, Groq, Mistral, DeepSeek, Grok, Together, or any OpenAI-style address
- **A list to pick from:** search a provider's models instead of typing a name. Models that cannot run a bot are left out
- **Models on your computer:** Ollama and LM Studio, with no key
- **Your own subscription:** a ChatGPT plan, Codex or Claude Code can answer you in the dashboard. They never answer visitors, because these plans are for one person
- **A backup:** a second model steps in when the first one fails
- **A model for each bot:** a strong one for hard questions, a cheaper one for simple work
- Settings and the home page say what went wrong with a provider

Your provider, model and key from 1.0 stay as they are. How it works is in [docs/models.md](docs/models.md).

### On the website

- The dashboard with sample data is now called the demo, at `#demo`. Links to `#dashboard` still work

### For developers

- `settings.provider` is now `settings.models`, and `PUT /api/owner/settings` no longer takes a provider or a key. Use `/api/owner/connections` and `/api/owner/models`

## 1.0.0, 24 December 2026

### Nine skills built in

- **Show people around:** a tour of any page, made on the spot
- **Find what a form is missing:** the cursor visits each empty or wrong field
- **Explain what someone points at:** one press on "What is this?"
- **Notice when someone is stuck:** an offer of help, off until you switch it on
- **Ask a teammate:** a question with two parts gets one answer
- **Brief the person who takes over:** what was asked, what was tried, and where
- **Learn a path by watching you:** record a walkthrough on your own website
- **Keep a path that worked:** a way the bot found becomes a skill
- **Notice a path that broke:** which stop is missing, and in which skill

### Also new

- A notice in Slack, Discord or any webhook when a visitor waits for a person
- Bots answer in Bangla without an AI model, when they are asked in Bangla
- Six skills to start from
- Change your password in Settings, or run `npm run reset-password` on the server when you are locked out
- Delete old chats by themselves after 30 days, 90 days or a year
- **Test the connection** checks that the model can use tools, as a bot has to
- A field that is filled in well moves the walkthrough on
- A health check for Docker

### Fixed

- The dashboard could go blank when you left a visitor's chat, in newer browsers
- A question asked while an answer was under way could be lost
- A draft you dismissed came back when someone asked the same thing again

### If you ran 0.1

Update the code, then run `npm install`, `npm run build` and `npm start`. Your data stays as it is. The built in skills are on, except **Notice when someone is stuck**.

## 0.1.0, 24 December 2026

The first working version: bots and groups, the knowledge base, skills, the second cursor, drafts for the owner, the dashboard, and the website.
