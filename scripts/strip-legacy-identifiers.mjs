// scripts/strip-legacy-identifiers.mjs — remove author identifiers from design records saved before the consent notice.
// Keeps every design (prompt, scores, image, dates); deletes only authorEmail, authorUid, authorName and authorPhotoUrl
// from records with no consent_given field. Uses the Firebase CLI login (project owner) for the write.
// Dry run by default:   node scripts/strip-legacy-identifiers.mjs
// Apply:                node scripts/strip-legacy-identifiers.mjs --apply
import { createRequire } from 'module';
import { execSync } from 'child_process';

const FIELDS = ['authorEmail', 'authorUid', 'authorName', 'authorPhotoUrl'];
const PROJECT = 'ava-sites-tool';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const apply = process.argv.includes('--apply');

const require = createRequire(import.meta.url);
const ft = execSync('npm root -g').toString().trim() + '/firebase-tools/lib/';
const auth = require(ft + 'auth.js');
const scopes = require(ft + 'scopes.js');

const account = auth.getGlobalDefaultAccount();
if (!account) throw new Error('Firebase CLI is not logged in');
const tok = (await auth.getAccessToken(account.tokens.refresh_token, [scopes.CLOUD_PLATFORM])).access_token;
const H = { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' };

let docs = [], next = '';
do {
  const r = await fetch(`${BASE}/designs?pageSize=300${next ? '&pageToken=' + next : ''}`, { headers: H });
  if (!r.ok) throw new Error('list failed ' + r.status);
  const d = await r.json();
  docs = docs.concat(d.documents || []);
  next = d.nextPageToken || '';
} while (next);

const targets = docs.filter(d => !('consent_given' in (d.fields || {})) && FIELDS.some(f => f in (d.fields || {})));
console.log(`${docs.length} designs; ${targets.length} without consent hold author identifiers (${apply ? 'APPLY' : 'dry run'})`);
let done = 0;
for (const d of targets) {
  const present = FIELDS.filter(f => f in d.fields);
  if (!apply) { console.log('  would clear', d.name.split('/').pop(), present.join(', ')); continue; }
  // updateMask lists the fields; leaving them out of the body deletes them
  const mask = present.map(f => 'updateMask.fieldPaths=' + f).join('&');
  const r = await fetch(`https://firestore.googleapis.com/v1/${d.name}?${mask}&currentDocument.exists=true`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: {} }) });
  if (!r.ok) { console.log('  FAILED', d.name.split('/').pop(), r.status, (await r.text()).slice(0, 200)); continue; }
  done++;
}
if (apply) console.log(`cleared identifiers on ${done} of ${targets.length} records`);
