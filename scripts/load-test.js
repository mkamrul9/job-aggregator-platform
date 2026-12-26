#!/usr/bin/env node
// Load test with simulated visitors who browse, search, open jobs, use their account and the resume tools.
//
//   node scripts/load-test.js --url http://localhost:8080 --users 1000 --seconds 60
//
// Each visitor keeps one connection and pauses 1 to 5 seconds between actions, like a person reading.
// --emulator http://localhost:9099 also signs a quarter of the visitors in (Firebase Auth emulator only).
// Each visitor sends its own X-Forwarded-For address. The gateway must trust the machine running this
// test, otherwise all visitors share one address and the rate limit (429) answers instead.
const http = require('http');
const https = require('https');

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = new URL(arg('url', 'http://localhost'));
const USERS = Number(arg('users', 1000));
const SECONDS = Number(arg('seconds', 60));
const RAMP = Number(arg('ramp', 15));
const EMULATOR = arg('emulator', null);
const lib = BASE.protocol === 'https:' ? https : http;

const stats = {};
let inFlight = 0;
let peak = 0;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function request(agent, name, method, path, { headers = {}, body, base = BASE, ok = [200] } = {}) {
  return new Promise((resolve) => {
    const started = process.hrtime.bigint();
    inFlight += 1;
    peak = Math.max(peak, inFlight);
    let finished = false;
    const done = (status, data) => {
      if (finished) return;
      finished = true;
      inFlight -= 1;
      const s = (stats[name] ||= { times: [], errors: {} });
      s.times.push(Number(process.hrtime.bigint() - started) / 1e6);
      const good = ok.includes(status);
      if (!good) s.errors[status] = (s.errors[status] || 0) + 1;
      resolve({ good, status, data });
    };
    const req = lib.request(
      { agent, method, host: base.hostname, port: base.port, path, timeout: 30_000,
        headers: { ...headers, ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}) } },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => done(res.statusCode, Buffer.concat(chunks)));
        res.on('error', () => done('broken', null));
      },
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => done(e.message === 'timeout' ? 'timeout' : e.code || 'error', null));
    req.end(body);
  });
}

const TERMS = ['python', 'react', 'data analyst', 'java developer', 'devops', 'product manager', 'golang', 'designer', 'machine learning',
  'android', 'qa engineer', 'sales', 'security', 'node.js', 'customer support', 'ios', 'backend engineer', 'marketing', 'aws', 'intern'];
const FILTERS = ['', '&remote_eligibility=FULLY_REMOTE', '&seniority=SENIOR', '&seniority=ENTRY', '&location=India', '&location=Germany', '&job_type=FULL_TIME'];
const RESUME = {
  name: 'Load Tester', headline: 'Backend Engineer', email: 'tester@example.com', phone: '+880 1700-000000',
  summary: 'Backend engineer who builds reliable services.',
  experience: [{ title: 'Engineer', company: 'Example', start: 'Jan 2020', end: 'Present', bullets: ['Built APIs in Python for 200 clients', 'Reduced costs by 30%'] }],
  education: [{ degree: 'BSc in Computer Science', school: 'Example University', start: '2015', end: '2019' }], skills: ['Python', 'PostgreSQL', 'Docker'],
};
const RESUME_TEXT = `Load Tester\nBackend Engineer\ntester@example.com | +880 1700-000000\nExperience\nEngineer, Example\nJan 2020 - Present\n${'- Built APIs in Python for 200 clients\n'.repeat(20)}Education\nBSc, Example University 2015 - 2019\nSkills\nPython, PostgreSQL, Docker`;

async function visitor(n, until, token) {
  await sleep((n / USERS) * RAMP * 1000);
  const agent = new lib.Agent({ keepAlive: true, maxSockets: 1 });
  const headers = { 'X-Forwarded-For': `100.${64 + (n >> 16)}.${(n >> 8) & 255}.${n & 255}`, Accept: 'application/json', 'Accept-Encoding': 'gzip' };
  const plain = { ...headers, 'Accept-Encoding': 'identity' };
  const get = (name, path, extra) => request(agent, name, 'GET', path, { headers: plain, ...extra });
  let jobs = [];
  await get('open site', '/', { headers });
  while (Date.now() < until) {
    const dice = Math.random();
    if (dice < 0.45 || !jobs.length) {
      // Half the searches combine two terms, so thousands of different ones miss the gateway's cache
      const words = Math.random() < 0.5 ? pick(TERMS) : `${pick(TERMS)} ${pick(TERMS)}`;
      const q = Math.random() < 0.7 ? `q=${encodeURIComponent(words)}&sort=relevance` : 'sort=date_desc';
      const res = await get('search jobs', `/api/v1/jobs?${q}${pick(FILTERS)}&limit=10`);
      if (res.good) jobs = JSON.parse(res.data).items || [];
    } else if (dice < 0.75) {
      await get('open job', `/api/v1/jobs/${pick(jobs).id}`);
    } else if (dice < 0.8) {
      await get('apply link', `/api/v1/jobs/${pick(jobs).id}/outbound`, { headers: { ...plain, Accept: 'text/html' }, ok: [302] });
    } else if (dice < 0.94 && token) {
      const auth = { ...plain, Authorization: `Bearer ${token}` };
      const job = pick(jobs);
      const action = pick(['save', 'saved', 'recs', 'draft']);
      if (action === 'save') {
        await request(agent, 'save job', 'POST', `/api/v1/users/saved-jobs/${job.id}`, { headers: { ...auth, 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: job.title, company: job.company, location: job.location }), ok: [200, 201] });
      } else if (action === 'saved') await get('list saved', '/api/v1/users/saved-jobs', { headers: auth });
      else if (action === 'recs') await get('recommendations', '/api/v1/users/recommendations?limit=20', { headers: auth });
      else await request(agent, 'save resume draft', 'PUT', '/api/v1/users/resume/draft', { headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ content: RESUME }) });
    } else if (dice < 0.94) {
      await get('open site', '/', { headers });
    } else if (dice < 0.985) {
      const body = new URLSearchParams({ resume_text: RESUME_TEXT, job_description: 'Python engineer with Kubernetes and AWS experience' }).toString();
      await request(agent, 'ATS check', 'POST', '/api/v1/resume/ats/analyze', { headers: { ...plain, 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    } else {
      await request(agent, 'make PDF', 'POST', '/api/v1/resume/render/pdf', { headers: { ...plain, 'Content-Type': 'application/json' }, body: JSON.stringify(RESUME) });
    }
    await sleep(1000 + Math.random() * 4000);
  }
  agent.destroy();
}

async function signIn(count) {
  const base = new URL(EMULATOR);
  const agent = new http.Agent({ keepAlive: true, maxSockets: 10 });
  const run = Date.now();
  const tokens = [];
  const one = async (i) => {
    const res = await request(agent, 'setup', 'POST', '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake', {
      base, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `load-${run}-${i}@example.com`, password: 'load-test-only', returnSecureToken: true }) });
    if (!res.good) throw new Error(`Emulator sign-up failed: ${res.status}`);
    const token = JSON.parse(res.data).idToken;
    const sync = await request(agent, 'setup', 'POST', '/api/v1/users/sync', {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-Forwarded-For': `100.80.${i >> 8}.${i & 255}` }, body: '{}', ok: [200, 201] });
    if (!sync.good) throw new Error(`Account setup failed: ${sync.status} ${sync.data}`);
    tokens.push(token);
  };
  for (let i = 0; i < count; i += 10) await Promise.all(Array.from({ length: Math.min(10, count - i) }, (_, k) => one(i + k)));
  agent.destroy();
  return tokens;
}

(async () => {
  const tokens = EMULATOR ? await signIn(Math.ceil(USERS / 4)) : [];
  delete stats.setup;
  peak = 0;
  console.log(`${USERS} visitors (${tokens.length} signed in) at ${BASE.origin}, arriving over ${RAMP}s, then ${SECONDS}s at full load`);
  const started = Date.now();
  const until = started + (RAMP + SECONDS) * 1000;
  await Promise.all(Array.from({ length: USERS }, (_, n) => visitor(n, until, tokens[n])));
  const elapsed = (Date.now() - started) / 1000;

  let total = 0;
  let failed = 0;
  const all = [];
  const row = (name, times, errors) => {
    times.sort((a, b) => a - b);
    const p = (q) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * q))]);
    const bad = Object.values(errors).reduce((a, b) => a + b, 0);
    console.log(`${name.padEnd(20)}${String(times.length).padStart(8)}${String(p(0.5)).padStart(8)}${String(p(0.95)).padStart(8)}${String(p(0.99)).padStart(8)}${String(bad).padStart(8)}  ${bad ? JSON.stringify(errors) : ''}`);
    return bad;
  };
  console.log(`${'action'.padEnd(20)}${'count'.padStart(8)}${'p50 ms'.padStart(8)}${'p95 ms'.padStart(8)}${'p99 ms'.padStart(8)}${'failed'.padStart(8)}`);
  for (const [name, s] of Object.entries(stats)) {
    failed += row(name, s.times, s.errors);
    total += s.times.length;
    for (const t of s.times) all.push(t);
  }
  row('ALL', all, failed ? { total: failed } : {});
  const rate = failed / total;
  console.log(`${Math.round(total / elapsed)} requests per second, ${(rate * 100).toFixed(2)}% failed, at most ${peak} requests at the same moment`);
  const p95 = all[Math.floor(all.length * 0.95)];
  const passed = rate < 0.01 && p95 < 1000;
  console.log(passed ? 'PASS: under 1% failed and 95% of requests finished within 1 second' : 'FAIL: the target is under 1% failed and 95% of requests within 1 second');
  process.exit(passed ? 0 : 1);
})().catch((e) => { console.error(e.message); process.exit(1); });
