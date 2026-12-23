# On your website

## Add the chat

Open a bot or group, copy the line from its **Details**, and paste it before the end of the body. `data-bot` takes a bot or a group. The chat keeps to itself: its styles cannot touch your page, and your page's styles cannot touch it.

Add your site's address in **Settings** first. Other sites are turned away.

If your site sends a Content Security Policy, allow your Supportium address in `script-src` and `connect-src`, and inline styles in `style-src`.

## What the guide can see

With each question the chat sends the page's title, its headings, and the labels of links, buttons and fields that are in view. It never sends what a visitor typed into your page.

To keep a part of the page out of it, mark that part:

```html
<section data-supportium-private>...</section>
```

To turn the guide off, open the bot and switch off **Show visitors around**.

## Good walkthroughs

- Name each stop by the words on it, such as `Save address`. Use a CSS selector only when two things share a label.
- Write the comment as an instruction the visitor can follow.
- A walkthrough moves on when the visitor presses the thing it points at. The bot never presses anything itself.

## Calling an address of yours from a skill

A skill can ask one of your systems for something, such as an order's status. This needs an AI model, which fills in the details from the conversation.

Set these where Supportium runs, so that only your own system gets the token:

```
SUPPORTIUM_ACTION_ORIGIN=https://api.example.com
SUPPORTIUM_ACTION_TOKEN=...
```

Your address should check that a visitor may see what they ask for, because details that a visitor types can be wrong or someone else's. Skills that change something can ask the visitor to confirm first.
