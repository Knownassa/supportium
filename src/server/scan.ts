import { connect } from 'node:net';
import type { Host } from '../core/api.ts';

/** ClamAV, through its own daemon. where is host:port, or the path of its socket. */
export const openScanner = (where: string, wait = 30_000): NonNullable<Host['scanner']> => {
  const port = /^(.*):(\d+)$/.exec(where);
  const ask = (command: string, data?: Uint8Array) =>
    new Promise<string>((done, fail) => {
      const s = port ? connect(Number(port[2]), port[1].replace(/^\[|\]$/g, '')) : connect(where);
      let said = '';
      s.setTimeout(wait, () => s.destroy(new Error('It took too long.')));
      s.on('error', fail);
      s.on('data', (d) => (said += d.toString('latin1')));
      s.on('close', () => (said ? done(said.replace(/\0/g, '').trim()) : fail(new Error('It closed the line without a word.'))));
      s.on('connect', () => {
        s.write(`z${command}\0`);
        if (!data) return;
        for (let i = 0; i < data.length; i += 65_536) {
          const part = data.subarray(i, i + 65_536);
          const size = Buffer.alloc(4);
          size.writeUInt32BE(part.length);
          s.write(size);
          s.write(part);
        }
        s.write(Buffer.alloc(4));
      });
    });
  return {
    async scan(data) {
      const said = await ask('INSTREAM', data);
      const found = /^stream: (.+) FOUND$/.exec(said)?.[1];
      if (found) return { clean: false, found };
      // Anything but a plain OK, such as a size limit, is not a yes.
      if (said !== 'stream: OK') throw new Error(said.slice(0, 120));
      return { clean: true };
    },
    async about() {
      const said = await ask('VERSION');
      if (!/^ClamAV/i.test(said)) throw new Error(said.slice(0, 120));
      return said.split('/')[0];
    },
  };
};
