import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { createTransport } from 'nodemailer';
import type { Host } from '../core/api.ts';
import type { Mail } from '../core/types.ts';
import { privateIp } from './web.ts';

/** What went wrong, in words that say what to do next. */
const explain = (e: { code?: string; responseCode?: number; response?: string }, m: Mail) => {
  if (e.code === 'EAUTH' || e.responseCode === 535) return 'The mail server refused the user name or password. Many services want an app password here, not the one you log in with.';
  if (e.code === 'EDNS' || e.code === 'ENOTFOUND') return `The server ${m.host} was not found. Check the name.`;
  if (e.code === 'ESOCKET' || e.code === 'ETLS' || /wrong version|ssl|tls|certificate/i.test(String((e as Error).message))) return 'The secure connection did not work. Port 465 goes with TLS, and port 587 with STARTTLS.';
  if (e.code === 'ECONNECTION' || e.code === 'ETIMEDOUT' || e.code === 'ECONNREFUSED') return `${m.host} did not answer on port ${m.port}. Some hosting companies block mail ports, and 587 or 2525 often works then.`;
  if (e.responseCode && e.response) return `The mail server refused it: ${e.response.replace(/\s+/g, ' ').slice(0, 160)}`;
  return 'The mail did not go out. Check the settings and try again.';
};

/** The owner's own mail service. read and write keep the password encrypted. */
export const openMail = ({ read, write, anywhere }: { read: () => string; write: (v: string) => void; /** Also servers on a private network. Only where one person runs Supportium for themselves. */ anywhere: boolean }): NonNullable<Host['mail']> => {
  const open = async (m: Mail, pass: string) => {
    const ips = isIP(m.host) ? [m.host] : (await lookup(m.host, { all: true }).catch(() => [])).map((a) => a.address);
    if (!ips.length) throw Object.assign(new Error('not found'), { code: 'EDNS' });
    if (!anywhere && (ips.some(privateIp) || ![25, 465, 587, 2465, 2525, 2587].includes(m.port))) throw Object.assign(new Error('closed'), { said: 'Use a mail server on the internet, on port 465, 587 or 2525.' });
    return createTransport({
      // The address that was checked is the one that is used.
      host: ips[0], port: m.port, secure: m.security === 'tls',
      ...(m.security === 'starttls' && { requireTLS: true }),
      ...(m.security === 'none' && { ignoreTLS: true }),
      ...(m.user && { auth: { user: m.user, pass } }),
      tls: { servername: isIP(m.host) ? undefined : m.host },
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
      disableFileAccess: true, disableUrlAccess: true,
    });
  };
  const tell = (e: unknown, m: Mail) => {
    const err = e as { said?: string; code?: string };
    return new Error(err.said ?? explain(err, m));
  };
  return {
    async connect(m, password) {
      const pass = password ?? read();
      if (m.user && m.security === 'none' && !/^(localhost|127\.|\[?::1)/.test(m.host)) throw new Error('Without TLS the password would travel in the open. Choose TLS or STARTTLS.');
      try {
        const t = await open(m, pass);
        await t.verify();
        t.close();
      } catch (e) {
        throw tell(e, m);
      }
      if (password !== undefined) write(password);
    },
    forget: () => write(''),
    async send(m, l) {
      try {
        const t = await open(m, read());
        await t.sendMail({ from: { name: m.name, address: m.from }, to: { name: '', address: l.to }, ...(l.replyTo && { replyTo: l.replyTo }), subject: l.subject, text: l.text, html: l.html, headers: { 'Auto-Submitted': 'auto-generated' } });
        t.close();
      } catch (e) {
        throw tell(e, m);
      }
    },
  };
};
