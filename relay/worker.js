/* Oche upload relay (Cloudflare Worker).
   Oche can't hold a GitHub token: anyone could read it out of the page. This holds it instead, and only ever adds files:
   nothing here can list, read, change or delete a recording. The one file it rewrites is the log of who sent what (log.js).

   POST /raw     body the bytes of one piece, up to 4 MB                        -> {"sha"}   a third less to send than /piece
   POST /piece   body {"content":"<base64>","encoding":"base64"}  -> {"sha"}   passed straight on, never held in memory (Oche before 29 Dec 2026, and when /raw fails)
   POST /finish  body {who, kind, stamp, game, phone, pairs, files:[{name,size,pieces:[sha]}]}     -> {"branch"}
   GET  /hello   -> {"ok":true} when the invite code is right

   Every upload gets a branch of its own with no history, so deleting the branch really frees the space. */
import { page } from './log.js';

const MAXPIECE = 15e6, MAXRAW = 4.5e6, MAXPIECES = 500;
const SHA = /^[0-9a-f]{40}$/, NAME = /^oche-[a-z0-9-]{1,80}\.(webm|mp4|json)$/;

const sha256 = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(v => v.toString(16).padStart(2, '0')).join('');

export default {
  async fetch(req, env, ctx) {
    const cors = { 'Access-Control-Allow-Origin': env.SITE, 'Vary': 'Origin' };
    const say = (o, status = 200) => Response.json(o, { status, headers: cors });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors,
      'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, X-Invite', 'Access-Control-Max-Age': '86400' } });
    if (!env.INVITE_HASH || !env.GITHUB_TOKEN) return say({ error: 'setup' }, 503);
    if (await sha256(req.headers.get('X-Invite') || '') !== env.INVITE_HASH) return say({ error: 'invite' }, 403);

    const api = (method, path, body, accept = 'application/vnd.github+json') => fetch(`${env.GITHUB_API || 'https://api.github.com'}/repos/${env.REPO}/${path}`, { method, body, headers: {
      'Authorization': `Bearer ${env.GITHUB_TOKEN}`, 'Accept': accept, 'Content-Type': 'application/json', 'User-Agent': 'oche-relay' } });
    const gh = (path, body) => api('POST', 'git/' + path, body);
    /* Adds a line to the log on the main branch. Two people can finish at once: GitHub then refuses the later one, which
       reads the log again and retries. The upload is already safe by now, so a problem here never fails it. */
    const record = async entry => {
      const json = async r => { if (!r.ok) throw new Error(`log ${r.status} ${(await r.text()).slice(0, 200)}`); return r.json() };
      for (let i = 0; i < 5; i++) try {
        const head = (await json(await api('GET', 'git/ref/heads/main'))).object.sha;
        const old = await api('GET', `contents/log.json?ref=${head}`, undefined, 'application/vnd.github.raw+json');
        const log = old.status === 404 ? [] : await json(old);
        if (!log.some(e => e.branch === entry.branch)) log.push(entry);
        const file = (path, content) => ({ path, mode: '100644', type: 'blob', content });
        const base = (await json(await api('GET', `git/commits/${head}`))).tree.sha;
        const tree = (await json(await gh('trees', JSON.stringify({ base_tree: base, tree: [file('log.json', '[\n' + log.map(e => JSON.stringify(e)).join(',\n') + '\n]\n'), file('README.md', page(log))] })))).sha;
        const commit = (await json(await gh('commits', JSON.stringify({ message: `Log: ${entry.kind} from ${entry.who}`, tree, parents: [head] })))).sha;
        await json(await api('PATCH', 'git/refs/heads/main', JSON.stringify({ sha: commit, force: false })));
        return;
      } catch (e) { console.log(e.message); await new Promise(r => setTimeout(r, 500 * 2 ** i + Math.random() * 500)) }
    };
    /* 'wait' tells Oche to pause and try the same piece again; GitHub's own message stays in the log */
    const failed = async r => {
      const t = await r.text(); console.log('github', r.status, t.slice(0, 300));
      const busy = r.status === 429 || r.status === 403 && (r.headers.has('Retry-After') || /rate limit/i.test(t));
      return busy ? say({ error: 'wait' }, 429) : say({ error: [401, 403, 404].includes(r.status) ? 'token' : 'github' }, 502);
    };

    const path = new URL(req.url).pathname;
    try {
      if (req.method === 'GET' && path === '/hello') return say({ ok: true });

      /* GitHub only takes text, so the bytes are turned into it here. Cloudflare's free plan allows about 10 ms of work a request,
         which is what 4 MB takes: bigger pieces risk being cut off. */
      if (req.method === 'POST' && path === '/raw') {
        const n = +req.headers.get('Content-Length');
        if (!n || n > MAXRAW) return say({ error: 'size' }, 413);
        const r = await gh('blobs', '{"encoding":"base64","content":"' + new Uint8Array(await req.arrayBuffer()).toBase64() + '"}');
        return r.ok ? say({ sha: (await r.json()).sha }) : failed(r);
      }

      if (req.method === 'POST' && path === '/piece') {
        const n = +req.headers.get('Content-Length');
        if (!n || n > MAXPIECE) return say({ error: 'size' }, 413);
        const r = await gh('blobs', req.body);
        return r.ok ? say({ sha: (await r.json()).sha }) : failed(r);
      }

      if (req.method === 'POST' && path === '/finish') {
        if (+req.headers.get('Content-Length') > 1e5) return say({ error: 'size' }, 413);
        const { who, kind, stamp, game, phone, pairs, files } = await req.json();
        const ok = ['camera', 'testdata'].includes(kind) && /^\d{8}-\d{4}$/.test(stamp) && Array.isArray(files) && files.length > 0 && files.length <= 4
          && files.every(f => NAME.test(f.name) && Array.isArray(f.pieces) && f.pieces.length > 0 && f.pieces.every(p => SHA.test(p)))
          && files.reduce((t, f) => t + f.pieces.length, 0) <= MAXPIECES;
        if (!ok) return say({ error: 'bad' }, 400);
        const person = String(who || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'someone';
        /* game: when it started, the same number on everything from one game, both phones included.
           phone: which one filmed it, and the link codes it shared with the other one: the same code means the same game */
        const from = ['single', 'first', 'second', 'mixed'].includes(phone) ? phone : 'unknown';
        const link = (Array.isArray(pairs) ? pairs : []).map(String).filter(c => /^\d{6}$/.test(c)).slice(0, 20);
        const list = files.map(f => ({ name: f.name, size: +f.size || 0, pieces: f.pieces.map((sha, i) => ({ path: `${f.name}.${String(i).padStart(3, '0')}`, sha })) }));
        const tree = list.flatMap(f => f.pieces.map(p => ({ path: p.path, mode: '100644', type: 'blob', sha: p.sha })));
        const manifest = { app: 'oche', kind, who: person, phone: from, pairs: link, game: Number.isSafeInteger(game) ? game : null, stamp, sent: new Date().toISOString(), files: list.map(f => ({ name: f.name, size: f.size, pieces: f.pieces.map(p => p.path) })) };
        tree.push({ path: 'manifest.json', mode: '100644', type: 'blob', content: JSON.stringify(manifest, null, 1) });
        const t = await gh('trees', JSON.stringify({ tree })); if (!t.ok) return failed(t);
        const c = await gh('commits', JSON.stringify({ message: `${kind} ${stamp} from ${person}`, tree: (await t.json()).sha, parents: [] })); if (!c.ok) return failed(c);
        const branch = `${kind}/${stamp}-${person}-${from}-${crypto.randomUUID().slice(0, 6)}`;
        const b = await gh('refs', JSON.stringify({ ref: `refs/heads/${branch}`, sha: (await c.json()).sha })); if (!b.ok) return failed(b);
        ctx.waitUntil(record({ sent: manifest.sent, who: person, kind, phone: from, size: list.reduce((t, f) => t + f.size, 0), branch }));
        return say({ branch });
      }
      return say({ error: 'bad' }, 404);
    } catch (e) { console.log('relay', e.message); return say({ error: 'github' }, 502) }
  }
};
