// Creates .env for docker-compose.prod.yml. Existing values are always kept.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const target = path.resolve(process.argv[2] || path.join(root, '.env'));
const SECRETS = [
  'POSTGRES_PASSWORD', 'MONGO_PASSWORD', 'ADMIN_TOKEN_SECRET', 'INTERNAL_SERVICE_KEY', 'ALERT_UNSUBSCRIBE_SECRET',
  'CANDIDATE_SESSION_SECRET', 'PROVIDER_WEBHOOK_SECRET', 'RESUME_SERVICE_TOKEN', 'REPORT_IP_SALT', 'GRAFANA_ADMIN_PASSWORD',
];

const template = fs.readFileSync(path.join(root, 'production.env.example'), 'utf8');
const existed = fs.existsSync(target);
let content = existed ? fs.readFileSync(target, 'utf8') : template;
const has = (key) => new RegExp(`^${key}=`, 'm').test(content);

const missing = template.match(/^[A-Z_]+=.*$/gm).filter((line) => !has(line.split('=')[0]));
if (missing.length) content = `${content.trimEnd()}\n\n# Added by scripts/init-production.js\n${missing.join('\n')}\n`;
const created = SECRETS.filter((key) => new RegExp(`^${key}=\\s*$`, 'm').test(content));
for (const key of created) {
  content = content.replace(new RegExp(`^${key}=\\s*$`, 'm'), `${key}=${crypto.randomBytes(24).toString('hex')}`);
}
fs.writeFileSync(target, content, { mode: 0o600 });
fs.mkdirSync(path.join(root, 'secrets'), { recursive: true });

console.log(`${existed ? 'Updated' : 'Created'} ${target} (${created.length} new secrets).`);
const value = (key) => (content.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1] || '').trim();
const todo = [];
if (value('SITE_ADDRESS').startsWith(':')) todo.push('SITE_ADDRESS and PUBLIC_URL: your domain, for HTTPS');
if (!value('OPERATOR_NAME') || !value('CONTACT_EMAIL')) todo.push('OPERATOR_NAME and CONTACT_EMAIL: shown on the privacy page');
if (!value('FIREBASE_WEB_API_KEY')) todo.push('FIREBASE_*: needed for sign-in');
if (!fs.existsSync(path.join(root, 'secrets', 'firebase-service-account.json'))) todo.push('secrets/firebase-service-account.json: needed for sign-in');
if (!value('SMTP_HOST')) todo.push('SMTP_*: needed to send alert emails');
if (todo.length) console.log(`Still to fill in:\n- ${todo.join('\n- ')}`);
