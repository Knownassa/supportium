# What changed

## Unreleased

- Simple questions can now get an instant knowledge base answer, and repeated searches reuse indexed passages.

## 1.8.3, 28 December 2026

### The chat as a page, for mobile apps

- **The chat can fill a page of its own.** It no longer has to be the bubble in the corner. Your server has the address `/chat` for an app's web view or a link: it fills the screen, stays above the keyboard, keeps clear of the notch, and speaks the visitor's language
- On a website or in a web app, `data-page="#support"` fills an element of yours, and `Supportium.page()` opens the chat as a page from your own menu. `data-bubble="off"` leaves the corner empty
- In **Settings**, **Chat on your website**, choose **In the corner** or **As a page** and copy what you need
- On a page there is nothing beside the chat to point at, so bots give the steps of a walkthrough in words there. A bot with its guide switched off does the same

### Also

- The cursor no longer points at a button only because a question names the bot or the website

## 1.8.2, 26 December 2026

### The cursor stays away from delete and cancel

- **It never points at something that deletes or cancels.** The bot says in words what the button does, and a button to reach a person stands under the answer. This holds with and without an AI model, on tours, and in walkthroughs you wrote or recorded: those stop before that press, and the skill's page tells you where
- The chat checks once more in the visitor's own browser, so a button that changes its name while the cursor stands at it counts too
- It knows the words in English and Bangla, and the usual ones in Spanish, Portuguese, French, Italian, German, Dutch, Turkish, Indonesian, Hindi, Russian, Arabic, Chinese, Japanese and Korean. For a button with other words, add `data-supportium-careful`

### It says when it is not certain

- A bot that only has something close says that it is not certain, and offers a person under its answer. On a guess, its cursor stays where it is
- An answer that names an article which does not exist is treated as not certain
- You get a suggestion for what was missing, also when an article came close

### Snooze a ticket

- **Snooze** puts a ticket aside until a time you pick, with a note for your team if you like
- When the visitor writes before that, it comes back at once for the whole team, with your notes, so a colleague can go on while you are away. No bot steps in between
- On its day it comes back to you. A snoozed ticket does not expire, and the visitor is not told

## 1.8.1, 25 December 2026

### Done, with a little party

- **Done** stands under every answer. When a visitor presses it, emoji fly through the chat and the bot jumps for joy. They can press the big 🎉 to do it again
- After a guide, one press is enough: Done at the last step of the cursor is Done in the chat too
- Someone whose device asks for less motion gets the words alone. You can switch the emoji off for everyone in Settings, **Brand**

### What worked comes to you

- When a bot solved something without your knowledge base and the visitor pressed Done, its suggestion comes first on your start page, marked with 🎉. One press adds it to your knowledge base
- The suggestion also stands in the chat that it came from, so you can read both together
- Done under a bot's last words after a guide now counts for the answer that did the work

### Fixed

- Pressing Done or Still stuck no longer looks as if the bot is thinking

## 1.8.0, 25 December 2026

### Keeping Supportium up to date

- **It looks for a newer version by itself,** once a day, and tells you on the first page and in Settings, **Updates**: what is new, and how to update yours. With a notice address connected, you hear it there once too. It asks GitHub for the public list of releases and says nothing about you. Switch it off in Settings, or with `UPDATE_CHECK=off`
- **Backup and restore with one button:** everything in one file, locked with your password. It also opens on another server, and what was there before is kept

### Files you can trust

- **A checksum for every file** (SHA-256), made when it is checked and compared each time someone opens it. A file that was changed or swapped on your server or in your storage stays closed
- **Check all files** in Settings, Files and safety looks at every one of them. Older files get their checksum on the way
- **Block a file for good,** from the chat or by its checksum. Nobody can send it again, whatever it is called

### Files open right here

- **A viewer in the dashboard** for pictures, PDF, Word, Excel, PowerPoint, tables, text and voice messages. Zoom, go from one file of the chat to the next, and see who sent it, when, and its checksum. Nothing in a file can run
- Visitors can open text files in the chat as well

### Bots

- **Answers appear while they are written,** with every online provider, models on your own computer and your ChatGPT plan. Codex and Claude Code still answer in one piece
- **PDF, Word, Excel, PowerPoint and CSV files become articles.** They are read in your browser and cut at their headings. You see each article before you add it, and the same file again brings its articles up to date

### People

- **Opening hours:** a visitor who asks for a person while you are away reads when you are back, in their language and on their clock, with a message of yours. Bots know it too. Holidays count as well

### When you update

- Supportium now asks GitHub once a day whether there is a newer version. Set `UPDATE_CHECK=off` before you start it if you don't want that

## 1.7.0, 24 December 2026

### Your colour in every chat

- **The brand's colour is the main colour of every chat,** whichever bot answers: the header, the buttons, the visitor's own messages, and the border around the page while a bot guides. Each bot keeps its own colour on its face and its cursor. Without a brand, the chat wears the colour of your main bot
- Settings, Brand shows the chat as you pick the colour

### Files, your way

- **A check of your own:** connect an API that says yes or no to every file, or Cloudmersive with only a key. It is tried with a harmless file and a harmless test virus first. When it does not answer, no file gets through
- **Storage of your own:** keep files in Amazon S3, Cloudflare R2, Backblaze B2, DigitalOcean Spaces, MinIO, or anything else that speaks S3. Each file is encrypted before it leaves. Move the older ones there, or bring all of them back, with one button

### The dashboard

- **Tickets** have a list of their own beside Bots and Visitors: who waits, who has them, what they need and how much time is left
- **A page about you,** behind your picture at the bottom: your picture, name and position, what visitors see when you join, the tickets you have now, the look, and how you log in
- **Your picture at the bottom of the list,** with a menu to change to another person on this device, or to log out. Only names and emails are kept for that, never a password

### The message field

- **Quick commands:** type `/` to solve a chat, give it back, move it to a team or go to the next visitor. In your own chat it teaches, makes bots and opens every part of the dashboard. Type `@` there to ask one bot by name
- **Saved replies** for the whole team, found by their name. They fill in the visitor's name, yours, your business and the ticket
- **Answers from your articles:** one that fits the visitor's question stands above the field, and any other is found from there, as words or as a link
- **Help with writing** from your own AI model: a first draft from your articles, fewer mistakes, shorter, clearer, friendlier, or in the visitor's language. You can always take your own words back
- **Notes for your team** beside a chat, which the visitor never gets and no model reads. Name someone with `@`, and they are told
- Emoji, bold with a key, links by pasting over words, and Ctrl and Enter to send and solve. What is half written waits in its chat

### Visitors decide who sees their screen

- **A bot asks first.** Before it looks at the page a visitor is on, it says why. The visitor sees the exact picture, and presses **Share** or **No thanks**. After a no, bots don't ask again in that chat
- **You can ask too:** type `/screen` in a visitor's chat
- **Every answer is on the record,** in the chat and in Settings, Files and safety: who was asked, by whom, when, and what they said. You can save all of it as a table. Screenshots that visitors take themselves are on it as well
- A shared picture stays with its chat, and is deleted with it. The record then keeps only the answer and the time
- When you step into a chat that a bot is answering, the visitor sees you within seconds, without writing first

### When you update

- Before, with **Look at the visitor's screen** switched on, a picture of the page went along with each question. Now nothing goes out until the visitor says yes
- A chat changes colour if you had set a brand colour that is not your main bot's
- Your login and the look moved from Settings to the page about you

### For developers

- Under `/api/owner/`: `guard`, `bucket` and `bucket/move`. `GET /api/door/main` has `color`
- Also `replies`, and `find`, `draft`, `reword`, `note` and `unnote` under `conversations/:id/`. Notes are `jots` on a conversation, apart from its messages
- `POST /api/chat/:id/look` is the visitor's answer about their screen, `see` under `conversations/:id/` asks them, and `consents` lists what was answered
- New: `src/core/assist.ts`, `src/core/consent.ts`, `src/core/keep.ts`, `src/server/guard.ts` and `src/server/bucket.ts`. No new packages

## 1.6.0, 24 December 2026

### One main bot

- **It opens every chat.** Your website has one chat. The main bot answers what it can, and brings in another bot or a person when the question is theirs. It is called Supportium until you give it a name, and any bot can take its place
- **It makes bots for you.** Tell it "Make a bot for returns and refunds", and it writes the name, the job, the instructions and the skills. Tell it "Dak should always ask for the order number", and it changes how Dak works. You read it first, and nothing happens until you press the button. With an AI model it understands any wording
- **One line for the whole website**, with no bot in it: `<script src="https://your-server/widget.js" defer></script>`. It is in Settings, under **Chat on your website**
- **Skills for the bots you pick.** A skill's page shows which bots have it, and each bot can have every skill, only some, or none. **New skill** on a bot's page makes one for that bot alone
- A bot can rest: the main bot leaves it out, and nothing about it is lost

### Real people, and tickets that end

- **A position for everyone,** such as "Customer care". When someone joins, the visitor sees their picture, their name and what they do. From Slack, their job title comes along
- **Tickets expire** after 1, 3, 7, 14 or 30 days without a message, or never. The visitor sees until when, and the ticket opens again when they write

### Files, screenshots and voice

- **A new input box,** for visitors and for your team: add a file, paste or drop a picture, take a screenshot and cut out the part you mean, or record a voice message
- **Every file is checked** before anyone can open it. What a file really is has to match its name. Pictures lose their hidden data, such as where a photo was taken. Programs, scripts, macros and files that hide another file are turned away
- **A virus scanner:** connect ClamAV with one setting, and every file goes through it too. PDF and Office files are only taken with a scanner. When it does not answer, no file gets through
- With an AI model that takes pictures, a bot can look at what a visitor sent. With OpenAI or Groq connected, voice messages are written down so that bots can answer them

### Your brand

- **Settings, Brand:** your name, logo, colour and a few words about you in one place. The logo shows in your help center, and a tab icon is made from it. Empty edges and a white background are cut off for you

### When you update

- Nothing to change on your website: a line with `data-bot` in it keeps working. The main bot is whoever greeted visitors before
- Groups are not needed any more. One that the main bot leads is the whole team now. Any other still answers to its own line, until you delete it
- Tickets stay open until you choose a number of days
- Slack only sends job titles for people it meets from now on

### For developers

- `GET /api/door/main`, and under `/api/owner/`: `main`, `skills/:id/bots`, `desk/main/idea`, `brand`, `safety` and `hears`. Files go through `POST /api/chat/:id/file`
- New: `src/core/crew.ts` says who answers at a door, `src/core/maker.ts` writes bots, and `src/core/files.ts` checks files
- Settings for a scanner: `CLAMAV=host:port`. With Docker: `COMPOSE_PROFILES=scan`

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
