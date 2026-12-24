# Plan

The goal is a support bot that is simple to start and strong enough to keep: one small app, one database file, one line on your website.

## Works in 1.0

- Single bots and groups that pass questions on, or work out an answer together
- Knowledge base with articles, web page import and text files, searched before every answer
- Nine built in skills, and your own with walkthroughs, forms and calls to an address of yours
- The second cursor with comments, and pointing at something on the page to ask about it
- Drafts for the knowledge base from solved questions, from unanswered questions and from your own replies
- A dashboard laid out like a chat app, dark or light, where you ask a bot or teach it in its own chat
- Replies to visitors from a person, with a notice in Slack, Discord or a webhook
- Anthropic and OpenAI-style providers, a daily limit, and a mode without any model
- English and Bangla, also without a model
- Works from a folder of an address, such as `https://example.com/support/`, for the chat on other websites

## How it is tested

Every change runs the core, the server, and the whole website in a simulated page. The Docker image is built and started, answers a question, and starts again with its data. The website, chat and dashboard were also looked at in a real desktop browser, at a computer and a phone width.

Not tested yet:

- Real AI providers. The provider code is tested against stand-ins that answer the way the real ones do. **Test the connection** in Settings tells you whether yours works
- A busy website
- Safari and Firefox
- Screen readers
- The Bangla wording, which needs a native speaker's review

## Planned

1. More than one person on the team, each with their own sign-in
2. PDF and Word files in the knowledge base
3. Search by meaning beside search by words
4. Whole-site import that keeps itself up to date
5. Answers that appear while they are being written
6. More languages for the chat
7. PostgreSQL for larger sites
