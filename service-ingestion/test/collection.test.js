const { describe, it } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const { validateIncomingEvent, hashUrl } = require('../src/events/validator');
const { handleBatch, toIngestedEvent } = require('../src/events/consumer');
const { upsertJobDocument } = require('../src/catalog/db');
const { expireListings } = require('../src/catalog/expiry');
const { sanitizeDescription, toCanonicalJob } = require('../src/models/job');
const ingestedSchema = require('../../contracts/events/job.ingested.v1.schema.json');

function collected(overrides = {}, version = '1.1.0') {
  const url = overrides.url || 'https://jobs.example.com/1';
  return {
    event_id: crypto.randomUUID(),
    event_type: 'job.collected.v1',
    schema_version: version,
    producer: 'service-scraper',
    timestamp: '2026-12-25T10:00:00Z',
    correlation_id: crypto.randomUUID(),
    payload: {
      source: 'greenhouse-feed',
      source_job_id: '1',
      url,
      source_url_hash: hashUrl(url),
      title: 'Backend Engineer',
      company: 'Acme',
      location: 'Dhaka',
      description: 'Build services.\n\n• Go\n• Python',
      collected_at: '2026-12-25T10:00:00Z',
      ...overrides,
    },
  };
}
const structured = {
  published_at: '2026-12-01T00:00:00Z',
  remote_eligibility: 'HYBRID',
  job_type: 'FULL_TIME',
  seniority: 'SENIOR',
  skills: ['Go', 'Python'],
  salary: { currency: 'USD', period: 'YEARLY', min: 100000, max: 150000 },
};

describe('job.collected.v1 schema 1.1.0', () => {
  it('accepts structured fields and still accepts 1.0.0', () => {
    assert.deepStrictEqual(validateIncomingEvent(collected(structured)).errors, []);
    assert.deepStrictEqual(validateIncomingEvent(collected({}, '1.0.0')).errors, []);
  });

  it('rejects bad nested values', () => {
    for (const bad of [
      { skills: [1] },
      { skills: Array(41).fill('x') },
      { salary: { currency: 'EUR', period: 'YEARLY' } },
      { salary: { currency: 'USD', period: 'YEARLY', min: -1 } },
      { salary: { currency: 'USD', period: 'YEARLY', extra: 1 } },
      { seniority: 'WIZARD' },
      { published_at: 'yesterday' },
    ]) {
      assert.strictEqual(validateIncomingEvent(collected(bad)).valid, false, JSON.stringify(bad).slice(0, 80));
    }
  });

  it('keeps line breaks in descriptions', () => {
    assert.strictEqual(sanitizeDescription('<p>One</p>\n\n\n\n• Two   words \n• Three'), 'One\n\n• Two words\n• Three');
  });
});

describe('batch consumer', () => {
  const batchOf = (events) => ({ messages: events.map((e, i) => ({ offset: String(i), value: JSON.stringify(e) })) });
  const ctx = (batch, log) => ({
    batch,
    resolveOffset: (o) => log.push(o),
    heartbeat: async () => {},
    commitOffsetsIfNecessary: async () => {},
    isRunning: () => true,
    isStale: () => false,
  });

  it('announces only new jobs, in the published contract shape', async () => {
    const events = [collected({ ...structured, url: 'https://e.com/new' }), collected({ url: 'https://e.com/known' })];
    const known = { ...toCanonicalJob(events[1].payload), _id: 1, revision: 1, projection_status: 'INDEXED' };
    const jobsCollection = {
      findOne: async (f) => (f.$or[0].canonical_url === known.canonical_url ? known : null),
      updateOne: async () => ({ matchedCount: 1 }),
    };
    const published = [];
    const offsets = [];
    await handleBatch(ctx(batchOf(events), offsets), { handlers: { jobsCollection }, publish: async (e) => published.push(...e) });
    assert.deepStrictEqual(offsets, ['1']);
    assert.strictEqual(published.length, 1);
    const { payload } = published[0];
    assert.strictEqual(payload.canonical_url, 'https://e.com/new');
    for (const key of ingestedSchema.required) assert.notStrictEqual(payload[key], undefined, key);
    for (const key of Object.keys(payload)) assert.ok(ingestedSchema.properties[key], key);
    assert.deepStrictEqual(Object.keys(payload.salary).sort(), ['currency', 'max', 'min', 'period']);
  });

  it('indexes stored jobs in bulk and leaves failed ones for the background worker', async () => {
    const events = Array.from({ length: 230 }, (_, i) => collected({ url: `https://e.com/${i}` }));
    const marked = [];
    const sizes = [];
    const jobsCollection = {
      findOne: async () => null,
      updateOne: async () => ({}),
      bulkWrite: async (ops) => marked.push(...ops.map((o) => o.updateOne.filter.id)),
    };
    const esClient = {
      bulk: async ({ operations }) => {
        sizes.push(operations.length / 2);
        const status = [201, 409, 400]; // stored, newer already there, refused
        return { items: operations.filter((_, i) => i % 2 === 0).map((_, i) => ({ index: status[i] === undefined || i === 0 ? { status: 201 } : { status: status[i], error: { reason: 'x' } } })) };
      },
    };
    const offsets = [];
    await handleBatch(ctx(batchOf(events), offsets), { handlers: { jobsCollection, esClient }, publish: async () => {} });
    assert.deepStrictEqual(sizes, [100, 100, 30]);
    assert.strictEqual(marked.length, 227); // one refused in each of the three requests
    assert.strictEqual(offsets.at(-1), '229');

    esClient.bulk = async () => { throw new Error('search is down'); };
    await handleBatch(ctx(batchOf(events), offsets), { handlers: { jobsCollection, esClient }, publish: async () => {} });
    assert.strictEqual(marked.length, 227);
  });

  it('does not advance past a group that failed to store', async () => {
    const offsets = [];
    const events = Array.from({ length: 25 }, (_, i) => collected({ url: `https://e.com/${i}` }));
    const jobsCollection = {
      findOne: async (f) => {
        if (f.$or[0].canonical_url.endsWith('/22')) throw new Error('mongo down');
        return null;
      },
      updateOne: async () => ({}),
    };
    await assert.rejects(handleBatch(ctx(batchOf(events), offsets), { handlers: { jobsCollection }, publish: async () => {} }));
    assert.deepStrictEqual(offsets, ['19']);
  });
});

describe('listing lifecycle', () => {
  const upsertOver = async (existing) => {
    const jobsCollection = { findOne: async () => ({ ...toCanonicalJob(collected().payload), _id: 1, revision: 3, ...existing }), updateOne: async () => ({}) };
    return upsertJobDocument(jobsCollection, collected().payload, { isEnvelope: true });
  };

  it('reopens a listing only when it had merely disappeared from its source', async () => {
    assert.strictEqual((await upsertOver({ status: 'EXPIRED', expired_reason: 'NOT_SEEN' })).status, 'ACTIVE');
    assert.strictEqual((await upsertOver({ status: 'EXPIRED', expired_reason: 'DEADLINE' })).status, 'EXPIRED');
    assert.strictEqual((await upsertOver({ status: 'EXPIRED' })).status, 'EXPIRED');
    assert.strictEqual((await upsertOver({ status: 'FLAGGED', expired_reason: 'NOT_SEEN' })).status, 'FLAGGED');
  });

  it('skips sources that were not collected in the last day', async () => {
    const calls = [];
    await expireListings({
      updateMany: async (filter, update) => (calls.push([filter, update]), { modifiedCount: 0 }),
      distinct: async () => ['greenhouse-feed', 'jobicy'],
      findOne: async ({ source }) => (source === 'greenhouse-feed' ? {} : null),
    });
    assert.strictEqual(calls.length, 2); // deadlines, then greenhouse only
    assert.strictEqual(calls[1][0].source, 'greenhouse-feed');
    assert.strictEqual(calls[1][1].$inc.revision, 1);
  });

  it('builds a valid event without salary', () => {
    assert.strictEqual('salary' in toIngestedEvent(toCanonicalJob(collected().payload)).payload, false);
  });
});
