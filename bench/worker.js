import { Buffer } from 'node:buffer';
export default { async fetch(req, env) {
  if (req.headers.get('X-Invite') !== env.CODE) return new Response('no', { status: 403 });
  const p = new URL(req.url).pathname, t = Date.now();
  let body = req.body;
  if (p === '/raw') body = '{"encoding":"base64","content":"' + Buffer.from(await req.arrayBuffer()).toString('base64') + '"}';
  if (p === '/eat') { await req.arrayBuffer(); return Response.json({ ms: Date.now() - t }) }
  const got = Date.now() - t;
  const r = await fetch(`https://api.github.com/repos/${env.REPO}/git/blobs`, { method: 'POST', body, headers: { 'Authorization': `Bearer ${env.GITHUB_TOKEN}`, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'oche-relay', ...(p === '/gz' ? { 'Content-Encoding': 'gzip' } : {}) } });
  const j = await r.json(); return Response.json({ sha: j.sha, status: r.status, got, gh: Date.now() - t - got, msg: j.message });
} };
