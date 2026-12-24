// my-settings.txt (KEY=value lines) -> process.env. Real environment variables still win.
// The file is created blank on first run with an entry for everything the museum can use. An existing file only ever
// gains entries it is missing; what is already in it is never changed.
const fs = require('fs'), path = require('path'), os = require('os');
const FILE = path.join(__dirname, 'my-settings.txt');
const SECTIONS = [
  ['PLAYSTATION', [
    ['PSN_NAME', 'Your PSN ID'],
    ['NPSSO', 'Access code. Sign in at playstation.com, open https://ca.account.sony.com/api/v1/ssocookie and copy the long code. Treat it like a password'],
  ]],
  ['STEAM', [
    ['STEAM_ID', 'Your Steam ID (17 digits) or profile name'],
    ['STEAM_KEY', 'Web API key from steamcommunity.com/dev/apikey'],
  ]],
  ['XBOX', [
    ['XBOX_TAG', 'Your gamertag'],
    ['XBOX_KEY', 'OpenXBL key from xbl.io'],
  ]],
  ['RETROACHIEVEMENTS', [
    ['RA_USER', 'Your RetroAchievements username'],
    ['RA_KEY', 'Web API key from retroachievements.org, Settings > Applications'],
  ]],
  ['EXTRAS (restart the museum after changing these)', [
    ['RAWG_KEY', 'Metacritic score posters: free key from rawg.io/apidocs'],
    ['OPENRGB_PATH', 'Lights that follow you: full path to OpenRGB.exe (start its SDK Server first)'],
    ['OPENRGB_HOST', 'OpenRGB server address. Blank means 127.0.0.1:6742'],
    ['RGB_PS_PROFILE', 'OpenRGB profile to load in each place. Blank means use the plain light colour'],
    ['RGB_XBOX_PROFILE', ''],
    ['RGB_STEAM_PROFILE', ''],
    ['RGB_RETRO_PROFILE', ''],
    ['RGB_OUTSIDE_PROFILE', ''],
    ['RGB_PS', 'Plain light colour in each place, six characters such as 0040FF. Blank means the built-in colour'],
    ['RGB_XBOX', ''],
    ['RGB_STEAM', ''],
    ['RGB_RETRO', ''],
    ['RGB_OUTSIDE', ''],
  ]],
];
const HEAD = ['# Trophy & Achievement Halls settings',
  '# Everything here is optional. Leave anything you do not want blank.',
  '# To add an account later: type after the = sign, save this file, then refresh the museum page.',
  '# Keep this file private. Never share it or upload it.'];
function parse(txt) {
  const o = {};
  for (const l of txt.split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && m[2] && !l.trim().startsWith('#')) o[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return o;
}
// Blank entries for the wanted keys only, under their section headings.
function lines(want) {
  const out = [];
  for (const [title, fields] of SECTIONS) {
    const f = fields.filter(([k]) => want(k)); if (!f.length) continue;
    out.push('', '# ---- ' + title + ' ----');
    for (const [k, d] of f) { if (d) out.push('# ' + d); out.push(k + '='); }
  }
  return out;
}
// Make sure the file exists and has every entry. Returns the names it added.
function ensure() {
  try {
    if (!fs.existsSync(FILE)) { fs.writeFileSync(FILE, HEAD.concat(lines(() => true), '').join(os.EOL), { flag: 'wx' }); return ['(new file)']; }
    const txt = fs.readFileSync(FILE, 'utf8'), missing = k => !new RegExp('^\\s*#?\\s*' + k + '\\s*=', 'm').test(txt);
    const extra = lines(missing); if (!extra.length) return [];
    const nl = txt.includes('\r\n') ? '\r\n' : '\n';
    fs.appendFileSync(FILE, (!txt || txt.endsWith('\n') ? '' : nl) + extra.join(nl) + nl);
    return extra.filter(l => /^[A-Z_]+=$/.test(l)).map(l => l.slice(0, -1));
  } catch (e) { console.log('Could not update my-settings.txt: ' + e.message); return []; }
}
// Read the file into process.env. Safe to call again: picks up edits made while the museum is running.
const fromFile = {};
function load() {
  let o; try { o = parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return -1; }
  for (const k in fromFile) if (!(k in o)) { if (process.env[k] === fromFile[k]) delete process.env[k]; delete fromFile[k]; }
  for (const k in o) if (!process.env[k] || process.env[k] === fromFile[k]) { process.env[k] = o[k]; fromFile[k] = o[k]; }
  return Object.keys(o).length;
}
module.exports = { load, ensure, FILE, exists: () => fs.existsSync(FILE) };
if (require.main === module) { const a = ensure(); console.log(a.length ? 'my-settings.txt: added ' + a.join(', ') : 'my-settings.txt already has every entry.'); }
