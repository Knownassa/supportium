# Plan

The goal is a support bot that is simple to start and strong enough to keep: one small app, one database file, one line on your website.

## Works in 1.8

- Sign-up and login for the owner with an email and a password, and six first steps that set up everything
- Teammates with a login of their own, who see visitors and answer them, and teams that get the tickets of their own bots
- Tickets: a visitor says who they are and what they need, and a person joins the chat with their picture, name and position. A ticket closes after the days you choose without a message
- Snooze a ticket until a time you pick. It comes back for the whole team when the visitor writes
- A message field with quick commands, saved replies, answers from articles, help with writing from your own model, and notes for the team
- Answers from Slack: each ticket is a thread, and a reply there reaches the visitor. Teams can have their own channel
- Mail through your own service: invites, new tickets, forgotten passwords, and replies to visitors who left
- An editor for articles, and a public help center made from them
- Analytics for chats, token usage and cost, down to the single chat
- One main bot that opens every chat, passes questions on to the others or works out an answer with them, and writes new bots when you ask
- One line of script for the whole website
- Files, screenshots and voice messages in the chat, each one checked first, with ClamAV or an API of your own as an extra check, on your server or in S3 storage of your own
- Your brand's colour in every chat, and your logo, colour and tab icon on the help center
- Knowledge base with articles, your whole website, and PDF, Word, Excel, PowerPoint and text files, searched before every answer
- Answers that appear while they are being written
- Pages from your website are read again once a week, until you change the words yourself
- Nine built in skills, and your own, for every bot or the ones you pick, with walkthroughs, forms and calls to an address of yours
- The second cursor with comments, a frame around the page while a bot guides, a picture of the page for models that can see, once the visitor agrees, with every answer on record, and pointing at something on the page to ask about it. The cursor never points at something that deletes or cancels
- A bot that is not certain says so, and offers a person
- A Done button under every answer, with emoji that fly when it worked
- Drafts for the knowledge base from solved questions, from unanswered questions and from your own replies
- A dashboard laid out like a chat app, dark or light, where you ask a bot or teach it in its own chat
- A viewer for files in the dashboard, a checksum for each one, and a list of blocked files
- Opening hours, and a message for visitors while you are away
- A look for newer versions once a day, and a backup of everything in one locked file
- A notice in Slack, Discord or a webhook when a visitor waits
- Nine online providers and any OpenAI-style address, models on your own computer, a backup, a model for each bot, a daily limit, and a mode without any model
- Your own ChatGPT plan, Codex or Claude Code, for your own chats in the dashboard
- English and Bangla, also without a model
- Works from a folder of an address, such as `https://example.com/support/`, for the chat on other websites

## How it is tested

Every change runs the core, the server, and the whole website in a simulated page. The Docker image is built and started, answers a question, and starts again with its data. The website, chat and dashboard were also looked at in a real desktop browser, at a computer and a phone width.

Not tested yet:

- Real AI providers. The provider code is tested against stand-ins that answer the way the real ones do. **Test** in Settings tells you whether yours works
- A real ChatGPT, Codex or Claude Code subscription. The real Codex and Claude Code apps were run against a stand-in, and the ChatGPT sign-in is tested against one too
- A real Slack workspace. The requests are tested against a stand-in, and the signatures by Slack's own rules
- A real mail service. Mail is tested against a small mail server of our own. **Send a test** in Settings tells you whether yours works
- A real ClamAV scanner and real voice transcription, which are tested against stand-ins
- A real file check such as Cloudmersive, and real storage. Both are tested against small servers of our own, and the signature for the storage is the one Amazon's own library makes
- Voice messages and screenshots with a real microphone and a real screen
- OpenRouter's live price list, which is tested against a copy of its shape
- Codex and Claude Code on Windows
- A busy website
- Websites that are drawn by scripts. Their pages may have no text to read
- PDF files whose text runs in columns or from right to left, when they become articles
- Safari and Firefox
- Screen readers
- The Bangla wording, which needs a native speaker's review
- The words for delete and cancel in languages other than English, which speakers of each should check

## Planned

The versions are an order, without dates. What people ask for can change it, so [tell us what you need](https://github.com/Knownassa/supportium/issues/new).

### 1.8.3: Works everywhere

- **Alerts on your phone:** you hear about a visitor who waits, also when the dashboard is closed
- **Every browser:** the chat and the second cursor checked in Safari and Firefox, and with screen readers
- **Bangla, read by people who speak it:** every word of the chat checked again
- **Tried with real accounts:** AI providers, Slack, mail, storage and the virus scanner, which have only met stand-ins so far

### 1.9: Better answers

- **Search by meaning:** “my parcel is late” finds the article called “How long delivery takes”
- **It knows who is asking:** a customer who is logged in to your website doesn’t type their name again, and skills know whose order to look up
- **Practice questions:** try a bot on your own list of questions after every change, and see what got better or worse
- **What to write next:** once a week, a short list of what your knowledge base lacks
- **Where the guide gets stuck:** see at which step visitors stop following the cursor
- **Labels and rules for tickets:** sort them, and let the sorting happen by itself
- **More languages:** the words of the chat in more than English and Bangla

### 2.0: More places

- **WhatsApp and Messenger:** the same bots answer there
- **Support email:** mail from customers comes in as chats
- **WordPress and Shopify:** a plugin in place of a line of script
- **Install with one click:** without a terminal
- **Move in:** bring your articles from Intercom, Zendesk or Chatwoot
- **An API:** read tickets and add articles from your own tools
- **Two-step login:** and a record of who changed what

### Later

- **PostgreSQL:** for websites that outgrow one database file
- **Steps on a canvas:** draw what a bot does, beside writing it down
