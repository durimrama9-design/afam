// Step 1 of a submission: hands the browser one-time upload links for the ID documents.
// The files go straight from the browser to the private "ids" bucket, so large scans never pass through Vercel.
const crypto = require('node:crypto');
const { send, readJson, sb, BUCKET, MAX_FILE, TYPES, fileKey, pathFor, URL_ } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'POST only' });
  try {
    const body = await readJson(req, 20 * 1024);
    const files = Array.isArray(body.files) ? body.files : [];
    if (!files.length || files.length > 21) return send(res, 400, { ok: false, error: 'files' });
    const seen = new Set();
    for (const f of files) {
      if (!f || !fileKey(f.key) || seen.has(f.key)) return send(res, 400, { ok: false, error: 'file key' });
      if (!TYPES[f.type]) return send(res, 400, { ok: false, error: 'file type' });
      if (!(f.size > 0 && f.size <= MAX_FILE)) return send(res, 400, { ok: false, error: 'file size' });
      seen.add(f.key);
    }
    const appId = crypto.randomUUID();
    const uploads = [];
    for (const f of files) {
      const path = pathFor(appId, f.key, f.type);
      const j = await sb(`/storage/v1/object/upload/sign/${BUCKET}/${path}`, { method: 'POST', body: '{}' });
      uploads.push({ key: f.key, path, signedUrl: URL_ + '/storage/v1' + j.url });
    }
    send(res, 200, { ok: true, appId, uploads });
  } catch (e) {
    console.error(e);
    send(res, e.code === 413 ? 413 : 500, { ok: false, error: 'server' });
  }
};
