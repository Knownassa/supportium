# AI models

Supportium works without an AI model. With one, it understands any wording and solves new problems. Connect as many as you like in **Settings**, under **AI model**.

## What you can connect

| | Who it answers | What you need |
| --- | --- | --- |
| **Online:** Claude, OpenAI, OpenRouter, Gemini, Groq, Mistral, DeepSeek, Grok, Together, or any OpenAI-style address | Your visitors, and you | A key from the provider |
| **On your computer:** Ollama, LM Studio | Your visitors, and you | The app running, with a model that supports tools |
| **ChatGPT plan** | Only you, in the dashboard | Plus or Pro, and the dashboard open on the computer that runs Supportium |
| **Codex** | Only you, in the dashboard | The Codex app on the computer that runs Supportium, signed in |
| **Claude Code** | Only you, in the dashboard | The Claude Code app on the computer that runs Supportium, signed in |

## Who answers

- **Your visitors:** the model for the chat on your website
- **When that one fails:** a backup that steps in during the same question. If a skill already did something in another system, the backup does not run, so nothing is done twice
- **You, in this dashboard:** the model for your own chats with your bots

A bot can also have a model of its own, on its page. Use a strong one for a bot with hard questions and a cheaper one for simple work.

**Test** checks more than the key: the model has to look something up and answer with it, the way a bot does.

## Why a subscription never answers your visitors

A subscription is sold to one person for their own use, and answering a website's visitors is not that. Supportium keeps to this in its settings and again each time a question comes in.

- **OpenAI** says in its [terms](https://openai.com/policies/row-terms-of-use/) that an account may not be made available to anyone else, and tells people [not to expose Codex](https://learn.chatgpt.com/docs/auth) in untrusted or public places.
- **Anthropic** says in its [Claude Code rules](https://code.claude.com/docs/en/legal-and-compliance) that plans are for ordinary, individual use, and that products for other people should use an API key.

These rules can change, and they are between you and the provider. Read them before you connect a subscription.

## ChatGPT plan

This is [OpenAI's own sign-in](https://developers.openai.com/siwc/token-sharing-open-source) for open source apps that you run on your own computer. You sign in at OpenAI, and Supportium never sees your password. The sign-in is encrypted before it is stored.

It only works with the dashboard open at `http://localhost` or `http://127.0.0.1`, because OpenAI sends you back to an address on the same computer. In Docker, publish the same port on both sides, such as `-p 4100:4100`.

## Codex and Claude Code

Install the app on the computer that runs Supportium, and sign in as the same user:

```sh
codex login          # for Codex
claude auth login    # for Claude Code
```

For each step of an answer, Supportium starts the app in an empty folder with its tools switched off, hands it the question, and reads the reply. The app does not get your provider keys, and Supportium does not see its sign-in. Answers take longer than with an online model.

The Docker image does not hold these apps, so run Supportium with Node to use them. On Windows they are not tested yet.

## A model on your computer

Start Ollama or LM Studio with a model that supports tools, then press its name in Settings. In Docker, `localhost` is the container itself: use `http://host.docker.internal:11434/v1` for Ollama on your computer.

## Keys

- A key is encrypted before it is stored, and never shown again
- A key is dropped when its address changes, so it cannot be sent to the wrong place
- `ANTHROPIC_API_KEY` and `OPENAI_API_KEY` in the environment work too, and only for Anthropic and OpenAI themselves
- The daily limit in Settings counts replies from online and local models. A subscription has limits of its own

## What it costs

**Analytics** shows the tokens and the cost of every day, bot and model. For the cost it needs a price: type what your provider charges for a million tokens, or press **Look up prices**, which reads OpenRouter's public list. Your provider may charge something else.

**Token usage** on the same page splits every day into tokens read new, read from cache and written. It shows what they were for, what a reply and a chat take, and which chats used the most.
