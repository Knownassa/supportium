import { useState } from 'react';
import type { Consent } from '../../core/types.ts';
import { ago, count, useDesk } from '../client.ts';
import { Button } from '../ui.tsx';

const SAID: Record<Consent['answer'], string> = { yes: 'Yes', no: 'No', always: 'Yes, for the whole chat', stopped: 'Ask me each time again' };
const what = (c: Consent) => (c.what === 'screenshot' ? 'Sent a screenshot of their own' : c.answer === 'stopped' ? 'Took their yes back' : c.answer === 'no' ? 'Kept their screen private' : c.answer === 'always' ? 'Shared their screen, and the next ones too' : 'Shared a picture of their screen');

export const ConsentList = ({ all, named }: { all: Consent[]; named?: boolean }) => {
  const { go } = useDesk();
  return <ul className="record">{all.map((c) => (
    <li key={c.id}><span><b className={c.answer === 'no' || c.answer === 'stopped' ? 'no' : ''}>{what(c)}</b><i>{[named && (c.visitor || 'A deleted chat'), c.by && `asked by ${c.by}`, c.page].filter(Boolean).join(', ')}</i></span>{named && c.conversationId && <button type="button" className="link" onClick={() => go('inbox', c.conversationId)}>See the chat</button>}<time dateTime={c.at} title={new Date(c.at).toLocaleString()}>{ago(c.at)}</time></li>))}</ul>;
};

/** Text that a spreadsheet may take for a formula stays text. */
const cell = (s: string) => `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;

/** Every answer that visitors gave, for the owner's own records. */
export const ConsentPart = ({ all, total }: { all: Consent[]; total: number }) => {
  const { call, act } = useDesk();
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    await act(async () => {
      const { consents } = (await call('GET', 'consents')) as { consents: Consent[] };
      const rows = [['When', 'Visitor', 'What', 'Answer', 'Asked by', 'Page', 'Chat'], ...consents.map((c) => [c.at, c.visitor, c.what === 'screen' ? 'Picture of the page' : 'Screenshot of their own', SAID[c.answer], c.by, c.page, c.conversationId])];
      const url = URL.createObjectURL(new Blob(['\ufeff', rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
      Object.assign(document.createElement('a'), { href: url, download: 'What visitors agreed to.csv' }).click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    });
    setBusy(false);
  };
  return (
    <section className="form">
      <h2>What visitors agreed to share</h2>
      <p className="hint under-title">Before a bot or a person sees a visitor’s screen, the visitor sees the picture and says yes or no. Each answer is written down here. When a chat is deleted, its pictures go too, and the record keeps only what was answered and when.</p>
      {all.length ? <><ConsentList all={all.slice(0, 8)} named /><div className="row"><Button icon="get" disabled={busy} onClick={save}>Save all {count(total, 'answer')} as a table</Button></div></> : <p className="hint">Nobody has been asked yet.</p>}
    </section>
  );
};
