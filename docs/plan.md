# Plan

The goal is a support bot that is simple to start and strong enough to keep: one small app, one database file, one line on your website.

## Works in 0.1

- Single bots and groups that pass questions on
- Knowledge base with articles, web page import and text files, searched before every answer
- Skills with walkthroughs, forms and calls to an address of yours
- The second cursor with comments, and pointing at something on the page to ask about it
- Drafts for the knowledge base from solved questions, from unanswered questions and from your own replies
- A dashboard laid out like a chat app, dark or light, where you ask a bot or teach it in its own chat
- Replies to visitors from a person
- Anthropic and OpenAI-style providers, a daily limit, and a mode without any model
- Chat labels in English and Bangla
- A website of its own: a landing page with a live bot, an example shop and a dashboard with sample data
- Works from a folder of an address, such as `https://example.com/support/`, for the chat on other websites

## Not tested yet

- Real AI providers. The provider code is tested against stand-ins that answer the way the real ones do
- Most real browsers. The website, chat and dashboard have been looked at in one desktop browser, at a computer and a phone width. The automatic checks run in a simulated page
- The Docker image
- Screen readers
- The Bangla labels, which need a native speaker's review

## Planned

1. Email or Slack notice when a visitor waits for a person
2. More than one person on the team, each with their own sign-in
3. PDF and Word files in the knowledge base
4. Search by meaning beside search by words
5. Whole-site import that keeps itself up to date
6. Answers that appear while they are being written
7. More languages for the chat labels
8. PostgreSQL for larger sites
