# On your website

## Add the chat

Copy the line from **Settings**, **Chat on your website**, and paste it before the end of the body on every page:

```html
<script src="https://support.example.com/widget.js" defer></script>
```

It names no bot. The main bot opens every chat and brings in your other bots, or a person, when they are needed. A line from before version 1.6 with `data-bot` in it keeps working.

The chat keeps to itself: its styles cannot touch your page, and your page's styles cannot touch it.

Add your site's address in **Settings** first. Other sites are turned away.

If your site sends a Content Security Policy, allow your Supportium address in `script-src` and `connect-src`, and inline styles in `style-src`.

## As a page, for a mobile app

The chat does not have to live in the corner. It can fill a page of its own. In **Settings**, **Chat on your website**, press **As a page** and copy what you need.

**In a mobile app:** open this address in your app's web view, or link to it:

```
https://support.example.com/chat
```

It fills the screen, stays above the phone's keyboard, keeps clear of the notch, and speaks the visitor's language. You can add to the address:

- `?back` shows an arrow back at the top. In React Native your web view gets the message `supportium:back`. On iOS the message goes to a handler named `supportium`. Anywhere else the browser goes back
- `?lang=bn` or `?lang=en` picks the language yourself

Two settings on the app's side: Android web views need DOM storage switched on, or the chat starts new each time. For photos and voice messages, the app has to ask for the camera and the microphone itself.

**In a page of your website or web app:** give the chat an element to fill, of any size:

```html
<div id="support" style="height: 100dvh"></div>
<script src="https://support.example.com/widget.js" data-page="#support" defer></script>
```

`data-page` without a name fills the whole screen.

**From your own menu:** leave the corner empty, and open the chat as a page when someone presses Help:

```html
<script src="https://support.example.com/widget.js" data-bubble="off" defer></script>
<button onclick="Supportium.page()">Help</button>
```

`Supportium.page('#support')` moves the chat into an element, for apps that change pages without loading them. `Supportium.bubble()` takes it out again. It stays the same chat all along.

On a page there is nothing beside the chat, so bots explain in words there and keep their cursor to themselves.

## What the guide can see

With each question the chat sends the page's title, its headings, and the labels of links, buttons and fields. For a field it also sends whether the browser or your page says that something is missing or wrong, such as "required and still empty". It never sends what a visitor typed into your page.

With an AI model that takes pictures, the bot can also ask to see the page, when the names are not enough. The chat draws that picture itself, from what is on the screen. Typed text shows as empty fields, and parts marked as private are blank. The visitor sees the picture first, and nothing goes out until they press **Share**. Each answer is kept in **Settings**, **Files and safety**. Switch it on or off in **Settings**, **AI model**, **Ask to see the visitor's screen**.

To keep a part of the page out of it, mark that part:

```html
<section data-supportium-private>...</section>
```

## What the cursor never points at

A press on a delete or cancel button cannot always be taken back, and someone who trusts the cursor may press before they read. So the cursor never points at something that deletes or cancels. The bot says in words what it does, and offers a person. A walkthrough of yours stops before such a press too.

It goes by the words on the button, in English, Bangla and the usual words of fourteen more languages. Mark anything else that should be left alone, such as a button that sends money:

```html
<button data-supportium-careful>Pay everyone now</button>
```

To turn the guide off, open the bot and switch off **Show visitors around**.

## The border while a bot guides

While a bot guides, a thin border in your brand's colour goes around your page. A notch at the top says who is guiding and at which step, and has a Stop button. It moves to the bottom when it would cover the thing the bot points at. Your page gets a little smaller for that time, so the border covers nothing, and is put back exactly as it was at the end. On a page where that would upset the layout, the border lies on its edge.

Prefer your page at its own size? Switch off **Shrink the page while a bot guides** in **Settings**, **Chat on your website**.

## Help the bot help your visitors

Everything works without changes to your page. Two attributes make it better:

```html
<a href="/orders" data-supportium-say="Every order you placed, with its tracking.">Orders</a>
<button data-supportium="Open the filter"><svg>...</svg></button>
```

- `data-supportium-say` is your own comment on a thing. A tour stops at each one, and the bot says it when a visitor asks what the thing is.
- `data-supportium` gives a name to something that has none, such as a button with only a picture.

For forms, use what browsers already know: `required`, `type="email"`, `pattern` and `min`. If your page checks fields by itself, set `aria-invalid="true"` on a field that is wrong. The bot then knows which one to point at.

## Good walkthroughs

- Name each stop by the words on it, such as `Save address`. Use a CSS selector only when two things share a label.
- Write the comment as an instruction the visitor can follow.
- A walkthrough moves on when the visitor presses the thing it points at, or fills in the field well. The bot never presses anything itself.
- Record a path instead of typing it: open the skill, press **Record it on your website**, and walk the path. The code in the address works once, for that skill, for 30 minutes.

## Calling an address of yours from a skill

A skill can ask one of your systems for something, such as an order's status. This needs an AI model, which fills in the details from the conversation.

Set these where Supportium runs, so that only your own system gets the token:

```
SUPPORTIUM_ACTION_ORIGIN=https://api.example.com
SUPPORTIUM_ACTION_TOKEN=...
```

Your address should check that a visitor may see what they ask for, because details that a visitor types can be wrong or someone else's. Skills that change something can ask the visitor to confirm first.
