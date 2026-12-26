// The landing page as plain HTML, so it reads without waiting for any script.
// landing-live.ts adds the bot, the scrolling scene and the buttons.

import { faceSvg } from '../core/face.ts';
import { HOME } from '../core/links.ts';
import { seed } from '../core/seed.ts';
import { printSkill } from '../core/skillfile.ts';
import { MemoryStore } from '../core/store.ts';

/** The version in package.json. A test keeps the two the same. */
export const VERSION = '1.8.1';
/** Where the code lives. The page and its bot link to it. */
export const REPO = 'https://github.com/Knownassa/supportium';
/** The page on Product Hunt, and the launch that its badge counts votes for. */
export const HUNT = { page: 'https://www.producthunt.com/products/supportium', launch: 1381731 };
/** The invite to Supportium's Discord. */
export const CHAT = 'https://discord.gg/tCdppKpEgq';
/** The guide for owners. */
export const DOCS = `${HOME}/docs/`;
/** Where people sign up for the hosted Supportium. While it is empty, the website speaks only of the open source one. */
export const HOSTED = '';

const LIME = '#c6de41';
const BLUE = '#3fb6c9';
const CORAL = '#ff8a5c';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const face = (color: string, cls = '') => `<span class="fc ${cls}">${faceSvg(color)}</span>`;
const cursor = '<svg class="ptr" viewBox="0 0 28 30" aria-hidden="true"><path d="M3.2 2.6 24 12.1c1.4.6 1.3 2.6-.1 3.1l-8 2.6c-.5.2-.9.5-1.1 1l-3.4 7.7c-.6 1.4-2.6 1.2-3-.2L1.1 4.7c-.4-1.4.9-2.7 2.1-2.1Z"/></svg>';
const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.2 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1-5.4-3-5.4 3 1.1-6.1-4.5-4.3 6.1-.8Z"/></svg>';
const boat = '<svg viewBox="0 0 40 34" aria-hidden="true"><path fill="currentColor" d="M3 22h34l-6 10H9ZM20 2v17H7ZM22 7v12h10Z"/></svg>';

const shop = new MemoryStore();
seed(shop, new Date(0).toISOString());
// The start of the real file. After it come the form's fields.
const skill = esc(printSkill(shop.get('skills', 'skl_reprint')!).split('```')[0].trim()).replace(/^(name|description):/gm, '<span>$1:</span>');

const story = [
  ['It reads your articles first', 'Every question goes to your knowledge base before anything else. The answer names the article it came from, so people can check it.'],
  ['It shows the way with its own cursor', 'The cursor travels to the right button and leaves a comment beside it. It only points. Your visitor does the pressing.'],
  ['It works out what you never wrote down', 'You have no article about gift receipts, so the bot finds the button on the page. When it can’t find an answer, it says so and offers a person.'],
  ['Then it asks you to keep the answer', 'What it solved waits for you as a draft. Press once, and every bot answers from it the next time someone asks.'],
];

const said = [
  ['How long does delivery take?', 'Prints leave our lab in 2 working days. Albums and frames take 4.', 'From “How long delivery takes”'],
  ['I need to change my address', 'Follow my cursor, I will show you.', ''],
  ['Where is the gift receipt?', 'That is right here on this page. Follow my cursor.', ''],
];

export const team = [
  { name: 'Supportium', color: LIME, job: 'The main bot. It opens every chat and brings in the others', ask: 'Which photo size should I upload?', reply: 'Upload the original file, not a copy from a chat app. For a 4 × 6 print it should be at least 1200 × 1800 pixels.' },
  { name: 'Dak', color: BLUE, job: 'Orders, delivery and damaged parcels', ask: 'My print arrived damaged', reply: 'I am sorry about that. Reprints are free within 60 days. Tell me the order number and what went wrong.' },
  { name: 'Hishab', color: CORAL, job: 'Payments, invoices and refunds', ask: 'I need the invoice for my last order', reply: 'It is under Payments. Follow my cursor to “Download invoice”.' },
];

const run = [
  ['Start it', 'You need Node.js 22.18 or newer. There is no database to set up: everything lives in one file.', `${REPO ? `git clone ${REPO}\ncd supportium\n` : ''}npm install\nnpm run build\nnpm start`],
  ['Sign up and follow the six steps', 'Open the link that the terminal prints. You make your account and name your main bot, type your website’s address so it can read your pages, and pick an AI model, one thing at a time.', 'http://localhost:4100/?setup=...'],
  ['Paste one line into your website', 'The last step gives it to you, and tells you once it works. The chat keeps its styles to itself, so it can’t upset your page.', '<script src="https://support.example.com/widget.js"\n  defer></script>'],
];

const questions = [
  ['How does it learn my business?', 'Type your website’s address. It lists your pages, you pick which ones it reads, and it looks at them again once a week. Write articles, or add PDF, Word, Excel and text files, for the rest. When it solves something new, it drafts the article and asks you.'],
  ['Do I need an AI key?', 'No. Without one, Supportium quotes your articles, runs your skills and points at things on the page. With one, it understands any wording and solves new problems. You choose the provider and the model, and your key is encrypted before it is stored.'],
  ['Which AI can I use?', 'Claude, OpenAI, OpenRouter, Gemini, Groq, Mistral, DeepSeek, Grok, Together or any other provider with an OpenAI-style address, and models on your own computer with Ollama or LM Studio. Each bot can have its own model, and a backup steps in when one fails. When you run Supportium yourself, your ChatGPT plan, Codex or Claude Code can answer you in the dashboard. Those plans are for one person, so they never answer your visitors.'],
  ['Can my team answer too?', 'Yes. Add teammates in Settings and send each one their link. They log in with their own email, join a chat with their name and picture, and see nothing but visitors. Put them in teams, such as Billing, and each team gets its own tickets. You can also connect Slack once for everyone and answer in a ticket’s thread.'],
  ['What does it cost?', `Supportium is free when you run it yourself. You pay for your server, and your AI provider if you connect one. ${HOSTED ? 'The hosted one is paid. ' : ''}Analytics shows the tokens and the cost of every chat, and a daily limit keeps the AI bill in check.`],
  ['What can it see on my page?', 'The page’s title, its headings, and the names of buttons, links and fields. With an AI model that takes pictures it can also look at the page as a picture, which you can switch off. What someone typed is left out of both, and you can mark any part of a page as private.'],
  ['Can it do things for my visitor?', 'It never presses anything on the page. A skill can call one address of yours, such as an order lookup, and can ask the visitor to confirm first.'],
  ['Where are the chats kept?', `On your own server${HOSTED ? ' when you run Supportium yourself, and on ours when we host it' : '. Supportium has no tracking and needs no account with us'}. If you connect an AI provider, each question goes to that provider with the matching articles and the names on the page.`],
  ...(HOSTED ? [['Is the hosted one different?', 'The bots, skills, guide and dashboard are the same. With the hosted one you sign up instead of setting up a server, and we keep it running.']] : []),
  ['How finished is it?', `This is version ${VERSION}. Every change is checked automatically, but it has not run on a busy website yet, so start with a small one.`],
];

const hero = `
<header class="nav">
  <a class="brand" href="#">${face(LIME)}Supportium</a>
  <nav aria-label="On this page"><a href="#how">How it works</a><a href="#team">Teams</a><a href="#built">Skills</a><a href="#get">Get it</a><a href="${DOCS}">Docs</a></nav>
  ${REPO ? `<a class="l-star" href="${REPO}" data-stars aria-label="Star Supportium on GitHub">${star}<span>GitHub</span><b hidden></b></a>` : ''}
  <a class="l-key small" href="#demo" aria-label="Try the demo"><span class="l-long">Try the </span><span class="l-word">demo</span></a>
</header>
<section class="hero">
  <div class="say">
    ${REPO ? `<a class="l-new" href="${REPO}/releases/latest"><b>New</b><span>Supportium ${VERSION} is out</span></a>` : ''}
    <h1>Support that points at the answer</h1>
    <p>Supportium is an open source support bot for your website. It answers from your knowledge base, shows people where to press with a cursor of its own, and tells you what to write down next.</p>
    <div class="l-acts"><button type="button" class="l-key" data-tour>Show me around</button><a class="ghost" href="#shop">Visit the example shop</a><span class="wave" aria-hidden="true">${cursor}<b>Supportium</b></span></div>
    <div class="l-badges">
      <a href="${HUNT.page}"><img src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=${HUNT.launch}&amp;theme=dark" alt="Supportium on Product Hunt" width="250" height="54"></a>
      ${REPO ? `<a class="l-hub" href="${REPO}" data-stars>${star}<span><small>Star us on</small>GitHub</span><b hidden></b></a>` : ''}
    </div>
  </div>
  ${face(LIME, 'giant')}
</section>`;

const scene = `
<div class="scene" data-step="0" aria-hidden="true">
  <div class="l-mini">
    <div class="l-mast"><b>${boat}Nouka Prints</b><span>Orders</span><span data-at="1">Addresses</span></div>
    <div class="l-page"><h4>Your orders</h4>
      <div class="ord"><i class="pic river"></i><div><b>Framed print, 8 × 10</b><small>Printing now</small><p><span>Track parcel</span></p></div></div>
      <div class="ord"><i class="pic tea"></i><div><b>Album, 24 pages</b><small>Delivered</small><p><span data-at="2">Gift receipt</span><span>Order again</span></p></div></div>
    </div>
  </div>
  <div class="l-talk"><div class="l-who">${face(LIME)}<b>Supportium</b></div>
    <div class="msgs">${said.map(([q, a, from], i) => `<div data-in="${i}"><p class="me">${q}</p><p>${a}</p>${from ? `<small>${from}</small>` : ''}</div>`).join('')}</div>
  </div>
  <div class="keep" data-in="3"><div class="l-who">${face(LIME)}<b>Supportium solved this without an article</b></div>
    <h4>Where is the gift receipt?</h4><p>Open Your orders and press “Gift receipt”.</p><span class="l-key small">Add to knowledge base</span></div>
  <div class="hand">${cursor}<b>Supportium</b><p><span data-in="1">Your saved addresses live here. Press Addresses.</span><span data-in="2">Here it is. Press “Gift receipt”.</span></p></div>
</div>`;

const how = `
<section class="how" id="how" data-grow>
  <h2>What happens when a customer asks</h2>
  <div class="roll"><div class="pinned">${scene}</div>
    <ol>${story.map(([t, p], i) => `<li data-story="${i}"><h3>${t}</h3><p>${p}</p></li>`).join('')}</ol></div>
</section>`;

const teams = `
<section class="team" id="team">
  <div class="l-lead"><h2>One main bot, and everyone it brings in</h2>
    <p>Your website has one chat. The main bot opens it, answers what it can, and brings in another bot or a real person when the question is theirs. Need a new bot? Tell the main bot what it should look after, and it writes one for you. Pick a question and see who takes it.</p></div>
  <div class="asks" role="group" aria-label="Questions to try">${team.map((b, i) => `<button type="button" aria-pressed="${i === 1}" data-ask="${i}">${b.ask}</button>`).join('')}</div>
  <div class="cast">${team.map((b, i) => `<figure style="--c:${b.color}" ${i === 1 ? 'class="l-on"' : ''}>${face(b.color)}<figcaption><b>${b.name}</b>${b.job}</figcaption></figure>`).join('')}</div>
  <p class="reply" role="status" style="--c:${team[1].color}"><b>${team[1].name}</b><span>${team[1].reply}</span></p>
</section>`;

const skills = `
<section class="skills" id="skills">
  <div class="l-lead"><h2>Teach it a job once</h2>
    <p>A skill is a job written down: when to use it, and what to do. It can walk someone through your site, collect details in a short form, or call an address of yours. Skills are plain files, so you can share them and bring in other people’s.</p></div>
  <pre tabindex="0" aria-label="A skill file">${skill}\n\n<i>…then the three fields of the form</i></pre>
  <div class="l-form" aria-hidden="true"><div class="l-who">${face(BLUE)}<b>Dak</b></div><p class="me">My album arrived damaged</p><p>Fill this in and the team will take it from here.</p>
    <div class="fields"><b>Order number</b><i>N-1009</i><b>Email</b><i>&nbsp;</i><b>What went wrong?</b><i class="tall">The cover is bent at one corner.</i><span class="l-key small">Send</span></div></div>
</section>`;

const built: [string, [string, string][]][] = [
  ['For your visitors', [
    ['Shows people around', 'Makes a tour of whatever page they are on. You write no walkthrough.'],
    ['Finds what a form is missing', 'The cursor goes to each empty or wrong field and says what it needs.'],
    ['Explains what someone points at', 'They point at a thing, and the bot answers about that thing.'],
    ['Notices when someone is stuck', 'A button pressed again and again, or a form refused twice, gets an offer of help.'],
    ['Asks a teammate', 'Two questions in one? The bots work it out together and send one answer.'],
  ]],
  ['For you', [
    ['Briefs the person who takes over', 'You read what they want and what was tried before you write a word.'],
    ['Learns a path by watching you', 'Press Record, walk through your own site, and each press becomes a stop.'],
    ['Keeps a path that worked', 'When a bot finds the way by itself, one press makes it a skill.'],
    ['Notices a path that broke', 'Your site changed? The bot tells you which stop it can’t find any more.'],
  ]],
];
const builtIn = `
<section class="built" id="built">
  <div class="b-list"><h2>Nine skills come built in</h2>
    <p class="b-lead">They work from the first day, for every bot, and rest on what Supportium has: a cursor of its own, bots that work as a team, and drafts that wait for you. You can switch each one off.</p>
    ${built.map(([who, list]) => `<h3>${who}</h3><dl>${list.map(([t, p]) => `<div><dt>${t}</dt><dd>${p}</dd></div>`).join('')}</dl>`).join('')}</div>
  <form class="b-try" data-try>
    <h3>Try one here</h3><p>Press Send with the form empty, or ask the bot what is missing.</p>
    <label>Who is the gift card for?<input name="who" required autocomplete="off"></label>
    <label>Their email<input name="email" type="email" required autocomplete="off"></label>
    <label>How much?<select name="sum" required><option value="">Choose</option><option>500 taka</option><option>1,000 taka</option></select></label>
    <div class="b-acts"><button type="submit" class="l-key">Send the gift card</button><button type="button" class="b-ask" data-missing>What is missing?</button></div>
    <p class="b-done" role="status" hidden>That went through. It’s an example, so nothing was sent.</p>
  </form>
</section>`;

const handover = `
<section class="l-live" id="people">
  <div class="v-say"><h2>When it takes a person, the bot turns into one</h2>
    <p>A visitor fills in a short ticket. Someone from your team joins, and the chat’s logo becomes their face. The bot steps back until they are done.</p>
    <dl><div><dt>Everyone has a login</dt><dd>Teammates see visitors and answer them. Your bots and settings stay yours.</dd></div>
      <div><dt>Or answer from Slack</dt><dd>Each ticket becomes a thread in your channel. A reply there reaches the visitor, with that person’s name.</dd></div>
      <div><dt>The right team gets it</dt><dd>Billing sees billing tickets, in the dashboard and in a Slack channel of its own.</dd></div></dl></div>
  <div class="v-chat" data-live>
    <div class="v-top"><span class="v-face">${face(BLUE)}<i>RA</i></span><p><b data-who>Dak</b><small>Nouka Prints</small></p></div>
    <div class="v-stub"><b>#12</b><span>Wrong paper on my order</span><em data-state>Waiting</em></div>
    <p class="me">I ordered glossy by mistake.</p>
    <p class="v-came" hidden>Rupa joined</p><p class="v-reply" hidden>Hi Mitu, Rupa here. It isn’t printed yet, so I made it matte.</p>
    <button type="button" class="l-key" data-join>Join as Rupa</button>
  </div>
</section>`;

const heights = [38, 52, 47, 64, 58, 78, 71, 90];
const around = `
<section class="round" id="more" data-grow>
  <h2>Everything around the chat</h2>
  <div class="r-three">
    <article><div class="r-pic r-help" aria-hidden="true"><b>How can we help?</b><i>Search the articles</i><span>Delivery</span><span>Payments</span><span>Frames</span></div>
      <h3>A public help center</h3><p>Your articles become pages that people can search and share. The bot’s answers link to them. <a href="#help">See the example</a></p></article>
    <article><div class="r-pic r-guide" aria-hidden="true"><b>Supportium is guiding</b><div><i></i><i></i><span>Gift receipt</span></div>${cursor}</div>
      <h3>A page that steps back</h3><p>While a bot guides, a thin border in your colour goes around your page. A notch at the top says who is moving that cursor, and at which step.</p></article>
    <article><div class="r-pic r-bars" aria-hidden="true">${heights.map((v) => `<i style="height:${v}%"></i>`).join('')}<b>$0.009 a chat</b></div>
      <h3>Every token, counted</h3><p>See what bots solved alone, the tokens they used each day, and which chats took the most. Costs come with it.</p></article>
  </div>
  <p class="r-also">And your own mail service, for invites, new tickets and replies to visitors who already left.</p>
</section>`;

const row = (color: string, name: string, text: string, badge = '') => `<div>${face(color)}<p><b>${name}</b><small>${text}</small></p>${badge && `<em>${badge}</em>`}</div>`;
const doors = `
<section class="doors" data-grow>
  <a href="#shop" class="cust"><h2>Be the customer</h2><p>Walk into Nouka Prints, a made-up photo lab, and ask its bots anything. Try “Where is the gift receipt?”</p>
    <div class="pics" aria-hidden="true"><i class="pic river"></i><i class="pic tea"></i><i class="pic night"></i></div><span class="go">Open the example shop</span></a>
  <a href="#demo" class="own"><h2>Be the owner</h2><p>See the same shop from behind the counter. Bots and visitors are listed like people you message.</p>
    <div class="l-rows" aria-hidden="true">${row(LIME, 'Supportium', '2 things need you', '2')}${row(BLUE, 'Dak', 'Orders, delivery, damaged parcels')}${row(CORAL, 'Hishab', 'Payments, invoices, refunds')}</div><span class="go">Try the demo</span></a>
</section>`;

const mark = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const points = (list: string[]) => `<ul>${list.map((t) => `<li>${mark}${t}</li>`).join('')}</ul>`;
const get = `
<section class="get" id="get">
  <h2>${HOSTED ? 'Run it yourself, or let us run it' : 'Free, open, and yours to keep'}</h2>
  <div class="ways">
    <article class="free"><h3>${HOSTED ? 'Self-hosted' : 'Open source'}</h3><p class="cost">Free</p><p>The whole of Supportium on your own server, open source under Apache 2.0.</p>
      ${points(['Every feature on this page', 'Your chats stay on your server', 'Change the code as you like'])}
      <div class="l-acts"><a class="l-key" href="${REPO}">Get the code</a><a class="ghost" href="#run">See the three steps</a></div></article>
    ${HOSTED ? `<article class="host"><h3>Hosted</h3><p class="cost">Paid</p><p>The same Supportium with no server to look after. Sign up, write your articles and paste one line.</p>
      ${points(['Ready when you sign up', 'We keep it running and up to date', 'A workspace of your own'])}
      <div class="l-acts"><a class="l-key" href="${HOSTED}">Create your workspace</a></div></article>` : `<article class="host"><h3>In the open</h3><p class="cost">Yours</p><p>Read every line before you trust it with your visitors.</p>
      ${points(['No tracking, and no account with us', 'Take your data with you: it’s one file', 'What is tested, and what isn’t, is written down'])}
      <div class="l-acts"><a class="ghost" href="${REPO}/blob/main/docs/plan.md">See the plan</a></div></article>`}
  </div>
</section>`;

const setup = `
<section class="run" id="run">
  <div class="l-lead"><h2>Run it on your own server</h2>
    <p>One small app, one database file, one line on your website. ${REPO ? `The code is on <a href="${REPO}">GitHub</a> under the Apache 2.0 licence.` : 'The licence is Apache 2.0. The code isn’t public yet.'} The <a href="${DOCS}">docs</a> explain every part, and you can <a href="#start">try the first steps here</a>.</p></div>
  <ol>${run.map(([t, p, c]) => `<li><h3>${t}</h3><p>${p}</p><div class="code"><pre tabindex="0"><code>${esc(c)}</code></pre><button type="button" data-copy aria-label="Copy: ${t}">Copy</button></div></li>`).join('')}</ol>
</section>
<section class="faq"><h2>Good to know</h2><div>${questions.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></section>
<footer>${face(LIME)}<p>Ask the bot in the corner.<br>It knows this page.</p>
  <nav aria-label="More"><a href="#shop">Example shop</a><a href="#demo">Demo</a><a href="#start">First steps</a><a href="${DOCS}">Docs</a><a href="#get">${HOSTED ? 'Free or hosted' : 'Get it'}</a>${REPO ? `<a href="${REPO}">GitHub</a>` : ''}<a href="${CHAT}">Discord</a></nav><small>Supportium ${VERSION}, Apache 2.0</small></footer>`;

// GitHub and Product Hunt open in a new tab, so the website stays where it was.
export const newTab = (html: string) => html.replace(/<a (?=[^>]*href="https:\/\/(?:github\.com|www\.producthunt\.com|discord\.gg)\/)(?![^>]*target=)/g, '<a target="_blank" rel="noopener" ');

export const landing = newTab(`${hero}<main>${how}${teams}${skills}${builtIn}${handover}${around}${doors}${get}${setup}</main>`.replace(/>\n\s*</g, '><'));
