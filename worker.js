/**
 * Orbit — Worker script for a GitHub-connected Cloudflare WORKER with static assets
 * (this is the setup for https://<worker>.<account>.workers.dev sites).
 *
 * Repo root needs:
 *   worker.js        (this file)
 *   wrangler.jsonc   { "name": "ss-test", "main": "worker.js", "assets": { "directory": "./", "run_worker_first": true } }
 *   index.html       (the app)
 *
 * Every request for /objects or /objects/<id> is answered by the tiny room directory below;
 * everything else is served from your static files (env.ASSETS). Same origin, so the app needs
 * no configuration and there is nothing to paste into "Room server".
 *
 * Room record: { host: <admin peer id>, pw: <password hash>, ts: <heartbeat> }.
 * The admin rewrites it every 3 s (upsert), so:
 *   - admin gone => heartbeats stop => the invite link dies on its own;
 *   - if Cloudflare recycles the isolate, the next heartbeat re-creates the record with the
 *     SAME room id, so a live room heals itself and the link keeps working.
 *
 * API:
 *   POST   /objects        { name, data:{host,pw,ts} }  -> { id, data }
 *   GET    /objects/:id    -> { id, data }              (404 once missing or heartbeat stale)
 *   PUT    /objects/:id    { name, data:{host,pw,ts} }  -> { id, data }   (upsert)
 *   DELETE /objects/:id    -> { message }
 *
 * Trust model: anyone holding a room id can rewrite that room's record, the same trust level as
 * holding the invite link. Records hold no personal data and expire within seconds.
 */

const rooms = new Map();          // room id -> { name, data } (in-isolate, self-healing via upsert)
const STALE_MS = 20000;           // no heartbeat for 20 s => the room is gone
const MAX_ROOMS = 2000;           // basic hygiene so a free isolate never grows unbounded

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS },
  });
}

function cleanData(raw) {
  const d = raw && typeof raw === 'object' ? (raw.data && typeof raw.data === 'object' ? raw.data : raw) : null;
  if (!d || typeof d.host !== 'string' || !d.host || d.host.length > 80) return null;
  return {
    v: 1,
    host: d.host,
    pw: typeof d.pw === 'string' ? d.pw.slice(0, 128) : '',
    ts: Date.now(),               // the server stamps the heartbeat, clients cannot fake freshness
  };
}

function sweep() {
  const now = Date.now();
  for (const [id, rec] of rooms) if (now - (+rec.data.ts || 0) > STALE_MS) rooms.delete(id);
}

async function objects(request) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  const parts = new URL(request.url).pathname.split('/').filter(Boolean);
  const at = parts.lastIndexOf('objects');
  const id = (parts[at + 1] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

  if (rooms.size > MAX_ROOMS) sweep();

  if (request.method === 'POST' && !id) {
    const data = cleanData(await request.json().catch(() => null));
    if (!data) return json({ message: 'Expected { data: { host, pw, ts } }' }, 400);
    const newId = crypto.randomUUID().replace(/-/g, '');
    rooms.set(newId, { name: 'orbit-room', data });
    return json({ id: newId, name: 'orbit-room', createdAt: Date.now(), data });
  }

  if (!id) {
    if (request.method === 'GET') return json({ service: 'orbit-room-directory', usage: 'POST/GET/PUT/DELETE /objects[/:id]' });
    return json({ message: 'Missing object id' }, 400);
  }

  const rec = rooms.get(id);
  const fresh = rec && Date.now() - (+rec.data.ts || 0) < STALE_MS;

  if (request.method === 'GET') {
    if (!fresh) { rooms.delete(id); return json({ message: 'Object with id = ' + id + ' not found' }, 404); }
    return json({ id, name: rec.name, data: rec.data });
  }

  if (request.method === 'PUT') {
    const data = cleanData(await request.json().catch(() => null));
    if (!data) return json({ message: 'Expected { data: { host, pw, ts } }' }, 400);
    rooms.set(id, { name: 'orbit-room', data });   // upsert: a live room always re-registers itself
    return json({ id, name: 'orbit-room', updatedAt: Date.now(), data });
  }

  if (request.method === 'DELETE') {
    rooms.delete(id);
    return json({ message: 'Object with id = ' + id + ' has been deleted.' });
  }

  return json({ message: 'Method not allowed' }, 405);
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/objects' || path.startsWith('/objects/')) return objects(request);
    if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') return env.ASSETS.fetch(request);
    return new Response('Static assets are not bound. Check the [assets] section of wrangler.jsonc.', { status: 500 });
  },
};
