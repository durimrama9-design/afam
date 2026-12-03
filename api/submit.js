// Step 2 of a submission: checks the answers and the uploaded files, saves the application,
// and emails AFAM (if RESEND_API_KEY and NOTIFY_EMAIL are set).
const { send, readJson, sb, BUCKET, UUID } = require('./_lib');

const str = (v, max = 300) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
function clean(d) {
  const owners = Array.isArray(d.owners) ? d.owners.slice(0, 20) : [];
  return {
    name: str(d.name, 150), suffix: str(d.suffix, 20), sufO: str(d.sufO, 40), cap: str(d.cap, 20),
    phone: str(d.phone, 30), email: str(d.email, 120), street: str(d.street, 150), num: str(d.num, 20), city: str(d.city, 60), zip: str(d.zip, 10),
    owners: owners.map((o) => ({ fn: str(o.fn, 80), ln: str(o.ln, 80), pid: str(o.pid, 30), pct: Number(o.pct) || 0, addr: str(o.addr, 200), file: null })),
    dir: { mode: d.dir && d.dir.mode === 'other' ? 'other' : 'owner', idx: Math.max(0, Math.min(owners.length - 1, parseInt(d.dir && d.dir.idx) || 0)),
      fn: str(d.dir && d.dir.fn, 80), ln: str(d.dir && d.dir.ln, 80), pid: str(d.dir && d.dir.pid, 30), addr: str(d.dir && d.dir.addr, 200), file: null },
    acts: (Array.isArray(d.acts) ? d.acts : []).map((c) => str(c, 4)).filter((c) => /^\d{4}$/.test(c)).slice(0, 60),
    lang: d.lang === 'en' ? 'en' : 'sq',
  };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'POST only' });
  try {
    const body = await readJson(req);
    if (body.website) return send(res, 200, { ok: true, id: '', createdAt: new Date().toISOString() }); // honeypot: silently drop bots
    const appId = String(body.appId || '');
    if (!UUID.test(appId)) return send(res, 400, { ok: false, error: 'appId' });
    const d = clean(body.data || {});
    if (!d.name || !(+d.cap > 0) || !d.owners.length || !d.acts.length || d.owners.some((o) => !o.fn || !o.ln || !o.pid))
      return send(res, 400, { ok: false, error: 'missing fields' });
    if (d.owners.length > 1 && Math.abs(d.owners.reduce((a, o) => a + o.pct, 0) - 100) > 0.01) return send(res, 400, { ok: false, error: 'shares' });
    if (d.owners.length === 1) d.owners[0].pct = 100;

    // Match the files that were really uploaded for this application.
    const listed = await sb(`/storage/v1/object/list/${BUCKET}`, { method: 'POST', body: JSON.stringify({ prefix: appId + '/', limit: 50 }) });
    const files = Object.fromEntries((listed || []).map((o) => [o.name.replace(/\.[a-z]+$/, ''), { stored: `${appId}/${o.name}`, type: o.metadata && o.metadata.mimetype, size: o.metadata && o.metadata.size }]));
    const meta = (k, sent) => files[k] ? { ...files[k], name: str(sent && sent.name, 120) || files[k].stored.split('/')[1] } : null;
    const raw = body.data || {};
    d.owners.forEach((o, i) => { o.file = meta(`owners_${i}`, raw.owners && raw.owners[i] && raw.owners[i].file); });
    if (d.owners.some((o) => !o.file)) return send(res, 400, { ok: false, error: 'owner ID missing' });
    if (d.dir.mode === 'other') {
      d.dir.file = meta('dir', raw.dir && raw.dir.file);
      if (!d.dir.file || !d.dir.fn || !d.dir.ln || !d.dir.pid || !d.dir.addr) return send(res, 400, { ok: false, error: 'director' });
    }

    const [row] = await sb('/rest/v1/applications', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ id: appId, data: d, status: 'new' }) });
    await notify(d, row).catch((e) => console.error('email failed', e));
    send(res, 200, { ok: true, id: row.id, createdAt: row.created_at });
  } catch (e) {
    console.error(e);
    send(res, e.code === 413 ? 413 : 500, { ok: false, error: 'server' });
  }
};

async function notify(d, row) {
  const key = process.env.RESEND_API_KEY, to = process.env.NOTIFY_EMAIL;
  if (!key || !to) return;
  const site = (process.env.SITE_URL || '').replace(/\/$/, '');
  const full = `${d.name} ${d.suffix === 'other' ? d.sufO : d.suffix}`.trim();
  const owners = d.owners.map((o) => `${o.fn} ${o.ln}${d.owners.length > 1 ? ` (${o.pct}%)` : ''}`).join(', ');
  const dirName = d.dir.mode === 'other' ? `${d.dir.fn} ${d.dir.ln}` : `${d.owners[d.dir.idx].fn} ${d.owners[d.dir.idx].ln}`;
  const when = new Date(row.created_at).toLocaleString('sq-AL', { timeZone: 'Europe/Belgrade' });
  const text = [
    'Aplikim i ri për regjistrim biznesi', '',
    `Biznesi: ${full}`, `Data: ${when}`, `Kapitali: ${d.cap} €`, `Pronarët: ${owners}`, `Drejtori: ${dirName}`,
    `Telefoni: +383 ${d.phone.replace(/\D/g, '').replace(/^(383|0)/, '')}`, `Email: ${d.email}`, `Komuna: ${d.city}`, `Aktivitetet: ${d.acts.join(', ')}`, '',
    `Hape panelin për detajet, letërnjoftimet dhe dokumentet: ${site ? site + '/#admin' : '(paneli: /#admin)'}`,
  ].join('\n');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.RESEND_FROM || 'AFAM Regjistrimi <onboarding@resend.dev>', to: [to], subject: `AFAM: aplikim i ri – ${full}`, text, ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email) ? { reply_to: d.email } : {}) }),
  });
  if (!r.ok) throw new Error('resend ' + r.status + ' ' + (await r.text()).slice(0, 200));
}
