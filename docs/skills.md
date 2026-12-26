# Skills

## Built in

Every bot has these. Open **Skills** in the dashboard to read what each one does and to switch it off.

| Skill | Without an AI model | With one |
| --- | --- | --- |
| Show people around | Your `data-supportium-say` comments, then the site's menu with the first sentence of a matching article | The bot picks the stops and writes the comments |
| Find what a form is missing | The cursor visits each field with a problem | The same, in the bot's own words |
| Explain what someone points at | Your comment on it, or an article about it | The bot explains it from all it knows |
| Notice when someone is stuck | Works | Works |
| Ask a teammate | Joins two articles into one answer | The bot asks the teammate, at most twice for one question |
| Brief the person who takes over | What was asked, what was tried, and the page | The same, with two sentences from the bot |
| Learn a path by watching you | Works | Works |
| Keep a path that worked | Works | Works |
| Notice a path that broke | Works | Works |

**Notice when someone is stuck** is off in a new workspace, because it speaks first. It watches in the visitor's own browser: four quick presses on the same button, or a form refused twice. It offers help once in a visit, and nothing is sent unless they accept.

**Show people around**, your own walkthroughs and every other guide leave out what deletes or cancels. See [What the cursor never points at](website.md#what-the-cursor-never-points-at).

**Notice a path that broke** speaks up once two visits could not find the same stop.

Your own skills come first. If you wrote a skill for tours, the built in tour stays out of its way.

## Which bots have a skill

A skill you write is for every bot, until you pick. Open it, and under **Which bots have it** press the bots that should. Or open a bot and choose **Pick them** under **Skills**. **New skill** on a bot's page makes one for that bot alone.

When a question needs a skill that the main bot does not have, it passes the chat to a bot that does.

## Your own

A skill is one file:

```markdown
---
name: Change a delivery address
description: Someone wants to change where an order is sent.
---

An address can be changed until the order is printed. After that, ask for a person.
```

`description` says when to use it. The text below is what to do. The name and description match the common `SKILL.md` format, so a skill written for another agent can be imported. Only its words are used: Supportium never runs scripts from a skill file.

The dashboard can add three things to a skill. They travel in the same file, in a block at the end:

- **Show the way:** stops for the cursor, each with a comment.
- **Collect details:** a short form in the chat. What people send lands with your chats.
- **Do it in another system:** one address of yours to call. See [On your website](website.md#calling-an-address-of-yours-from-a-skill).

## Adding a built in skill to Supportium

1. Describe it in `src/core/own.ts`: its name, when it happens and what it does. Add `brief` if a model chooses when to use it.
2. Make it work without a model in `src/core/builtin.ts`, or in the chat (`src/widget`) if it happens on the page.
3. Ask `has(settings, 'your-key')` before it does anything, so its switch works.
4. Add a test to `tests/own.test.ts`.
