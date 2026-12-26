# Tickets, teams, Slack and mail

A bot does not know everything. This is how a visitor reaches a person, and how your team answers.

## Tickets

A visitor presses the person at the top of the chat, or the bot offers it. A short form asks for their name, their email and what they need. What they asked last is filled in already.

The ticket gets a number, and you find it under **Visitors** in the dashboard. Press **Join the chat**, or just reply. The bot steps back, and the logo of the chat turns into you.

- **Give back** lets the bot answer again
- **Mark as solved** closes the ticket, and turns your reply into a draft for the knowledge base
- When the same visitor asks for a person again, they keep their ticket and its number

### Snooze a ticket

You wait for someone else, such as your supplier? Press the clock in the ticket, or type `/snooze`, and pick when it should come back. You can leave a note for your team on the way.

- A snoozed ticket is out of the way, under **Snoozed** in the list of tickets. It does not expire, and the visitor is not told
- When the visitor writes, it comes back at once and waits for the whole team, with all its notes. A colleague can go on where you stopped, and the bot stays quiet
- When its time has come, it is back with you and says **Needs you**. With Slack or your mail service connected, you hear of it there too
- Your own reply does not end the snooze. **Bring it back now** does, and so does a colleague who joins

### When a ticket expires

In **Settings**, **Tickets and notices**, choose after how many days without a message a ticket closes: 1, 3, 7, 14 or 30, or never. A new Supportium starts with 7. An older one keeps tickets open until you choose.

The days start again with every message, from either side. The visitor sees until when their ticket is open, and you see how much time is left. An expired ticket is marked **Expired** and doesn't count as solved. It opens again under the same number when the visitor writes, or when you reply.

A visitor who left still gets your reply when you connected [your mail service](#mail). Without one, their email is in the details of the chat, and pressing it opens your own mail app.

You can switch the form off in **Settings**, **Tickets and notices**. Then a visitor waits at once, without saying who they are.

## A real person in the chat

Press your picture at the bottom left of the dashboard, then **Your page**. There you add your picture, your name and your position, such as "Customer care". When you join a chat, the visitor sees all three. Without a picture they see your first letters.

The owner can change the name and position of everyone under **People**. Someone who answers from Slack brings their name, picture and job title from there.

## Teammates

1. In **Settings**, **People**, press **Add a teammate** and fill in their name, their position and their email.
2. Copy the link and send it to them. With your mail service connected, they get it by email too. It works once, for a week.
3. They open it, pick a password, and are in.

A teammate sees visitors and their chats, answers them, and changes their own name, position and picture. They cannot see or change your bots, articles, models or settings, and cannot delete a chat.

Someone forgot their password? Press **New password** beside their name for a fresh link. Someone left? Press **Remove**, and they are logged out at once.

## Teams

A team is a group of people, such as Billing or Orders. It gets the tickets of its bots, and only its people see them. Someone in no team sees every ticket, and so does the owner.

1. In **Settings**, **Teams**, press **Add a team**.
2. Pick its people, and the bots whose tickets it gets. You can also pick the team on a bot's own page.
3. With Slack connected, give it a channel of its own.

A ticket landed in the wrong place? Open its chat and pick another one under **Move to another team**.

## Answer from Slack

You connect your workspace once, for everyone, and nobody else signs in. Each ticket becomes a thread in a channel you choose, or in the channel of its team. Whoever replies in the thread answers the visitor, with their own name and picture from Slack.

Slack has to reach your Supportium, so it needs a public address with https.

1. In **Settings**, **Slack**, press **Connect Slack**, then **Open Slack**. Slack shows an app with everything filled in. Pick your workspace, press **Create**, then **Install to Workspace**.
2. If Slack asks you to verify the address under **Event Subscriptions**, press **Retry** there.
3. In the channel for tickets, write `/invite @Supportium`. Use a channel that only your team is in, because anyone there can answer.
4. Copy the **Bot User OAuth Token** from **OAuth & Permissions**, and the **Signing Secret** from **Basic Information**. Paste both in Supportium with the name of the channel, and press **Connect**.

In a ticket's thread:

| You write | What happens |
| --- | --- |
| Any message | The visitor reads it in the chat |
| `!done` | The ticket is marked as solved |
| `!bot` | The bot answers again |
| Anything else that starts with `!` | Only your team sees it |

The app may write messages, read messages in channels it was invited to, and look up the names and emails of people. Both keys are encrypted before they are stored. **Disconnect Slack** throws them away.

### Who is who

People with the same email in Supportium and Slack are matched for you, and you can change it under **Who is who in Slack**. A linked person has one name and picture in both places. Switch on **Only people on the team can answer**, and a reply from anyone else in the channel stays there.

Did you connect Slack before version 1.5? Install the app again, so that it may see emails.

A webhook for notices still works beside it, for Discord and other services. It only tells you that someone waits.

## Mail

In **Settings**, **Email**, pick your mail service or **Other**, and fill in what it asks for. Supportium signs in once to check it before it saves, and **Send a test** shows that mail arrives.

It then sends teammates their link, tells the team about new tickets, brings your reply to a visitor who has left, and sends a link when someone forgot their password. The mails about tickets and the mails to visitors each have a switch. The password of your mail service is encrypted before it is stored, and dropped when you change the server.
