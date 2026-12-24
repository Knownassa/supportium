# Plan

The goal is a support bot that is simple to start and strong enough to keep: one small app, one database file, one line on your website.

## Works in 1.3

- Sign-up and login for the owner with an email and a password, and six first steps that set up everything
- Single bots and groups that pass questions on, or work out an answer together
- Knowledge base with articles, your whole website and text files, searched before every answer
- Pages from your website are read again once a week, until you change the words yourself
- Nine built in skills, and your own with walkthroughs, forms and calls to an address of yours
- The second cursor with comments, and pointing at something on the page to ask about it
- Drafts for the knowledge base from solved questions, from unanswered questions and from your own replies
- A dashboard laid out like a chat app, dark or light, where you ask a bot or teach it in its own chat
- Replies to visitors from a person, with a notice in Slack, Discord or a webhook
- Nine online providers and any OpenAI-style address, models on your own computer, a backup, a model for each bot, a daily limit, and a mode without any model
- Your own ChatGPT plan, Codex or Claude Code, for your own chats in the dashboard
- English and Bangla, also without a model
- Works from a folder of an address, such as `https://example.com/support/`, for the chat on other websites

## How it is tested

Every change runs the core, the server, and the whole website in a simulated page. The Docker image is built and started, answers a question, and starts again with its data. The website, chat and dashboard were also looked at in a real desktop browser, at a computer and a phone width.

Not tested yet:

- Real AI providers. The provider code is tested against stand-ins that answer the way the real ones do. **Test** in Settings tells you whether yours works
- A real ChatGPT, Codex or Claude Code subscription. The real Codex and Claude Code apps were run against a stand-in, and the ChatGPT sign-in is tested against one too
- Codex and Claude Code on Windows
- A busy website
- Websites that are drawn by scripts. Their pages may have no text to read
- Safari and Firefox
- Screen readers
- The Bangla wording, which needs a native speaker's review

## Planned

1. More than one person on the team, each with their own login
2. PDF and Word files in the knowledge base
3. Search by meaning beside search by words
4. Answers that appear while they are being written
5. More languages for the chat
6. PostgreSQL for larger sites
