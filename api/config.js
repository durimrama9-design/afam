// Public config for the browser: the Supabase URL and anon key (both are meant to be public;
// the database is protected by Row Level Security, see supabase/schema.sql).
module.exports = (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.end(JSON.stringify({ url: (process.env.SUPABASE_URL || '').replace(/\/$/, ''), anon: process.env.SUPABASE_ANON_KEY || '' }));
};
