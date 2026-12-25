/** Reads a stream of events, one piece of JSON at a time. */
export async function* events(body: ReadableStream<Uint8Array>): AsyncGenerator<any> {
  const read = new TextDecoder();
  let rest = '';
  const take = function* (block: string) {
    const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n');
    if (data === '[DONE]') yield { done: true };
    else if (data) yield JSON.parse(data);
  };
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    rest += read.decode(chunk, { stream: true }).replace(/\r/g, '');
    let end: number;
    while ((end = rest.indexOf('\n\n')) >= 0) {
      const block = rest.slice(0, end);
      rest = rest.slice(end + 2);
      yield* take(block);
    }
  }
  if (rest.trim()) yield* take(rest);
}
