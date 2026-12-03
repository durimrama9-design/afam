// Optional: run the site on your own server instead of Vercel (Node 18+, no dependencies).
//   SUPABASE_URL=... SUPABASE_ANON_KEY=... NOTIFY_EMAIL=... SITE_URL=... PORT=3000 node server.js
// Put it behind nginx/Apache (HTTPS) and keep it running with systemd or pm2. See README.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PUBLIC = path.join(__dirname, 'public');
const API = { config: require('./api/config'), start: require('./api/start'), submit: require('./api/submit') };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const SECURITY = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "frame-ancestors 'self' https://afam-ks.com https://*.afam-ks.com",
};

http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);
  const url = new URL(req.url, 'http://localhost');
  const m = url.pathname.match(/^\/api\/(config|start|submit)\/?$/);
  if (m) {
    try { await API[m[1]](req, res); } catch (e) { console.error(e); if (!res.headersSent) { res.statusCode = 500; res.end('{"ok":false}'); } }
    return;
  }
  let file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname)));
  if (!file.startsWith(PUBLIC)) { res.statusCode = 403; return res.end(); }
  if (file === PUBLIC || file.endsWith(path.sep)) file = path.join(file, 'index.html');
  fs.readFile(file, (err, data) => {
    if (err) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(data);
  });
}).listen(process.env.PORT || 3000, () => console.log('AFAM on port ' + (process.env.PORT || 3000)));
