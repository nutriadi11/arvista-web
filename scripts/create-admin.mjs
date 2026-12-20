import { openDatabase, isoNow } from '../src/database.mjs';
import { createId, hashPassword, normalizeEmail, validEmail } from '../src/auth.mjs';
const email = normalizeEmail(process.argv[2]);
if (!validEmail(email) || process.stdin.isTTY) {
  console.error('Usage: provide email as argument and a 12+ character password through redirected stdin (not a command-line argument).');
  process.exit(1);
}
let password = '';
for await (const chunk of process.stdin.setEncoding('utf8')) { password += chunk; if (password.length > 130) throw new Error('Password too long'); }
password = password.replace(/\r?\n$/, '');
const db = openDatabase();
try {
  const existing = db.prepare('SELECT id FROM users WHERE email=?').get(email);
  if (existing) throw new Error('An account with this email already exists; use a different email.');
  const hash = await hashPassword(password);
  db.prepare('INSERT INTO users VALUES (?,?,?,?,?,?)').run(createId(), email, 'Arvista administrator', 'admin', hash, isoNow());
  console.log('Administrator created: ' + email);
} finally { db.close(); }
