// Build a browser runtime config from .env without bundling private secrets.
// Only SUPABASE_URL and SUPABASE_ANON_KEY are emitted; never add server secrets here.
const fs = require('node:fs');
const path = require('node:path');
const envFile = path.resolve(process.cwd(), '.env');
if (!fs.existsSync(envFile)) {
  console.error('Missing .env. Copy .env.example to .env and set SUPABASE_URL and SUPABASE_ANON_KEY.');
  process.exit(1);
}
const env = {};
for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m && !m[1].startsWith('#')) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
}
for (const k of ['SUPABASE_URL','SUPABASE_ANON_KEY']) {
  if (!env[k] || /YOUR_|CHANGE_ME/i.test(env[k])) {
    console.error(`Set ${k} in .env before building.`);
    process.exit(1);
  }
}
const out = `/* Generated from local .env. This contains only public browser credentials. */\nwindow.BT_ENV = ${JSON.stringify({SUPABASE_URL:env.SUPABASE_URL,SUPABASE_ANON_KEY:env.SUPABASE_ANON_KEY})};\n`;
fs.writeFileSync(path.resolve(process.cwd(),'js/runtime-config.js'),out,{mode:0o600});
console.log('Created js/runtime-config.js (public URL/key only).');
