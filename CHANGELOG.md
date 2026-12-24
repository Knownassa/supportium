# What changed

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
