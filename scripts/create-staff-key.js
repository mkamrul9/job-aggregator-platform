// Makes an access key for the admin page. Run it on the server, in the project folder:
//   node scripts/create-staff-key.js "Full Name" name@example.com admin
//   node scripts/create-staff-key.js "Full Name" name@example.com operator 90
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROLES = { admin: 'ADMIN', operator: 'OPERATOR', 'read-only': 'READ_ONLY' };
const DEFAULT_DAYS = 30;
const MAX_DAYS = 365;
const USAGE = `Usage: node scripts/create-staff-key.js "Full Name" name@example.com <role> [days]

Roles:
  admin      can change everything
  operator   can manage job listings, rejected jobs and user reports
  read-only  can look, but not change anything

A key works for ${DEFAULT_DAYS} days unless you give a number of days (${MAX_DAYS} at most).`;

function createStaffKey({ name, email, role, days = DEFAULT_DAYS }, secret) {
  if (!secret) throw new Error('ADMIN_TOKEN_SECRET is not set. Run "node scripts/init-production.js" first.');
  if (!name?.trim()) throw new Error('Give the person\'s name.');
  if (!/^[^\s@]+@[^\s@]+$/.test(email || '')) throw new Error('Give the person\'s email address.');
  if (!Object.hasOwn(ROLES, role || '')) throw new Error(`Choose a role: ${Object.keys(ROLES).join(', ')}.`);
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) throw new Error(`Days must be a whole number from 1 to ${MAX_DAYS}.`);

  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const claims = {
    iss: 'seekers-auth', aud: 'seekers-admin', sub: email, email, name: name.trim(), role: ROLES[role], iat: now, exp: now + days * 86400,
  };
  const content = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}`;
  const signature = crypto.createHmac('sha256', secret).update(content).digest('base64url');
  return { key: `${content}.${signature}`, expires: new Date(claims.exp * 1000) };
}

function readSecret() {
  if (process.env.ADMIN_TOKEN_SECRET) return process.env.ADMIN_TOKEN_SECRET;
  const file = path.join(__dirname, '..', '.env');
  const line = fs.existsSync(file) && fs.readFileSync(file, 'utf8').match(/^ADMIN_TOKEN_SECRET=(.*)$/m);
  return line ? line[1].trim().replace(/^(['"])(.*)\1$/, '$2') : '';
}

if (require.main === module) {
  const [name, email, role, days] = process.argv.slice(2);
  try {
    const { key, expires } = createStaffKey({ name, email, role, days: days === undefined ? DEFAULT_DAYS : Number(days) }, readSecret());
    console.log(`${key}\n`);
    console.error(`Staff key for ${name} (${role}), works until ${expires.toISOString().slice(0, 10)}.`);
    console.error('Give it to them privately, like a password. It is not saved anywhere, so copy it now.');
  } catch (err) {
    console.error(`${err.message}\n\n${USAGE}`);
    process.exitCode = 1;
  }
}

module.exports = { createStaffKey };
