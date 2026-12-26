// service-ingestion/src/events/consumer.js
'use strict';

const crypto = require('crypto');
const { Kafka, logLevel } = require('kafkajs');
const { processMessage, indexStoredJobs } = require('../pipeline');

const PARALLEL = 20;
const INDEX_BATCH = 100;
const INGESTED_TOPIC = 'job.ingested.v1';

function toIngestedEvent(job) {
  const iso = (v) => new Date(v).toISOString();
  const salary = job.salary && { currency: job.salary.currency, period: job.salary.period };
  if (salary && job.salary.min != null) salary.min = job.salary.min;
  if (salary && job.salary.max != null) salary.max = job.salary.max;
  return {
    event_id: crypto.randomUUID(),
    event_type: INGESTED_TOPIC,
    schema_version: '1.0.0',
    producer: 'service-ingestion',
    timestamp: new Date().toISOString(),
    correlation_id: crypto.randomUUID(),
    payload: {
      job_id: job.id,
      canonical_url: job.canonical_url,
      source: job.source,
      title: job.title,
      company: job.company,
      location: job.location,
      remote_eligibility: job.remote_eligibility,
      job_type: job.job_type,
      seniority: job.seniority,
      ...(salary ? { salary } : {}),
      skills: job.skills || [],
      status: job.status,
      published_at: iso(job.published_at),
      ingested_at: iso(job.ingested_at),
    },
  };
}

/**
 * Handles one batch of messages, a group at a time. An offset is resolved only after every message
 * up to it is stored or quarantined, so a failure re-reads work instead of losing it. Stored jobs
 * are then added to the search index in bulk.
 */
async function handleBatch({ batch, resolveOffset, heartbeat, commitOffsetsIfNecessary, isRunning, isStale }, { handlers, publish }) {
  const { esClient, ...store } = handlers;
  let toIndex = [];
  const index = async () => {
    const jobs = toIndex;
    toIndex = [];
    await indexStoredJobs(jobs, handlers);
  };
  for (let i = 0; i < batch.messages.length; i += PARALLEL) {
    if (!isRunning() || isStale()) break;
    const group = batch.messages.slice(i, i + PARALLEL);
    const outcomes = await Promise.all(group.map((m) => processMessage(m.value, store)));
    const stored = outcomes.filter((o) => o && !o.quarantined);
    toIndex.push(...stored);
    const fresh = stored.filter((o) => o.is_new && o.status === 'ACTIVE');
    if (fresh.length > 0) await publish(fresh.map(toIngestedEvent));
    resolveOffset(group[group.length - 1].offset);
    if (toIndex.length >= INDEX_BATCH) await index();
    await commitOffsetsIfNecessary();
    await heartbeat();
  }
  await index();
}

/**
 * Consumes collected jobs. Keeps trying until Kafka is reachable, while the search API stays up.
 */
function startJobConsumer({ broker, topic, handlers }) {
  const kafka = new Kafka({ clientId: 'job-ingestion-worker', brokers: broker.split(','), logLevel: logLevel.WARN });
  let consumer = null;
  let producer = null;
  let stopped = false;
  let retryTimer = null;

  const closeClients = async () => {
    await Promise.allSettled([consumer?.disconnect(), producer?.disconnect()]);
  };

  const publish = async (events) => {
    try {
      await producer.send({
        topic: INGESTED_TOPIC,
        messages: events.map((e) => ({ key: e.payload.job_id, value: JSON.stringify(e) })),
      });
    } catch (err) {
      // Alerts are best effort: never hold up or repeat catalog writes because of them
      console.warn('Could not announce new jobs for alerts:', err.message);
    }
  };

  const retry = async (reason) => {
    if (stopped || retryTimer) return;
    console.error(`❌ Kafka consumer unavailable (${reason}), retrying in 5s`);
    retryTimer = setTimeout(async () => {
      retryTimer = null;
      await closeClients();
      start();
    }, 5000);
  };

  const start = async () => {
    if (stopped) return;
    try {
      consumer = kafka.consumer({ groupId: 'mongo-ingestion-group', sessionTimeout: 45000 });
      producer = kafka.producer({ allowAutoTopicCreation: true });
      consumer.on(consumer.events.CRASH, ({ payload }) => {
        if (!payload.restart) retry(payload.error?.message || 'crash');
      });
      await producer.connect();
      await consumer.connect();
      await consumer.subscribe({ topics: [topic], fromBeginning: true });
      await consumer.run({
        autoCommitInterval: 2000,
        eachBatchAutoResolve: false,
        partitionsConsumedConcurrently: 3,
        eachBatch: (ctx) => handleBatch(ctx, { handlers, publish }),
      });
      console.log(`✅ Consuming Kafka topic: ${topic}`);
    } catch (err) {
      retry(err.message);
    }
  };

  start();

  return {
    stop: async () => {
      stopped = true;
      clearTimeout(retryTimer);
      await closeClients();
    },
  };
}

module.exports = { startJobConsumer, handleBatch, toIngestedEvent };
