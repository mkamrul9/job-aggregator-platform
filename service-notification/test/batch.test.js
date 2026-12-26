const { describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { DurableNotificationStore } = require('../src/storage');
const { DeliveryDispatcher } = require('../src/dispatcher');
const { DurableNotificationWorker } = require('../src/worker');
const { processJobBatch } = require('../src/batch-matcher');
const { digestWindow } = require('../src/digest-window');

const alert = (overrides = {}) => ({
  id: 'a1',
  candidate_id: 'u1',
  email: 'u1@example.com',
  email_verified: true,
  query: 'Python',
  location: null,
  frequency: 'DAILY',
  active: true,
  source_updated_at: '2026-12-01T00:00:00.000Z',
  ...overrides,
});
const event = (i, overrides = {}) => ({
  event_id: `e${i}`,
  payload: {
    job_id: `j${i}`,
    title: `Python Developer ${i}`,
    company: 'Acme',
    location: 'Dhaka',
    remote_eligibility: 'ON_SITE',
    skills: ['Python'],
    status: 'ACTIVE',
    canonical_url: `https://e.com/${i}`,
    published_at: new Date().toISOString(),
    ...overrides,
  },
});

describe('batched alert matching', () => {
  it('turns thousands of new jobs into one capped email with the true total', async () => {
    const store = new DurableNotificationStore({ inMemoryOnly: true });
    store.syncSubscriptions([alert()]);
    const events = Array.from({ length: 2000 }, (_, i) => event(i));
    assert.deepStrictEqual(await processJobBatch(events, { store }), { jobs: 2000, matches: 2000 });
    assert.deepStrictEqual(await processJobBatch(events, { store }), { jobs: 0, matches: 0 }, 'replayed events are ignored');

    const worker = new DurableNotificationWorker({ store, dispatcher: new DeliveryDispatcher({ store, mode: 'CAPTURE' }) });
    await worker.processDueDigests(new Date(Date.now() + 864e5));
    const mails = store.listCapturedEmails();
    assert.strictEqual(mails.length, 1);
    assert.match(mails[0].subject, /2000 new jobs/);
    assert.strictEqual(mails[0].metadata.jobIds.length, 25);
  });

  it('ignores listings published long ago, paused alerts and unverified addresses', async () => {
    const store = new DurableNotificationStore({ inMemoryOnly: true });
    store.syncSubscriptions([alert(), alert({ id: 'a2', active: false }), alert({ id: 'a3', email_verified: false })]);
    const old = event(1, { published_at: '2026-01-01T00:00:00Z' });
    assert.strictEqual((await processJobBatch([old, event(2)], { store })).matches, 1);
  });

  it('closes windows at the right time', () => {
    const now = new Date('2026-12-25T10:07:00Z'); // a Friday
    assert.strictEqual(digestWindow('IMMEDIATE', now).dueAt, '2026-12-25T10:15:00.000Z');
    assert.strictEqual(digestWindow('DAILY', now).dueAt, '2026-12-26T00:00:00.000Z');
    assert.strictEqual(digestWindow('WEEKLY', now).dueAt, '2026-12-28T00:00:00.000Z');
    assert.strictEqual(digestWindow('WEEKLY', new Date('2026-12-28T00:00:00Z')).dueAt, '2027-01-04T00:00:00.000Z');
  });
});

describe('alert sync from service-user', () => {
  it('follows edits and deletions, and honours an unsubscribe until the alert is switched on again', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'notif-')), 'store.json');
    const store = new DurableNotificationStore({ filePath: file });
    assert.deepStrictEqual(store.syncSubscriptions([alert(), alert({ id: 'a2' })]), { changed: 2, removed: 0 });
    assert.deepStrictEqual(store.syncSubscriptions([alert(), alert({ id: 'a2' })]), { changed: 0, removed: 0 });
    assert.deepStrictEqual(store.syncSubscriptions([alert({ query: 'Go' })]), { changed: 1, removed: 1 });

    store.addSubscriptionSuppression({ subscriptionId: 'a1', email: 'u1@example.com' });
    store.syncSubscriptions([alert({ query: 'Go' })]);
    assert.strictEqual(store.isSuppressed('u1@example.com', 'a1'), true);
    store.syncSubscriptions([alert({ query: 'Go', source_updated_at: new Date(Date.now() + 1000).toISOString() })]);
    assert.strictEqual(store.isSuppressed('u1@example.com', 'a1'), false);

    // A second process sees the same state through the file
    assert.strictEqual(new DurableNotificationStore({ filePath: file }).getSubscription('a1').query, 'Go');
  });

  it('pages through the internal endpoint with the service key', async () => {
    const seen = [];
    const server = http.createServer((req, res) => {
      seen.push([req.url, req.headers['x-service-key']]);
      const first = req.url.endsWith('after=');
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(first ? { items: [alert()], next: 'a1' } : { items: [alert({ id: 'a2' })], next: null }));
    });
    await new Promise((r) => server.listen(0, r));
    try {
      const store = new DurableNotificationStore({ inMemoryOnly: true });
      const worker = new DurableNotificationWorker({ store, userServiceUrl: `http://127.0.0.1:${server.address().port}`, serviceKey: 'k'.repeat(16) });
      await worker.syncAlerts();
      assert.strictEqual(store.listSubscriptions().length, 2);
      assert.deepStrictEqual(seen, [['/internal/alerts?after=', 'k'.repeat(16)], ['/internal/alerts?after=a1', 'k'.repeat(16)]]);
    } finally {
      server.close();
    }
  });
});
