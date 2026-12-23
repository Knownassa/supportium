# Contributing

Thank you for helping. For anything larger than a fix, open an issue first so we can agree on the shape.

1. `npm install`, then `npm run dev`.
2. Keep `src/core` free of server and browser code. It runs in both.
3. Server code runs in Node without a build step, so use only TypeScript that can be stripped: no enums, namespaces or parameter properties.
4. Write labels in plain words and sentence case.
5. Run `npm run typecheck`, `npm test` and `npm run test:page`.

Chat labels live in `src/widget/words.ts`. A new language is one more block there.
