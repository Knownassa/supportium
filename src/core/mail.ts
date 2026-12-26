// What Supportium writes in a mail, and when it sends one. How it travels is the host's part.

import type { Host } from './api.ts';
import { isEmail, Refuse, text } from './check.ts';
import type { Conversation, Mail, Person, Settings, Ticket } from './types.ts';

export interface Letter {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** A subject is one line, whatever someone wrote. */
const oneLine = (s: string) => s.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 160);
const plain = (s: string) => s.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 ($2)');

/** One simple layout that every mail app can show. */
export const letter = (to: string, subject: string, { title, words, quote, button, foot, company, replyTo }: { title: string; words: string[]; quote?: string[]; button?: { label: string; href: string }; foot?: string; company: string; replyTo?: string }): Letter => ({
  to,
  subject: oneLine(subject),
  ...(replyTo && { replyTo }),
  text: [title, ...words, ...(quote ?? []).map((q) => plain(q).split('\n').map((l) => `> ${l}`).join('\n')), button && `${button.label}: ${button.href}`, foot, company].filter(Boolean).join('\n\n'),
  html: `<!DOCTYPE html><html><body style="margin:0;background:#eef4f2;padding:28px 14px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0b2328"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;background:#ffffff;border-radius:22px"><tr><td style="padding:30px 32px">
<h1 style="margin:0 0 14px;font-size:21px;line-height:1.3">${esc(title)}</h1>
${words.map((w) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.55">${esc(w)}</p>`).join('\n')}
${(quote ?? []).map((q) => `<div style="margin:0 0 12px;padding:14px 18px;border-radius:18px 18px 18px 5px;background:#eaf4f1;font-size:16px;line-height:1.55">${esc(plain(q)).replace(/\n/g, '<br>')}</div>`).join('\n')}
${button ? `<p style="margin:22px 0 8px"><a href="${esc(button.href)}" style="display:inline-block;padding:13px 22px;border-radius:24px 24px 7px 24px;background:#c6de41;color:#071c21;font-size:16px;font-weight:700;text-decoration:none">${esc(button.label)}</a></p>` : ''}
${foot ? `<p style="margin:20px 0 0;font-size:14px;line-height:1.5;color:#4c6469">${esc(foot)}</p>` : ''}
</td></tr></table><p style="margin:16px 0 0;font-size:13px;color:#6b8085">${esc(company)}</p></td></tr></table></body></html>`,
});

interface Tools {
  host: Host;
  now: () => string;
  settings: () => Settings;
  owner: () => Person;
}

export const createMail = ({ host, settings, now, owner }: Tools) => {
  const { store } = host;
  const on = () => (host.mail && settings().mail) || undefined;
  const company = () => settings().company || 'Supportium';
  const send = (l: Letter) => host.mail!.send(settings().mail!, l);
  const quietly = (l: Letter) => send(l).catch((e) => host.log?.(`A mail did not go out: ${(e as Error).message}`));

  const read = (body: Record<string, any>, old?: Mail): Mail => {
    const server = text(body.host, 200, 'Server', true).toLowerCase();
    if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(server)) throw new Refuse(400, 'The server is a name such as smtp.example.com, without https://.');
    const port = Math.round(Number(body.port));
    if (!(port > 0 && port < 65536)) throw new Refuse(400, 'The port is a number such as 465 or 587.');
    const from = text(body.from, 200, 'Sender address', true);
    if (!isEmail(from) || /[<>",;]/.test(from)) throw new Refuse(400, 'The sender address does not look right.');
    const replyTo = text(body.replyTo, 200, 'Address for answers');
    if (replyTo && (!isEmail(replyTo) || /[<>",;]/.test(replyTo))) throw new Refuse(400, 'The address for answers does not look right.');
    const link = text(body.link, 300, 'Link');
    return {
      host: server, port, from, replyTo,
      security: ['tls', 'starttls', 'none'].includes(body.security) ? body.security : 'tls',
      user: text(body.user, 200, 'User name'),
      name: text(body.name, 80, 'Sender name').replace(/[\r\n"]/g, ''),
      tickets: body.tickets !== false,
      visitors: body.visitors !== false,
      link: /^https?:\/\//.test(link) ? link.replace(/#.*$/, '') : (old?.link ?? ''),
    };
  };

  const manage = async (method: string, verb: string | undefined, body: Record<string, any>) => {
    const { mail: old, ...rest } = settings();
    if (method === 'DELETE') {
      host.mail?.forget();
      store.put('settings', rest);
      return {};
    }
    if (!host.mail) throw new Refuse(400, 'Mail works once Supportium runs on your own server.');
    if (method === 'PUT') {
      const next = read(body, old);
      const password = text(body.password, 500, 'Password');
      // A saved password never follows a change of server: it could be sent to the wrong place.
      const moved = !!old && (old.host !== next.host || old.user !== next.user);
      if (next.user && !password && (!old || moved)) throw new Refuse(400, 'Type the password for this server.');
      try {
        await host.mail.connect(next, password || (next.user ? undefined : ''));
      } catch (e) {
        throw new Refuse(502, (e as Error).message);
      }
      store.put('settings', { ...settings(), mail: next });
      return next;
    }
    if (method === 'POST' && verb === 'test') {
      if (!old) throw new Refuse(400, 'Save your mail service first.');
      const to = text(body.to, 200, 'Address', true);
      if (!isEmail(to)) throw new Refuse(400, 'That email does not look right.');
      try {
        await send(letter(to, 'Mail from Supportium works', { title: 'It works', words: ['Your mail service sent this for Supportium.'], company: company() }));
        return { ok: true };
      } catch (e) {
        throw new Refuse(502, (e as Error).message);
      }
    }
    throw new Refuse(405, 'Not possible.');
  };

  /** Sends a teammate their link. True once the mail service took it. */
  const invite = async (p: Person, link: string, again: boolean) => {
    if (!on() || !p.email || !/^https?:\/\//.test(link)) return false;
    const by = owner().name;
    return send(letter(p.email, again ? `Your new link for ${company()}` : `${by} added you to ${company()}`, {
      title: again ? 'Here is your new link' : `Hi ${p.name.split(' ')[0]}`,
      words: [again ? 'Open it to choose a new password.' : `${by} added you to the team that answers visitors of ${company()}. Open the link to choose a password.`],
      button: { label: again ? 'Choose a new password' : 'Join the team', href: link },
      foot: 'The link works once, for a week. If you did not expect this, you can leave it.',
      company: company(),
    })).then(() => true, (e) => (host.log?.(`A mail did not go out: ${(e as Error).message}`), false));
  };
  /** Someone forgot their password. */
  const reset = async (to: { name: string; email: string }, path: string) => {
    const m = on();
    // Only the address that was saved with the mail service, never the one a request names.
    if (!m?.link) return;
    await quietly(letter(to.email, `Choose a new password for ${company()}`, {
      title: 'Choose a new password', words: ['Someone asked for a new password for your login. If it was you, open the link.'],
      button: { label: 'Choose a new password', href: `${m.link}${path}` },
      foot: 'The link works once, for an hour. If it was not you, nothing changes.', company: company(),
    }));
  };

  /** A visitor waits for a person. */
  const ticket = (c: Conversation, t: Ticket, people: Person[], said: string[]) => {
    const m = on();
    if (!m?.tickets) return;
    for (const p of people)
      if (p.email && !p.invited)
        void quietly(letter(p.email, `Ticket #${t.number} from ${c.visitor}`, {
          title: `${c.visitor} is waiting for a person`, words: said, quote: t.about ? [t.about] : [],
          ...(m.link && { button: { label: 'Open the chat', href: `${m.link}#inbox/${c.id}` } }), company: company(),
        }));
  };

  /** A ticket that was snoozed is back. */
  const awake = (c: Conversation, people: Person[], why: string, quote: string[]) => {
    const m = on();
    if (!m?.tickets) return;
    for (const p of people)
      if (p.email && !p.invited)
        void quietly(letter(p.email, `Ticket #${c.ticket!.number} from ${c.visitor} is back`, {
          title: `Ticket #${c.ticket!.number} is back`, words: [why, ...(c.jots?.length ? ['Your team’s notes are in the chat.'] : [])], quote,
          ...(m.link && { button: { label: 'Open the chat', href: `${m.link}#inbox/${c.id}` } }), company: company(),
        }));
  };

  /** Someone is named in a note. */
  const named = (c: Conversation, by: Person, note: string, people: Person[]) => {
    const m = on();
    if (!m) return;
    for (const p of people)
      if (p.email && !p.invited)
        void quietly(letter(p.email, `${by.name} needs you${c.ticket ? ` on ticket #${c.ticket.number}` : ''}`, {
          title: `${by.name} left you a note`, words: [`It is about the chat with ${c.visitor}. The visitor does not see it.`], quote: [note],
          ...(m.link && { button: { label: 'Open the chat', href: `${m.link}#inbox/${c.id}` } }), company: company(),
        }));
  };

  // ------------------------------------------------------------- a visitor who has left

  /** When each visitor's chat last asked for news. */
  const here = new Map<string, number>();
  const seen = (id: string) => {
    if (here.size > 2000) here.clear();
    here.set(id, Date.parse(now()));
  };
  const later = new Set<string>();
  /** A person replied. If the visitor does not see it here, it goes to their email. */
  const replied = (id: string) => {
    if (!on()?.visitors || later.has(id)) return;
    later.add(id);
    const wait = setTimeout(() => {
      later.delete(id);
      catchUp(id).catch((e) => host.log?.(`A mail did not go out: ${(e as Error).message}`));
    }, host.mailWait ?? 45_000) as unknown as { unref?: () => void };
    wait.unref?.();
  };
  const catchUp = async (id: string) => {
    const c = store.get('conversations', id);
    const m = on();
    if (!c?.ticket?.email || c.own || !m?.visitors) return;
    const last = here.get(id) ?? 0;
    const missed = c.messages.filter((x) => x.from === 'person' && !x.mailed && Date.parse(x.at) > last);
    if (!missed.length) return;
    const who = store.get('people', missed.at(-1)!.personId ?? '')?.name ?? company();
    try {
      await send(letter(c.ticket.email, `${who} replied to your ticket #${c.ticket.number}`, {
        title: `${who} replied`, words: [`This is about “${c.ticket.about || 'your question'}”.`], quote: missed.map((x) => [x.text, x.files?.length && `Files in the chat: ${x.files.map((f) => f.name).join(', ')}`].filter(Boolean).join('\n')),
        foot: 'Answer in the chat on our website, on the same device, or reply to this email.', company: company(), replyTo: m.replyTo || m.from,
      }));
    } catch (e) {
      return host.log?.(`A mail did not go out: ${(e as Error).message}`);
    }
    const fresh = store.get('conversations', id);
    if (!fresh) return;
    const ids = new Set(missed.map((x) => x.id));
    store.put('conversations', { ...fresh, messages: fresh.messages.map((x) => (ids.has(x.id) ? { ...x, mailed: true } : x)) });
  };

  return { on, manage, invite, reset, ticket, awake, named, seen, replied };
};
