// service-ingestion/src/pipeline.js
'use strict';

const {
  upsertJobDocument,
  quarantineDeadLetter,
} = require('./catalog/db');
const { indexJobToEs, bulkIndexJobs } = require('./search/elasticsearch');
const { validateIncomingEvent } = require('./events/validator');
const { toCanonicalJob } = require('./models/job');

/**
 * Processes incoming Kafka message or event buffer.
 * Performs schema validation, dead-letter quarantine for poison events,
 * atomic MongoDB persistence with revision tracking, and ES projection.
 */
async function processMessage(messageValue, { jobsCollection, deadLettersCollection = null, esClient } = {}) {
  if (!messageValue) return null;

  // 1. Validate envelope and payload
  const validation = validateIncomingEvent(messageValue);
  if (!validation.valid) {
    console.warn(`⚠️ Poison/Malformed event detected: ${validation.errors.join('; ')}`);
    if (!deadLettersCollection) {
      throw new Error(
        `Durable quarantine unavailable: deadLettersCollection is missing. Rejected event errors: ${validation.errors.join('; ')}`
      );
    }
    const deadLetter = await quarantineDeadLetter(
      deadLettersCollection,
      messageValue,
      validation.errors,
      validation.envelope || validation.parsed
    );
    return { quarantined: true, errors: validation.errors, dead_letter_id: deadLetter?.id };
  }

  let canonicalJob = null;

  // 2. Upsert into MongoDB canonical collection
  if (jobsCollection) {
    canonicalJob = await upsertJobDocument(jobsCollection, validation.payload, {
      eventTimestamp: validation.envelope?.timestamp,
      isEnvelope: Boolean(validation.isEnvelope),
    });
  } else {
    canonicalJob = toCanonicalJob(validation.payload);
  }

  // 3. Project to Elasticsearch if available. Most events are re-sightings of unchanged listings,
  // which are already in the index.
  if (esClient && canonicalJob && needsIndexing(canonicalJob)) {
    try {
      const res = await indexJobToEs(esClient, canonicalJob);
      if (res?.success && typeof jobsCollection?.updateOne === 'function') {
        // Otherwise the background worker would index every one of these again
        await jobsCollection.updateOne(
          { id: canonicalJob.id, revision: canonicalJob.revision },
          { $set: { projection_status: 'INDEXED', projection_version: canonicalJob.revision, projected_at: new Date() } }
        );
      }
    } catch (esErr) {
      console.error(`⚠️ Elasticsearch indexing failed for "${canonicalJob.title}":`, esErr.message);
    }
  }

  return canonicalJob;
}

function needsIndexing(job) {
  return !(job.is_updated === false && job.projection_status === 'INDEXED');
}

/**
 * Adds stored jobs to the search index together. A job that cannot be indexed now stays PENDING in
 * the catalog, and the background worker tries it again.
 */
async function indexStoredJobs(jobs, { jobsCollection, esClient }) {
  // A listing can be in the same batch twice. Only its latest revision matters.
  const latest = new Map();
  for (const job of jobs.filter(needsIndexing)) {
    if ((latest.get(job.id)?.revision || 0) <= (job.revision || 1)) latest.set(job.id, job);
  }
  if (!esClient || latest.size === 0) return;
  try {
    const indexed = await bulkIndexJobs(esClient, [...latest.values()]);
    if (indexed.length === 0) return;
    const now = new Date();
    await jobsCollection.bulkWrite(
      indexed.map((job) => ({
        updateOne: {
          filter: { id: job.id, revision: job.revision },
          update: { $set: { projection_status: 'INDEXED', projection_version: job.revision, projected_at: now } },
        },
      })),
      { ordered: false }
    );
  } catch (err) {
    console.error(`⚠️ Search indexing failed for ${latest.size} jobs, will retry:`, err.message);
  }
}

module.exports = {
  processMessage,
  indexStoredJobs,
};
