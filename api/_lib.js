// Shared helpers for the Vercel functions. Uses only Node 18+ built-ins (fetch, crypto).
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SERVICE = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(); // legacy service_role JWT (eyJ...) or new sb_secret_... key
const BUCKET = 'ids';
const MAX_FILE = 10 * 1024 * 1024;
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf' };

function send(res, code, body) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readJson(req, limit = 300 * 1024) {
  if (req.body && typeof req.body === 'object') return req.body;
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw Object.assign(new Error('too large'), { code: 413 }); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

async function sb(path, opt = {}) {
  if (!URL_ || !SERVICE) throw new Error('Supabase env vars missing');
  const r = await fetch(URL_ + path, { ...opt, headers: { apikey: SERVICE, ...(SERVICE.startsWith('eyJ') ? { Authorization: 'Bearer ' + SERVICE } : {}), 'Content-Type': 'application/json', ...(opt.headers || {}) } });
  const text = await r.text();
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const fileKey = (k) => /^(owners\.(1?\d)|dir)$/.test(k);
const pathFor = (appId, key, type) => `${appId}/${key.replace('.', '_')}.${TYPES[type]}`;

module.exports = { URL_, SERVICE, BUCKET, MAX_FILE, TYPES, send, readJson, sb, UUID, fileKey, pathFor };
