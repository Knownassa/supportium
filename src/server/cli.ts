// Uses the Codex or Claude Code app that the owner has on this computer, signed in as
// themselves. Supportium never sees that sign-in: it starts the app, asks one question and
// reads the answer. The app gets no tools of its own, so it cannot touch files or run anything.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import type { PlanState } from '../core/api.ts';
import { callTool, ModelError, STOP, wordsOf, type Model, type ModelInfo, type ModelRequest } from '../core/model.ts';

type Kind = 'codex' | 'claude-code';
const STEP = 120_000;
const MOST = 4 * 1024 * 1024;
const windows = process.platform === 'win32';

/** What the app may see of our environment. Never a key: it should use the owner's own sign-in. */
const PASS = /^(PATH|HOME|USER|LOGNAME|LANG|LC_\w+|TZ|TMPDIR|TEMP|TMP|USERPROFILE|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|PROGRAMDATA|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|XDG_\w+|CODEX_HOME|CLAUDE_CONFIG_DIR|CLAUDE_CODE_OAUTH_TOKEN|HTTPS?_PROXY|ALL_PROXY|NO_PROXY|SSL_CERT_FILE|SSL_CERT_DIR|NODE_EXTRA_CA_CERTS)$/i;
export const cleanEnv = (env: NodeJS.ProcessEnv = process.env) => Object.fromEntries(Object.entries(env).filter(([k]) => PASS.test(k)));

const isFile = (f: string) => existsSync(f) && statSync(f).isFile();

/**
 * On Windows, npm makes a .cmd file that starts the real program. Starting a .cmd needs a
 * shell, which would read our questions as commands, so this finds the program behind it.
 */
export const behindShim = (file: string, text: string): string[] | null => {
  const target = [...text.matchAll(/"%(?:~dp0|dp0%)\\?([^"%]+\.(?:exe|c?js|mjs))"/gi)].at(-1)?.[1];
  if (!target || /(^|\\)node\.exe$/i.test(target)) return null;
  const at = resolve(dirname(file), target.replaceAll('\\', '/'));
  return /\.exe$/i.test(at) ? [at] : [process.execPath, at];
};

/** How to start a program: its file, and what goes before its own options. */
export const findApp = (name: string, path = process.env.PATH ?? ''): string[] | null => {
  for (const dir of path.split(delimiter).filter(Boolean)) {
    if (!windows) {
      const file = join(dir, name);
      if (isFile(file) && statSync(file).mode & 0o111) return [file];
      continue;
    }
    if (isFile(join(dir, `${name}.exe`))) return [join(dir, `${name}.exe`)];
    const shim = join(dir, `${name}.cmd`);
    const real = isFile(shim) ? behindShim(shim, readFileSync(shim, 'utf8')) : null;
    if (real) return real;
  }
  return null;
};

interface Ran { code: number | null; out: string; err: string }
const start = (app: string[], args: string[], { input = '', cwd, ms }: { input?: string; cwd: string; ms: number }) =>
  new Promise<Ran>((ok, no) => {
    const [file, ...first] = app;
    // Its own process group, so that stopping it also stops whatever it started.
    const child = spawn(file, [...first, ...args], { cwd, env: cleanEnv(), stdio: ['pipe', 'pipe', 'pipe'], detached: !windows, windowsHide: true });
    const stop = () => {
      if (windows) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' }).on('error', () => child.kill());
      else
        try {
          process.kill(-child.pid!, 'SIGKILL');
        } catch {
          child.kill('SIGKILL');
        }
    };
    let out = '';
    let err = '';
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      stop();
    }, ms);
    child.stdout.setEncoding('utf8').on('data', (d: string) => (out.length < MOST ? (out += d) : stop()));
    child.stderr.setEncoding('utf8').on('data', (d: string) => (err = (err + d).slice(-20_000)));
    child.stdin.on('error', () => {});
    child.once('error', (e) => {
      clearTimeout(timer);
      no(e);
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (late) no(new ModelError('It took too long to answer.'));
      else ok({ code, out, err });
    });
    child.stdin.end(input);
  });

/** Runs work in an empty folder that goes away afterwards, so the app finds nothing to read. */
const inEmpty = async <T>(work: (dir: string) => Promise<T>) => {
  const dir = mkdtempSync(join(tmpdir(), 'supportium-ask-'));
  try {
    return await work(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
};

const parse = (s: string): any => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

const why = (name: string, login: string, said: string) =>
  /usage limit|rate.?limit|limit reached|hit your limit|too many requests|\b429\b/i.test(said)
    ? `Your ${name} plan says its limit is reached. Try again later.`
    : /not logged in|log ?in again|please run|unauthori[sz]ed|authenticat|\b401\b|refresh token/i.test(said)
      ? `${name} is signed out. Run ${login} on the computer that runs Supportium.`
      : /model.{0,60}(not (supported|found|exist|available)|does not exist|may not exist)|invalid model|unknown model/i.test(said)
        ? `${name} does not know this model, or your plan does not include it.`
        : /unexpected argument|unknown (option|feature|command)|unrecognized/i.test(said)
          ? `This ${name} is too old for Supportium. Update it and try again.`
          : `${name} stopped without an answer.`;

interface App {
  name: string;
  bin: string;
  login: string;
  /** Asks one question, and returns text, or the JSON of the schema. */
  ask(app: string[], q: { system: string; prompt: string; model: string; schema?: object }): Promise<string>;
  signedIn(app: string[], dir: string): Promise<string | false>;
  models(app: string[], dir: string): Promise<ModelInfo[]>;
}

/** Everything Codex can do besides answering, switched off. */
const OFF = ['shell_tool', 'unified_exec', 'apps', 'browser_use', 'computer_use', 'multi_agent', 'plugins', 'image_generation', 'hooks', 'view_image', 'goals', 'code_mode_host'];

const APPS: Record<Kind, App> = {
  codex: {
    name: 'Codex',
    bin: 'codex',
    login: 'codex login',
    ask: (app, { system, prompt, model, schema }) =>
      inEmpty(async (work) =>
        inEmpty(async (files) => {
          const out = join(files, 'answer');
          const rules = join(files, 'rules.md');
          writeFileSync(rules, system);
          if (schema) writeFileSync(join(files, 'schema.json'), JSON.stringify(schema));
          const r = await start(app, [
            'exec', '--sandbox', 'read-only', '--ephemeral', '--ignore-user-config', '--ignore-rules', '--skip-git-repo-check',
            '-c', `model_instructions_file=${JSON.stringify(rules)}`, '-c', 'web_search="disabled"',
            ...OFF.flatMap((f) => ['--disable', f]),
            ...(schema ? ['--output-schema', join(files, 'schema.json')] : []),
            ...(model ? ['-m', model] : []),
            '-o', out, '-',
          ], { input: prompt, cwd: work, ms: STEP });
          const said = existsSync(out) ? readFileSync(out, 'utf8').trim() : '';
          if (r.code !== 0 || !said) throw new ModelError(why('Codex', 'codex login', r.err + r.out.slice(-4000)));
          return said;
        }),
      ),
    async signedIn(app, dir) {
      const r = await start(app, ['login', 'status'], { cwd: dir, ms: 15_000 });
      return r.code === 0 && (/api key/i.test(r.out + r.err) ? 'Signed in with an API key' : 'Signed in with your ChatGPT account');
    },
    async models(app, dir) {
      for (const args of [[], ['--bundled']]) {
        const r = await start(app, ['debug', 'models', ...args], { cwd: dir, ms: 20_000 });
        const all = parse(r.out)?.models;
        if (r.code === 0 && Array.isArray(all)) return all.filter((m) => m.slug && m.visibility === 'list').map((m) => ({ id: String(m.slug), name: String(m.display_name || m.slug) }));
      }
      return [];
    },
  },
  'claude-code': {
    name: 'Claude Code',
    bin: 'claude',
    login: 'claude auth login',
    ask: (app, { system, prompt, model, schema }) =>
      inEmpty(async (work) =>
        inEmpty(async (files) => {
          const rules = join(files, 'rules.md');
          writeFileSync(rules, system);
          const r = await start(app, [
            '-p', '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence',
            '--system-prompt-file', rules,
            ...(schema ? ['--json-schema', JSON.stringify(schema)] : []),
            ...(model ? ['--model', model] : []),
          ], { input: prompt, cwd: work, ms: STEP });
          const said = parse(r.out);
          if (r.code !== 0 || !said || said.is_error) throw new ModelError(why('Claude Code', 'claude auth login', `${said?.result ?? r.out.slice(-4000)}\n${r.err}`));
          return schema ? JSON.stringify(said.structured_output ?? null) : String(said.result ?? '').trim();
        }),
      ),
    async signedIn(app, dir) {
      const r = await start(app, ['auth', 'status'], { cwd: dir, ms: 15_000 });
      const s = parse(r.out);
      return !!s?.loggedIn && `Signed in${s.email ? ` as ${s.email}` : ''}`;
    },
    // The app keeps these names pointing at the newest model of each size.
    models: async () => [{ id: 'sonnet', name: 'Sonnet' }, { id: 'opus', name: 'Opus' }, { id: 'haiku', name: 'Haiku' }],
  },
};

const queue = new Map<Kind, Promise<unknown>>();
/** One question at a time for each app, so a busy moment does not start ten of them. */
const inTurn = <T>(kind: Kind, work: () => Promise<T>) => {
  const next = (queue.get(kind) ?? Promise.resolve()).then(work, work);
  queue.set(kind, next.catch(() => {}));
  return next;
};

const need = (kind: Kind) => {
  const app = findApp(APPS[kind].bin);
  if (!app) throw new ModelError(`${APPS[kind].name} is not on this server any more.`);
  return app;
};

const HOW = `

How to reply
You act by using one tool at a time. Reply with one JSON object: "tool" is the name of the tool, and "input" is that tool's input, written as a JSON object inside a string. You will then be told what the tool returned, until a tool ends your turn. You have no other tools: no files, no shell and no web.

Your tools
`;

/** Our own tool loop on top of an app that answers one question at a time. */
export const cliModel = (kind: Kind, model: string): Model => {
  if (model && !/^[\w][\w.:/[\]-]{0,119}$/.test(model)) throw new ModelError('That model name is not right.');
  return {
    async run({ system, messages, tools, maxSteps }: ModelRequest) {
      const app = need(kind);
      const chat = messages.map((m) => `${m.role === 'user' ? 'Visitor' : 'You'}:\n${m.content}`).join('\n\n');
      const ask = (prompt: string, schema?: object) => inTurn(kind, () => APPS[kind].ask(app, { system: whole, prompt, model, schema }));
      const whole = tools.length ? system + HOW + tools.map((t) => `${t.name}: ${t.description}\nInput: ${JSON.stringify(t.schema)}`).join('\n\n') : system;
      if (!tools.length) return ask(chat);
      const schema = {
        type: 'object',
        properties: { tool: { type: 'string', enum: tools.map((t) => t.name) }, input: { type: 'string', description: 'The input for the tool, as JSON.' } },
        required: ['tool', 'input'],
        additionalProperties: false,
      };
      const steps: string[] = [];
      for (let i = 0; i < maxSteps; i++) {
        const said = parse(await ask([chat, steps.length && `What you did so far:\n${steps.join('\n\n')}`, 'Your next tool:'].filter(Boolean).join('\n\n'), schema));
        const input = typeof said?.input === 'string' ? parse(said.input) : said?.input;
        const result = await callTool(tools.find((t) => t.name === said?.tool), input);
        if (result === STOP) return '';
        steps.push(`You used ${String(said?.tool)} with ${JSON.stringify(input)}\nIt returned:\n${wordsOf(result)}`);
      }
      throw new ModelError('The model took too many steps.');
    },
  };
};

export const cliModels = (kind: Kind) => inEmpty((dir) => APPS[kind].models(need(kind), dir));

export const cliState = async (kind: Kind): Promise<PlanState> => {
  const { name, bin, login } = APPS[kind];
  const app = findApp(bin);
  if (!app) return { found: false, signedIn: false, note: `Install ${name} on the computer that runs Supportium, then run ${login} there.` };
  try {
    const who = await inEmpty((dir) => APPS[kind].signedIn(app, dir));
    return who ? { found: true, signedIn: true, note: who } : { found: true, signedIn: false, note: `Run ${login} on the computer that runs Supportium.` };
  } catch {
    return { found: true, signedIn: false, note: `${name} is here, but it did not start.` };
  }
};
