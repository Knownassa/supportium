// The bot on the landing page. It is a real Supportium bot that knows about Supportium.

import type { Store } from '../core/store.ts';
import { DOCS, HOSTED, REPO, VERSION } from './landing.ts';

const ARTICLES = [
  ['What Supportium is', 'Supportium is an open source support bot for websites. It answers from your knowledge base, guides visitors with a second cursor, and tells you what to write down next.'],
  ['What Supportium costs', `Supportium is free when you run it yourself. You pay for your server, and your AI provider if you connect one. ${HOSTED ? `There is also a paid one that we host: ${HOSTED}` : ''}`],
  ['Do I need an AI key or a model?', 'No. Without an AI model, Supportium quotes your articles, runs your skills and points at the page. That is how I am answering you right now.\n\nConnect a model and it understands any wording and solves new problems.'],
  ['Which AI models and providers work', 'Claude, OpenAI, OpenRouter, Gemini, Groq, Mistral, DeepSeek, Grok, Together, any other provider with an OpenAI-style address, and models on your own computer with Ollama or LM Studio. You choose the model from a list, each bot can have its own, and a backup steps in when one fails.'],
  ['Can I use my ChatGPT, Codex or Claude Code subscription?', 'Yes, for yourself. When you run Supportium on your own server, your ChatGPT plan, Codex or Claude Code can answer you in the dashboard. Those plans are sold to one person, so your visitors get an online provider with a key, or a model on your own computer.'],
  ['How do I sign up and set it up?', 'Start Supportium, open the link it prints, and sign up with your name, your email and a password. Six short steps follow: your business, your first bot, what it knows, an AI model, a try, and your website. You can skip any of them and come back later.\n\nPress **First steps** at the bottom of this page to try it with an example.'],
  ['Can it read my website?', 'Yes. Give it your address, and it finds your pages. You pick which ones it reads, and it looks at them again once a week. It also takes PDF, Word, Excel, PowerPoint and text files, and articles you write.'],
  ['Where are the docs?', `The docs explain every part, from the first start to backups: ${DOCS}`],
  ['How to put it on your website', 'The last of the first steps gives you one line of code. Paste it before the end of the body on every page. Add your site’s address in Settings first, so that other sites are turned away.'],
  ['What the bot can see on a page', 'It sees the page’s title, headings, and the names of buttons, links and fields. It knows whether a required field is still empty or wrong. With an AI model that takes pictures it can also look at the page as a picture, unless you switch that off. It never sees what someone typed into your page. You can mark any part of a page as private.'],
  ['Where chats and data are stored', 'On your own server, in one database file, when you run it yourself. If you connect an AI provider, questions go to that provider together with the matching articles.'],
  ...(HOSTED ? [['Hosted or self-hosted?', `Both have the same bots, skills, guide and dashboard. Self-hosted is free and runs on your server. Hosted is paid, and we keep it running for you. Sign up at ${HOSTED}`]] : []),
  ['The main bot and the other bots', 'Your website has one chat, and the main bot opens it. It answers what it can, and brings in another bot when the question is about that bot’s job. You can choose which bot is the main one.'],
  ['How do I make a new bot?', 'Tell the main bot in your dashboard, for example “Make a bot for returns and refunds”. It writes the name, the job and the instructions. You read it, change what you like, and put it to work with a button. You can also write one yourself.'],
  ['Can a skill belong to one bot?', 'Yes. Each bot has every skill, or only the ones you pick for it. On the skill’s own page you see which bots have it, and can change that with one press.'],
  ['Do tickets expire?', 'Yes, if you want. A ticket closes after the number of days you choose without a message, seven in a new Supportium. It opens again when the visitor writes.'],
  ['How the knowledge base learns', 'When a bot solves something your knowledge base lacks, a draft article waits for you. Approve it, and every bot uses it from the next question. Nothing is added without you.'],
  ['What a skill is', 'A skill is a job written down once: when to use it and what to do. It can walk a visitor through the page, collect details in a short form, or call an address of yours.'],
  ['Skills that come built in', 'Every bot can make a tour of a page, find what a form is missing, explain what someone points at, notice when someone is stuck, and ask a teammate. For you, it briefs whoever takes over a chat, learns a path by watching you, keeps a path that worked, and tells you when one broke.'],
  ['How does a visitor reach a person?', 'They press **Talk to a person**, or the bot offers it, and they fill in a short ticket: name, email and what they need. When someone from the team joins, the chat shows a real person: their picture, their name and what they do.'],
  ['Can my team answer visitors?', 'Yes. The owner adds teammates in Settings and sends each one a link. They log in with their own email, and see visitors and nothing else. Put them in teams, and each team gets the tickets of its own bots.'],
  ['Can I answer from Slack?', 'Yes. Connect a Slack app of your own in Settings. Each ticket becomes a thread in your channel, and a reply in that thread reaches the visitor with that person’s name and picture. You connect the workspace once, for everyone. A team can have a channel of its own, and people with the same email are matched to their Slack account. Your Supportium has to be on a public https address for that.'],
  ['Does it send email?', 'Yes, through your own mail service (SMTP), such as Gmail, Resend or Brevo. It sends teammates their link, tells the team about new tickets, brings a reply to a visitor who left, and helps with a forgotten password. You connect it in Settings, under **Email**.'],
  ['Can my articles be a public help center?', 'Yes. Switch it on in Settings, and pick who can read each article: everyone, or only your bots. People can search it, and the bot’s answers link to it.'],
  ['Can I see how many tokens my bots use?', 'Yes, on the **Analytics** page. It shows token usage and cost for each day, bot and model, what the tokens were for, and which chats used the most. **Try the demo** to see it with sample numbers.'],
  ['How do I hear about a visitor who waits?', 'Connect Slack in Settings, connect your mail service, or paste a webhook address from Slack, Discord or another service, and you hear about it at once. The dashboard shows it too.'],
  ['Is there a demo?', 'Yes. Press **Try the demo** at the top of this page to see the owner’s dashboard with sample data. You can also visit the example shop and ask its bots anything. Nothing is saved, and you need no account.'],
  ['Which version is this?', `This is version ${VERSION}. It has not run on a busy website yet, so start with a small one.`],
  ['Is it open source, and where is the code?', REPO ? `Yes, under the Apache 2.0 licence. The code is at ${REPO}` : 'It is being made as open source, under the Apache 2.0 licence. The code is not public yet.'],
];

export const seedGuide = (store: Store) => {
  const now = new Date().toISOString();
  const t = { createdAt: now, updatedAt: now };
  store.put('settings', { id: 'settings', company: 'Supportium', about: 'Supportium is an open source support bot for websites.', origins: [], theme: 'dark', models: { connections: [], main: null, backup: null, desk: null }, dailyLimit: 300, own: { stuck: true } });
  store.put('skills', {
    id: 'skl_tour', name: 'Show me around', when: 'Someone wants a tour, to look around the page or to see how it works.', on: true, form: [], action: null, ...t,
    steps: 'Follow my cursor. I will stop at five places.',
    walkthrough: [
      { target: '#how h2', say: 'Start here. Scroll on from this line and watch one bot answer, point and learn.' },
      { target: '#team h2', say: 'One main bot opens every chat and brings in the others. Pick a question below to see who takes it.' },
      { target: '#built h2', say: 'These skills come with every bot. The form beside them is real, so try it.' },
      { target: '.doors .cust .go', say: 'This is a whole example shop. Go in as a customer and ask its bots anything.' },
      { target: '#get h2', say: 'When you are ready, run it yourself. It is free.' },
    ],
  });
  store.put('bots', {
    id: 'bot_guide', name: 'Supportium', role: 'Shows people around this page and answers questions about Supportium.', color: '#c6de41', instructions: '', beyond: 'careful', guide: true, skillIds: ['skl_tour'], ...t,
    welcome: 'Hi, I am a Supportium bot, and this page is my example. Ask me about it, or let me show you around.',
    quickReplies: ['Show me around', 'What does it cost?', 'Do I need an AI key?', 'What can you see on my page?'],
  });
  ARTICLES.forEach(([title, body], i) => store.put('articles', { id: `art_${i}`, title, body, url: '', source: 'written', live: true, used: 0, ...t }));
};
